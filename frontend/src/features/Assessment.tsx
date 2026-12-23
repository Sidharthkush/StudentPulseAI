import { useState } from "react";
import { Link } from "react-router-dom";
import { isAxiosError } from "axios";
import { ArrowRight, CheckCircle2, ClipboardList, History } from "lucide-react";
import { Button, Alert, Modal } from "../components/ui/Controls";
import type {
  AssessmentIndex,
  Outcome,
  Session,
  Question,
} from "../types/assessment";
import type { AssessmentService } from "../services/assessment";
import "../styles/assessment.css";

export function Prompt({
  question: q,
}: {
  question: Pick<
    Question,
    "subject" | "topic" | "difficulty" | "kind" | "prompt"
  >;
}) {
  return (
    <>
      <div className="tags">
        <span>{q.subject}</span>
        <b>{q.topic}</b>
        <span>{q.difficulty}</span>
      </div>
      {q.kind === "Java output" ? (
        <>
          <h2>What does this Java code print?</h2>
          <pre>
            <code>{q.prompt}</code>
          </pre>
          <p>Assume standard imports and a valid enclosing method.</p>
        </>
      ) : (
        <h2 className="whitespace-pre-wrap wrap-anywhere">{q.prompt}</h2>
      )}
    </>
  );
}

export function Assessment({
  service,
  index,
  goal,
  reload,
}: {
  service: AssessmentService;
  index: AssessmentIndex;
  goal: string;
  reload: () => void;
}) {
  const [session, setSession] = useState<Session | null>(index.active);
  const [completed, setCompleted] = useState<Outcome>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [early, setEarly] = useState(false);
  const [choice, setChoice] = useState<number>();
  const [review, setReview] = useState<number | null>(null);
  const count = session?.history.length ?? 0;
  const current = session?.current;
  const previous = review !== null ? session?.history[review] : undefined;
  const question = previous ?? current;
  const last = index.reports[0];

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
      setReview(null);
      setChoice(undefined);
    } catch (e) {
      setError(
        isAxiosError(e) && typeof e.response?.data?.detail === "string"
          ? e.response.data.detail
          : "Couldn't confirm the update. Reload to see your saved progress.",
      );
    } finally {
      setBusy(false);
    }
  }
  function finish() {
    setEarly(false);
    if (session)
      void run(async () =>
        setCompleted(await service.complete(session.id, count)),
      );
  }
  const feedback = error && (
    <Alert>
      {error}{" "}
      <button className="underline" onClick={reload}>
        Reload
      </button>
    </Alert>
  );
  if (completed)
    return (
      <section className="panel exam centered">
        <CheckCircle2 className="resultIcon" />
        <h1>Assessment complete</h1>
        <p>
          {completed.score} correct out of {completed.answered} answered ·{" "}
          {completed.role}
        </p>
        {completed.answered < completed.limit && (
          <p>You finished early. Unanswered questions are excluded.</p>
        )}
        <Link className="btn" to={"/reports?id=" + completed.id}>
          View skill gap report <ArrowRight size={18} />
        </Link>
      </section>
    );
  if (!session)
    return (
      <div className="exam">
        <div className="pageHead">
          <div>
            <span className="eyeline">Practical skills</span>
            <h1>Adaptive assessment</h1>
            <p>Current goal · {goal}</p>
          </div>
        </div>
        <section className="panel intro">
          <ClipboardList className="resultIcon" />
          {goal !== "Java Developer" ? (
            <>
              <h2>Java Developer is available</h2>
              <p>
                Your current goal has no assessment coverage yet. Change your
                goal to Java Developer to take this assessment.
              </p>
              <Link className="btn" to="/career">
                Review career goals
              </Link>
            </>
          ) : (
            <>
              <h2>
                {index.limit} questions · {index.limit / 3} topics
              </h2>
              <p>
                Topics come from Java, DSA and DBMS. Each starts at medium
                difficulty. Your answer determines the next challenge.
              </p>
              <p>
                Lower recorded marks come first. Only your answers determine
                topic findings. Each submission is final and saves your
                progress.
              </p>
              <Button
                disabled={busy}
                onClick={() =>
                  run(async () => setSession(await service.start()))
                }
              >
                {busy ? "Starting…" : "Start assessment"}{" "}
                <ArrowRight size={18} />
              </Button>
              <Link className="textAction" to="/practice?mode=ai">
                Try an ungraded AI assessment
              </Link>
            </>
          )}
          {feedback}
        </section>
        {last && (
          <Link className="reportLink" to="/reports">
            <History size={17} />
            View previous results
          </Link>
        )}
      </div>
    );
  return (
    <div className="exam">
      <div className="pageHead">
        <div>
          <span className="eyeline">{session.role}</span>
          <h1>
            {session.reassessment
              ? "Reassessment · " + session.reassessment
              : "Adaptive assessment"}
          </h1>
          {session.reassessment && (
            <p>
              Fresh questions match the difficulty sequence of your earlier
              attempt.
            </p>
          )}
        </div>
        <Link to="/dashboard" className="reportLink">
          Exit to dashboard
        </Link>
      </div>
      <section className="panel">
        <div className="flex items-center justify-between gap-2">
          <b>
            {previous
              ? "Reviewing answer"
              : current
                ? "Question " + (count + 1) + " of " + session.limit
                : "All questions answered"}
          </b>
          <span aria-live="polite">{count} saved</span>
        </div>
        <progress
          value={count}
          max={session.limit}
          aria-label="Saved answers"
        />
        <div className="questionNav" aria-label="Question navigation">
          {Array.from({ length: session.limit }, (_, i) => (
            <button
              key={i}
              aria-label={"Question " + (i + 1)}
              disabled={busy || i > count}
              aria-current={(review ?? count) === i ? "step" : undefined}
              className={i < count ? "answered" : ""}
              onClick={() => setReview(i === count ? null : i)}
            >
              {i + 1}
            </button>
          ))}
        </div>
        {question ? (
          <div className="prompt" key={question.id}>
            <Prompt question={question} />
            <fieldset disabled={busy || !!previous}>
              <legend className="sr-only">Choose one answer</legend>
              {question.choices.map((text, i) => (
                <label key={i}>
                  <input
                    type="radio"
                    name="choice"
                    checked={(previous?.selected ?? choice) === i}
                    onChange={() => setChoice(i)}
                  />
                  <span>{text}</span>
                </label>
              ))}
            </fieldset>
          </div>
        ) : (
          <p>
            Review your selections above or finish to see your topic evidence
            and explanations.
          </p>
        )}
        {feedback}
        <div className="examActions">
          {previous ? (
            <Button onClick={() => setReview(null)}>
              {current ? "Return to question" : "Return to finish"}
            </Button>
          ) : current ? (
            <>
              {count > 0 && !session.reassessment && (
                <button disabled={busy} onClick={() => setEarly(true)}>
                  Finish early
                </button>
              )}
              <Button
                disabled={choice === undefined || busy}
                onClick={() => {
                  if (choice !== undefined)
                    void run(async () =>
                      setSession(
                        await service.answer(session.id, current.id, choice),
                      ),
                    );
                }}
              >
                {busy ? "Saving…" : "Submit answer"} <ArrowRight size={16} />
              </Button>
            </>
          ) : (
            <Button disabled={busy} onClick={finish}>
              {busy ? "Finishing…" : "Finish assessment"}
            </Button>
          )}
        </div>
        <p className="note">
          Submitted answers are saved automatically. Unsubmitted selections are
          discarded when you leave.
        </p>
      </section>
      {early && (
        <Modal title="Finish early?" close={() => setEarly(false)}>
          <p>
            Only the {count} saved answers will count. This session cannot be
            reopened after finishing.
          </p>
          <div className="examActions">
            <Button className="outlineBtn" onClick={() => setEarly(false)}>
              Continue
            </Button>
            <Button onClick={finish}>Finish now</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
