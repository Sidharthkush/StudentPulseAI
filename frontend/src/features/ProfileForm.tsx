import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { isAxiosError } from "axios";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Layers,
  Layout,
  Server,
  Coffee,
  CodeXml,
  ChartColumn,
  BrainCircuit,
  Compass,
} from "lucide-react";
import {
  Alert,
  Button,
  Card,
  Input,
  LoadingSpinner,
  Select,
} from "../components/ui/Controls";
import {
  courses,
  goals,
  type Draft,
  type Profile,
  type ProfileFields,
} from "../types/profile";
import {
  draftKey,
  initialDraft,
  profileInput,
  validate,
} from "../utils/profile";

const steps = ["Personal details", "Academic details", "Career goal"];
const icons = [
  Layers,
  Layout,
  Server,
  Coffee,
  CodeXml,
  ChartColumn,
  BrainCircuit,
  Compass,
];
export function ProfileForm({
  uid,
  displayName,
  email,
  profile,
  save,
}: {
  uid: string;
  displayName: string;
  email: string;
  profile: Profile | null;
  save: (fields: ProfileFields) => Promise<void>;
}) {
  const editing = !!profile?.onboardingComplete;
  const [{ fields, step }, setDraft] = useState(() =>
    initialDraft(uid, displayName, profile),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, [step]);
  useEffect(() => {
    if (!editing) {
      try {
        sessionStorage.setItem(draftKey(uid), JSON.stringify({ fields, step }));
      } catch {
        /* In-memory state still works. */
      }
    }
  }, [uid, fields, step, editing]);

  function change(key: keyof Draft, value: string) {
    setError("");
    setDraft({ step, fields: { ...fields, [key]: value } });
  }
  function move(next: number) {
    setError("");
    setDraft({ step: next, fields });
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    for (let i = 0; i <= step; i++) {
      const message = validate(fields, i);
      if (message) {
        move(i);
        setError(message);
        return;
      }
    }
    if (step < 2) {
      move(step + 1);
      return;
    }
    setBusy(true);
    setError("");
    try {
      await save(profileInput(fields));
      try {
        sessionStorage.removeItem(draftKey(uid));
      } catch {
        /* The saved profile takes priority. */
      }
    } catch (e) {
      const status = isAxiosError(e) ? e.response?.status : undefined;
      setError(
        status === 422
          ? "Check your profile details and try again."
          : status === 401 || status === 403
            ? "Your session could not be verified. Please sign in again."
            : "Could not save your profile. Check your connection and try again.",
      );
      setBusy(false);
    }
  }

  return (
    <Card>
      <ol className="steps">
        {steps.map((title, i) => (
          <li
            key={title}
            aria-current={i === step ? "step" : undefined}
            className={i <= step ? "active" : ""}
          >
            <span>{i < step ? <Check size={16} /> : i + 1}</span>
            {title}
          </li>
        ))}
      </ol>
      <span className="kicker">
        {editing ? "Edit profile" : "Profile setup"} · Step {step + 1} of 3
      </span>
      <h1 ref={heading} tabIndex={-1}>
        {steps[step]}
      </h1>
      <p>
        {
          [
            "Tell us about yourself and where you study.",
            "Add your current course and expected graduation year.",
            "Choose a direction to explore. You can change it later in your profile.",
          ][step]
        }
      </p>
      <form onSubmit={submit} noValidate>
        <fieldset disabled={busy} key={step} className="profileGrid">
          <legend className="sr-only">{steps[step]}</legend>
          {step === 0 && (
            <>
              <label>
                Full name
                <Input
                  autoComplete="name"
                  required
                  maxLength={100}
                  value={fields.fullName}
                  onChange={(e) => change("fullName", e.target.value)}
                />
              </label>
              <label>
                <span className="flex items-center gap-2">
                  Verified email <CheckCircle2 size={16} color="var(--green)" />
                </span>
                <Input type="email" value={email} readOnly />
              </label>
              <label className="col-span-full">
                College or university
                <Input
                  autoComplete="organization"
                  required
                  maxLength={180}
                  value={fields.college}
                  onChange={(e) => change("college", e.target.value)}
                />
              </label>
            </>
          )}
          {step === 1 && (
            <>
              <label>
                Course
                <Select
                  required
                  value={fields.course}
                  onChange={(e) => change("course", e.target.value)}
                >
                  <option value="">Select course</option>
                  {courses.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </Select>
              </label>
              <label>
                Specialization (optional)
                <Input
                  maxLength={100}
                  value={fields.specialization}
                  onChange={(e) => change("specialization", e.target.value)}
                />
              </label>
              <label>
                Current semester
                <Input
                  inputMode="numeric"
                  required
                  maxLength={2}
                  placeholder="1–20"
                  value={fields.semester}
                  onChange={(e) => change("semester", e.target.value)}
                />
              </label>
              <label>
                Graduation year
                <Input
                  required
                  inputMode="numeric"
                  maxLength={4}
                  placeholder="YYYY"
                  value={fields.graduationYear}
                  onChange={(e) => change("graduationYear", e.target.value)}
                />
              </label>
            </>
          )}
          {step === 2 &&
            goals.map((goal, index) => {
              const Icon = icons[index];
              return (
                <label className="goal" key={goal}>
                  <Icon size={20} />
                  {goal}
                  <input
                    type="radio"
                    name="career"
                    value={goal}
                    checked={fields.careerGoal === goal}
                    onChange={() => change("careerGoal", goal)}
                  />
                </label>
              );
            })}
        </fieldset>
        {error && <Alert>{error}</Alert>}
        <div className="profileActions">
          {editing && !busy && <Link to="/dashboard">Cancel</Link>}
          {step > 0 && (
            <Button
              className="outlineBtn"
              disabled={busy}
              onClick={() => move(step - 1)}
            >
              <ArrowLeft size={16} />
              Back
            </Button>
          )}
          <Button type="submit" disabled={busy}>
            {busy ? (
              <>
                <LoadingSpinner />
                Saving…
              </>
            ) : step === 2 ? (
              editing ? (
                "Save changes"
              ) : (
                "Finish setup"
              )
            ) : (
              <>
                Next
                <ArrowRight size={16} />
              </>
            )}
          </Button>
        </div>
      </form>
    </Card>
  );
}
