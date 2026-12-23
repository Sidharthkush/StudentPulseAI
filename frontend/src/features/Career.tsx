import { useState } from "react";
import type { User } from "firebase/auth";
import type { Profile } from "../types/profile";
import { Button, Select, Alert } from "../components/ui/Controls";
import { changeGoal, type Catalogue } from "../services/academics";
export function Career({
  profile,
  user,
  catalogue,
  update,
}: {
  profile: Profile;
  user: User;
  catalogue: Catalogue;
  update: (p: Profile) => void;
}) {
  const [goal, setGoal] = useState<string>(profile.careerGoal);
  const [state, setState] = useState<"idle" | "busy" | "error" | "saved">(
    "idle",
  );
  const subjects = catalogue.roles[goal];
  async function save() {
    setState("busy");
    try {
      update(await changeGoal(user, goal));
      setState("saved");
    } catch {
      setState("error");
    }
  }
  return (
    <>
      <div className="pageHead">
        <div>
          <h1>Career goals</h1>
          <p>Current goal · {profile.careerGoal}</p>
        </div>
      </div>
      <section className="panel">
        <div className="goalPicker">
          <label>
            Explore a career
            <Select
              value={goal}
              disabled={state === "busy"}
              onChange={(e) => {
                setGoal(e.target.value);
                setState("idle");
              }}
            >
              {Object.entries(catalogue.roles).map(([role, map]) => (
                <option key={role} value={role}>
                  {role}
                  {map ? " · Topics mapped" : " · No coverage"}
                </option>
              ))}
            </Select>
          </label>
          <Button
            onClick={save}
            disabled={goal === profile.careerGoal || state === "busy"}
          >
            {state === "busy" ? "Saving…" : "Save goal"}
          </Button>
        </div>
        <p role="status">
          {state === "saved" ? "Goal saved. " : ""}Your academic records and
          assessment history stay unchanged.
        </p>
        {state === "error" && (
          <Alert>We couldn't save your goal. Try again.</Alert>
        )}
      </section>
      <div className="panelHead mt-8">
        <h2>{goal} · Skill catalogue</h2>
        <span>v{catalogue.version}</span>
      </div>
      {!subjects ? (
        <section className="panel">
          <h3>No assessment coverage yet</h3>
          <p>
            Choose Java Developer to preview the first mapped topics. You can
            save any goal or stay undecided.
          </p>
        </section>
      ) : (
        <>
          <p>
            Save Java Developer as your goal to take the adaptive assessment on
            these topics.
          </p>
          <div className="metrics mt-5">
            {Object.entries(subjects).map(([subject, skills]) => (
              <section key={subject} className="panel topics">
                <h2>{subject}</h2>
                {Object.entries(skills).map(([skill, topics]) => (
                  <div key={skill}>
                    <h3>{skill}</h3>
                    <ul>
                      {topics.map((topic) => (
                        <li key={topic}>{topic}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </section>
            ))}
          </div>
        </>
      )}
    </>
  );
}
