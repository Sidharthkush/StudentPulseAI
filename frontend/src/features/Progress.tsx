import { useState } from "react";
import { Link } from "react-router-dom";
import {
  BarChart,
  Bar,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Select } from "../components/ui/Controls";
import type { ProgressData, PracticeService } from "../services/practice";
import { Reassess } from "./Practice";

function when(date: string) {
  return new Date(date).toLocaleString();
}

export default function Progress({
  data,
  service,
}: {
  data: ProgressData;
  service: PracticeService;
}) {
  const [subject, setSubject] = useState("");
  const [tab, setTab] = useState("Assessments");
  const [filter, setFilter] = useState("All");
  const { sessions, practice, topics, plans } = data;
  const subjects = [
    ...new Set(
      sessions.flatMap((s) =>
        s.subjects.filter((t) => t.answered).map((t) => t.subject),
      ),
    ),
  ];
  const selected = subject || subjects[0];
  const chart = sessions.flatMap((s, i) => {
    const finding = s.subjects.find(
      (t) => t.subject === selected && t.answered,
    );
    return finding
      ? [
          {
            name: "#" + (i + 1),
            accuracy: finding.accuracy,
            detail:
              finding.correct +
              "/" +
              finding.answered +
              " correct · " +
              when(s.completedAt),
          },
        ]
      : [];
  });
  const improved = topics.filter((t) => t.delta !== null && t.delta > 0);
  const needs = topics.filter((t) => t.latest.status === "Needs practice");
  const visible =
    filter === "Improved"
      ? improved
      : filter === "Needs practice"
        ? needs
        : topics;
  const history = sessions
    .map((s, i) => ({ ...s, num: i + 1 }))
    .reverse()
    .filter((s) => tab !== "Reassessments" || s.reassessment);
  return (
    <div className="learning">
      <div className="pageHead">
        <div>
          <span className="eyeline">Learning history</span>
          <h1>Progress analytics</h1>
          <p>Only completed assessments contribute to topic findings.</p>
        </div>
        <Link className="btn" to="/practice">
          Open practice
        </Link>
      </div>
      <div className="metrics">
        {[
          ["Completed assessments", sessions.length],
          ["Improved topics", improved.length],
          ["Needs practice", needs.length],
        ].map(([name, value]) => (
          <section className="panel" key={name}>
            <h2>{name}</h2>
            <b>{value}</b>
          </section>
        ))}
      </div>
      <div className="practiceGrid">
        <section className="panel">
          <div className="panelHead">
            <h2>Subject history</h2>
            {subjects.length > 0 && (
              <Select
                aria-label="Chart subject"
                value={selected}
                onChange={(e) => setSubject(e.target.value)}
              >
                {subjects.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </Select>
            )}
          </div>
          {chart.length ? (
            <>
              <p>
                Accuracy by session number. The topics and difficulty can vary,
                so use matched results below for comparisons.
              </p>
              <div className="chart">
                <ResponsiveContainer width="100%" height={230}>
                  <BarChart
                    data={chart}
                    margin={{ left: -14, right: 10, top: 10 }}
                  >
                    <CartesianGrid
                      vertical={false}
                      stroke="var(--line)"
                      strokeDasharray="4 4"
                    />
                    <XAxis dataKey="name" fontSize={12} stroke="var(--muted)" />
                    <YAxis
                      domain={[0, 100]}
                      unit="%"
                      fontSize={12}
                      stroke="var(--muted)"
                    />
                    <Tooltip
                      labelFormatter={(label, rows) =>
                        label + " · " + (rows[0]?.payload.detail ?? "")
                      }
                      contentStyle={{
                        background: "var(--bg)",
                        borderColor: "var(--line)",
                        fontSize: 12,
                        whiteSpace: "normal",
                      }}
                      cursor={{ fill: "var(--soft)" }}
                    />
                    <Bar
                      dataKey="accuracy"
                      name="Accuracy"
                      unit="%"
                      fill="var(--accent)"
                      maxBarSize={46}
                      radius={[6, 6, 0, 0]}
                      isAnimationActive={false}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </>
          ) : (
            <p>
              No subject history yet.{" "}
              <Link to="/assessment">Take an assessment</Link>
            </p>
          )}
        </section>
        <section className="panel planHistory">
          <h2>Roadmap completion</h2>
          <p>
            Percentages count completed activities. Only assessments provide
            evidence of skill changes.
          </p>
          {plans.length ? (
            plans.map((plan, i) => (
              <div key={plan.id} className="callout">
                <b>
                  Plan #{plans.length - i} · {plan.percentage}%
                </b>
                <p>
                  {plan.done} of {plan.total} activities
                </p>
                <progress
                  aria-label={"Plan " + (plans.length - i)}
                  max={plan.total}
                  value={plan.done}
                />
                <Link
                  to={
                    "/roadmap?plan=" +
                    plan.id +
                    (plan.next ? "&continue=1" : "")
                  }
                >
                  {plan.next ? "Continue · " + plan.next : "Review plan"}
                </Link>
              </div>
            ))
          ) : (
            <Link to="/roadmap">Open learning roadmap</Link>
          )}
        </section>
      </div>
      <section className="panel">
        <h2>Topic performance</h2>
        <p>
          The latest result is compared with the earliest matching topic,
          career, catalogue version and difficulty sequence using distinct
          questions and enough evidence. Changes are in percentage points.
        </p>
        <div className="chips">
          {["All", "Improved", "Needs practice"].map((name) => (
            <button
              key={name}
              aria-pressed={filter === name}
              onClick={() => setFilter(name)}
            >
              {name}
            </button>
          ))}
        </div>
        {!visible.length && (
          <p>
            {filter === "Improved"
              ? "No increases across comparable attempts yet."
              : filter === "Needs practice"
                ? "No topics currently meet the repeated-error threshold."
                : "Complete an assessment to see topic evidence."}
          </p>
        )}
        {visible.map((t) => (
          <div key={t.topic} className="topicResult">
            <div>
              <h3>
                {t.subject} · {t.topic}
              </h3>
              <p>{t.latest.status}</p>
              <p>{t.latest.levels.join(" → ")}</p>
            </div>
            <div>
              {t.initial ? (
                <>
                  <Link to={"/reports?id=" + t.initial.id}>
                    Initial {t.initial.accuracy}%
                  </Link>{" "}
                  →{" "}
                </>
              ) : null}
              <Link to={"/reports?id=" + t.latest.id}>
                Latest {t.latest.accuracy}% ({t.latest.correct}/
                {t.latest.answered})
              </Link>
              {t.delta === null ? (
                <p>No comparable baseline yet</p>
              ) : (
                <p className={t.delta > 0 ? "right" : ""}>
                  {t.delta > 0 ? "+" : ""}
                  {t.delta} percentage points
                </p>
              )}
            </div>
            <div>
              <Link to={"/practice?topic=" + encodeURIComponent(t.topic)}>
                Practise
              </Link>
              {t.canReassess && <Reassess topic={t.topic} service={service} />}
            </div>
          </div>
        ))}
      </section>
      <section className="panel">
        <h2>Activity history</h2>
        <div className="chips">
          {["Assessments", "Reassessments", "Practice"].map((name) => (
            <button
              key={name}
              aria-pressed={tab === name}
              onClick={() => setTab(name)}
            >
              {name}
            </button>
          ))}
        </div>
        {tab === "Practice" ? (
          practice.length ? (
            practice.map((a, i) => (
              <details className="entry" key={i}>
                <summary>
                  {a.source} · {a.topic} ·{" "}
                  {a.correct === null
                    ? "Ungraded"
                    : a.correct
                      ? "Correct"
                      : "Incorrect"}
                  <span>
                    {when(a.answeredAt)} · {a.difficulty}
                  </span>
                </summary>
                <p className="whitespace-pre-wrap">{a.prompt}</p>
                <p className="whitespace-pre-wrap">
                  Your answer · {a.response}
                </p>
              </details>
            ))
          ) : (
            <p>No practice attempts saved yet.</p>
          )
        ) : history.length ? (
          history.map((s) => (
            <div className="historyRow" key={s.id}>
              <div>
                <b>
                  #{s.num} ·{" "}
                  {s.reassessment ? "Reassessment · " + s.reassessment : s.role}
                </b>
                <p>
                  {when(s.completedAt)} · {s.score}/{s.answered} correct
                </p>
                {s.subjects
                  .filter((t) => t.answered)
                  .map((t) => (
                    <span key={t.subject}>
                      {t.subject} {t.correct}/{t.answered} · {t.accuracy}%{" "}
                    </span>
                  ))}
              </div>
              <div className="flex gap-3 flex-wrap">
                {s.sourceId && (
                  <Link to={"/reports?id=" + s.sourceId}>Source report</Link>
                )}
                <Link to={"/reports?id=" + s.id}>View report</Link>
              </div>
            </div>
          ))
        ) : (
          <p>No completed {tab.toLowerCase()} yet.</p>
        )}
      </section>
    </div>
  );
}
