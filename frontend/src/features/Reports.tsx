import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Alert,
  Button,
  LoadingSpinner,
  Select,
} from "../components/ui/Controls";
import type { AssessmentIndex, Report, Finding } from "../types/assessment";
import type { AssessmentService } from "../services/assessment";
import { Prompt } from "./Assessment";

function evidence(t: Finding) {
  if (!t.answered) return "Not sampled";
  const parts = [t.correct + " of " + t.answered + " correct"];
  if (t.advancedCorrect) parts.push(t.advancedCorrect + " advanced correct");
  if (t.coreMisses)
    parts.push(t.coreMisses + " missed at medium or foundational level");
  return parts.join(" · ");
}

export function Reports({
  index,
  service,
  reload,
}: {
  index: AssessmentIndex;
  service: AssessmentService;
  reload: () => void;
}) {
  const [params, setParams] = useSearchParams();
  const id =
    index.reports.find((r) => r.id === params.get("id"))?.id ??
    index.reports[0]?.id;
  const [data, setData] = useState<Report>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    service
      .report(id, controller.signal)
      .then((report) => {
        if (!controller.signal.aborted) setData(report);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [id, service]);
  return (
    <div className="reports">
      <div className="pageHead">
        <div>
          <span className="eyeline">Assessment history</span>
          <h1>Skill gap report</h1>
        </div>
        <Link className="btn" to="/assessment">
          {index.active ? "Resume assessment" : "Go to assessment"}
        </Link>
      </div>
      {!id ? (
        <section className="panel">
          <h2>No completed assessments yet</h2>
          <p>Finish a session to compare academic marks with topic evidence.</p>
        </section>
      ) : (
        <>
          <label className="reportSelect">
            Completed session
            <Select
              value={id}
              onChange={(e) => {
                setFailed(false);
                setParams({ id: e.target.value });
              }}
            >
              {index.reports.map((s, i) => (
                <option key={s.id} value={s.id}>
                  #{index.reports.length - i} ·{" "}
                  {s.reassessment ? "Reassessment · " + s.reassessment : s.role}{" "}
                  · {new Date(s.completedAt).toLocaleString()}
                </option>
              ))}
            </Select>
          </label>
          {failed ? (
            <Alert>
              We couldn't load this report.{" "}
              <Button onClick={reload}>Retry</Button>
            </Alert>
          ) : data?.id !== id ? (
            <LoadingSpinner />
          ) : (
            <Results data={data} />
          )}
        </>
      )}
    </div>
  );
}
export function Results({ data }: { data: Report }) {
  const developing = data.topics
    .filter((t) => t.status === "Developing")
    .map((t) => t.topic);
  return (
    <>
      <section className="panel summary">
        <h2>
          {data.score} correct out of {data.answered} answered
        </h2>
        {data.answered < data.limit && (
          <p>
            Finished early · {data.limit - data.answered} unanswered questions
            excluded.
          </p>
        )}
        <p>
          Subject marks reflect matched academic records at the start of this
          session. Each topic is evaluated separately.
        </p>
        <div className="comparisons">
          {data.subjects.map((s) => (
            <div key={s.subject}>
              <h3>{s.subject}</h3>
              <p>
                Academic marks{" "}
                <b>{s.academic === null ? "Not recorded" : s.academic + "%"}</b>
              </p>
              <p>
                Assessment{" "}
                <b>
                  {s.answered
                    ? s.correct + "/" + s.answered + " · " + s.accuracy + "%"
                    : "Not sampled"}
                </b>
              </p>
            </div>
          ))}
        </div>
        <h3>What to practise</h3>
        <Link className="mr-4" to="/practice">
          Practice centre →
        </Link>
        <Link className="mt-2" to={"/roadmap?report=" + data.id}>
          Open personalised roadmap →
        </Link>
        <p>
          {data.practice.length
            ? "Start with " +
              data.practice.join(", ") +
              ". Review the missed questions below and practise the underlying concepts."
            : "No topic met the repeated-error threshold."}
        </p>
        {developing.length > 0 && (
          <p>
            Consolidate your understanding of {developing.join(", ")} with
            another exercise.
          </p>
        )}
        {!data.practice.length && !developing.length && (
          <p>Take another session to gather evidence on more topics.</p>
        )}
      </section>
      <section className="panel">
        <h2>Topic evidence</h2>
        <details className="rules">
          <summary>How findings are calculated</summary>
          <p>
            At least {data.rules.minimum} answers are required for a topic.
            Strong requires at least {data.rules.strong}% accuracy, two correct
            answers and an advanced success. Needs practice requires at most{" "}
            {data.rules.practice}% accuracy and two or more errors on
            foundational or medium questions. Other sampled topics with enough
            evidence are Developing.
          </p>
          <p>
            Each correct response earns one point. Marks guide the order of
            subjects only. Catalogue v{data.catalogue}.
          </p>
        </details>
        {data.topics
          .filter((t) => t.answered)
          .map((t) => (
            <div className="finding" key={t.topic}>
              <div>
                <h3>
                  {t.subject} · {t.topic}
                </h3>
                <p>
                  {t.accuracy}% · {evidence(t)}
                </p>
                {t.exercise && (
                  <p>
                    <b>Try this</b> · {t.exercise}
                  </p>
                )}
              </div>
              <span data-status={t.status}>{t.status}</span>
            </div>
          ))}
        {data.topics.some((t) => !t.answered) && (
          <details className="rules">
            <summary>Insufficient evidence · unsampled topics</summary>
            {data.subjects.map((s) => (
              <p key={s.subject}>
                <b>{s.subject}</b> ·{" "}
                {data.topics
                  .filter((t) => !t.answered && t.subject === s.subject)
                  .map((t) => t.topic)
                  .join(", ") || "All sampled"}
              </p>
            ))}
          </details>
        )}
      </section>
      <section className="panel">
        <h2>Answer review</h2>
        <p>Open a question to review your selection and the explanation.</p>
        {data.review.map((item, i) => (
          <details key={item.id} className="review">
            <summary>
              {i + 1}. {item.topic} · {item.difficulty} ·{" "}
              <span className={item.correct ? "right" : "miss"}>
                {item.correct ? "Correct" : "Incorrect"}
              </span>
            </summary>
            <Prompt question={item} />
            <p>
              <b>Your answer</b> · {item.choices[item.selected]}
            </p>
            <p>{item.explanation}</p>
          </details>
        ))}
      </section>
    </>
  );
}
