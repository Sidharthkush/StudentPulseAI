import { useState, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { isAxiosError } from "axios";
import {
  Clock3,
  RefreshCw,
  Sparkles,
  BookOpenCheck,
  ArrowUpRight,
  CheckCircle2,
} from "lucide-react";
import {
  Alert,
  Button,
  Input,
  LoadingSpinner,
  Modal,
  Select,
} from "../components/ui/Controls";
import type {
  Library,
  Plan,
  RoadmapService,
  SavedPlan,
} from "../services/roadmaps";
import "./roadmap.css";

function message(e: unknown) {
  if (isAxiosError(e)) {
    if (typeof e.response?.data?.detail === "string")
      return e.response.data.detail;
    if (e.code === "ECONNABORTED")
      return "The request timed out. Reload saved plans before retrying.";
  }
  return "Could not confirm the update. Reload your saved plans and try again.";
}

export function Roadmap({
  library,
  service,
  reload,
}: {
  library: Library;
  service: RoadmapService;
  reload: () => void;
}) {
  const [params, setParams] = useSearchParams();
  const [plans, setPlans] = useState(library.plans);
  const preferred = plans.find((p) => p.id === params.get("plan"));
  const report =
    library.reports.find(
      (r) => r.id === (preferred?.reportId ?? params.get("report")),
    ) ?? library.reports[0];
  const first = preferred ?? plans.find((p) => p.reportId === report?.id);
  const [minutes, setMinutes] = useState(String(first?.dailyMinutes ?? 30));
  const [plan, setPlan] = useState<Plan>();
  const [loading, setLoading] = useState(!!first);
  const [action, setAction] = useState<"generate" | "mark" | null>(null);
  const [tracking, setTracking] = useState<{
    index: number;
    message: string;
  }>();
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const saved =
    first?.dailyMinutes === Number(minutes)
      ? first
      : plans.find(
          (p) =>
            p.reportId === report?.id && p.dailyMinutes === Number(minutes),
        );
  const busy = loading || !!action;
  const id = first?.id;
  useEffect(() => {
    if (!id || plan?.id === id) return;
    const controller = new AbortController();
    service
      .get(id, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setPlan(data);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(message(e));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [id, plan?.id, service]);
  function select(reportId: string, entry?: SavedPlan) {
    setTracking(undefined);
    const choice = entry ?? plans.find((p) => p.reportId === reportId);
    setParams(choice ? { plan: choice.id } : { report: reportId }, {
      replace: true,
    });
    setMinutes(String(choice?.dailyMinutes ?? 30));
    setLoading(!!choice && choice.id !== plan?.id);
    setError("");
  }
  async function generate(regenerate: boolean) {
    if (busy || !report || !library.configured) return;
    setTracking(undefined);
    setConfirm(false);
    setError("");
    setAction("generate");
    try {
      const result = await service.generate(
        report.id,
        Number(minutes),
        regenerate,
      );
      setPlans((prev) => [result, ...prev.filter((p) => p.id !== result.id)]);
      setPlan(result);
      setParams({ plan: result.id }, { replace: true });
    } catch (e) {
      setError(message(e));
    } finally {
      setAction(null);
    }
  }
  async function mark(index: number, completed: boolean) {
    if (!plan || busy) return;
    setAction("mark");
    setTracking({ index, message: "Saving progress…" });
    setError("");
    try {
      setPlan(await service.mark(plan.id, index, completed));
      setTracking({ index, message: "Progress saved." });
    } catch (e) {
      setTracking({ index, message: message(e) });
    } finally {
      setAction(null);
    }
  }
  if (!report)
    return (
      <section className="panel roadmap">
        <BookOpenCheck className="resultIcon" />
        <h1>Learning roadmap</h1>
        <p>
          Finish an assessment to build a study plan from your topic evidence.
        </p>
        <Link className="reportLink" to="/assessment">
          Go to assessment <ArrowUpRight size={16} />
        </Link>
      </section>
    );
  return (
    <div className="roadmap">
      <div className="pageHead">
        <div>
          <span className="eyeline">{report.role}</span>
          <h1>Learning roadmap</h1>
          <p>Choose a report and the time you have each day.</p>
        </div>
        <Link to={"/reports?id=" + report.id} className="reportLink">
          Source report <ArrowUpRight size={15} />
        </Link>
      </div>
      <section className="panel planSettings">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (saved) {
              if (saved.id === id) setConfirm(true);
              else select(saved.reportId, saved);
            } else void generate(false);
          }}
        >
          <label>
            Assessment report
            <Select
              value={report.id}
              disabled={busy}
              onChange={(e) => select(e.target.value)}
            >
              {library.reports.map((r, i) => (
                <option key={r.id} value={r.id}>
                  #{library.reports.length - i} ·{" "}
                  {new Date(r.completedAt).toLocaleString()} · {r.score}/
                  {r.answered}
                </option>
              ))}
            </Select>
          </label>
          <label>
            Minutes per day
            <Input
              type="number"
              min={10}
              max={180}
              required
              value={minutes}
              disabled={busy}
              onChange={(e) => setMinutes(e.target.value)}
            />
          </label>
          <Button
            type="submit"
            disabled={
              busy || (!library.configured && (!saved || saved.id === id))
            }
          >
            {action === "generate" ? (
              <>
                <LoadingSpinner />
                Generating…
              </>
            ) : saved?.id === id && saved ? (
              <>
                <RefreshCw size={17} />
                Regenerate
              </>
            ) : saved ? (
              "Open saved plan"
            ) : (
              <>
                <Sparkles size={18} />
                Generate roadmap
              </>
            )}
          </Button>
        </form>
        {!library.configured ? (
          <p className="configNotice" role="status">
            Gemini generation is unavailable. Configure the backend API key and
            model. Saved plans and reports remain accessible.
          </p>
        ) : (
          <p>
            Generation sends topic evidence without your name or email to
            Gemini. Opening a saved plan uses no AI quota.
          </p>
        )}
        {plans.length > 0 && (
          <label className="savedPicker">
            Saved roadmaps
            <Select
              disabled={busy}
              value={id ?? ""}
              onChange={(e) => {
                const entry = plans.find((p) => p.id === e.target.value);
                if (entry) select(entry.reportId, entry);
              }}
            >
              {!id && (
                <option value="" disabled>
                  Choose a saved roadmap
                </option>
              )}
              {plans.map((p, i) => (
                <option key={p.id} value={p.id}>
                  #{plans.length - i} · {p.dailyMinutes} min/day ·{" "}
                  {new Date(p.createdAt).toLocaleString()} · Report #
                  {library.reports.length -
                    library.reports.findIndex((r) => r.id === p.reportId)}
                </option>
              ))}
            </Select>
          </label>
        )}
      </section>
      {error && (
        <Alert>
          {error}{" "}
          <button className="underline" onClick={reload}>
            Reload plans
          </button>
        </Alert>
      )}
      {loading ? (
        <div className="flex justify-center gap-3 p-8">
          <LoadingSpinner />
          Opening saved plan…
        </div>
      ) : plan && plan.id === id ? (
        <PlanDetails
          key={plan.id}
          plan={plan}
          mark={mark}
          busy={busy}
          tracking={tracking}
        />
      ) : (
        !error && (
          <section className="panel blank">
            <BookOpenCheck />
            <h2>No saved plan for this report</h2>
            <p>
              Generate a roadmap to see personalised feedback, exercises and
              progress here.
            </p>
          </section>
        )
      )}
      {confirm && (
        <Modal title="Regenerate this plan?" close={() => setConfirm(false)}>
          <p>
            This sends a new request to Gemini and uses quota. The previous plan
            and its progress will stay in saved roadmaps.
          </p>
          <div className="examActions">
            <Button className="outlineBtn" onClick={() => setConfirm(false)}>
              Cancel
            </Button>
            <Button onClick={() => generate(true)}>Generate new version</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function PlanDetails({
  plan,
  mark,
  busy,
  tracking,
}: {
  tracking?: { index: number; message: string };
  plan: Plan;
  mark: (i: number, value: boolean) => void;
  busy: boolean;
}) {
  const done = plan.activities.filter((a) => a.completed).length;
  const [params] = useSearchParams();
  const next = plan.activities.findIndex((a) => !a.completed);
  function openActivity(i: number) {
    const section = document.getElementById("study-" + i);
    const details = section?.querySelector("details");
    if (details) details.open = true;
    section?.focus({ preventScroll: true });
    section?.scrollIntoView({ block: "center" });
  }
  const [resumeAt] = useState(() =>
    params.get("continue") === "1" ? next : -1,
  );
  useEffect(() => {
    if (resumeAt >= 0) openActivity(resumeAt);
  }, [resumeAt]);
  const total = plan.activities.reduce((sum, a) => sum + a.minutes, 0);
  return (
    <>
      <section className="panel">
        <div className="panelHead">
          <h2>Personalised feedback</h2>
          <span>
            {plan.provider} · {plan.dailyMinutes} min/day
          </span>
        </div>
        {next >= 0 && (
          <Button className="mb-4" onClick={() => openActivity(next)}>
            Continue learning · {plan.activities[next].topic}
          </Button>
        )}
        <p>
          Topic findings come from the assessment. AI suggestions are for
          practice only.
        </p>
        {plan.activities.map((a) => (
          <div key={a.topic} className="feedbackRow">
            <div>
              <b>{a.topic}</b>
              <small>
                {a.status} · {a.correct}/{a.answered} correct
              </small>
            </div>
            <p>{a.insight}</p>
          </div>
        ))}
      </section>
      <section className="panel">
        <div className="panelHead">
          <h2>Study activities</h2>
          <span aria-live="polite">
            {done} of {plan.activities.length} complete ·{" "}
            {Math.round((done * 10000) / plan.activities.length) / 100}% ·{" "}
            {total} min total
          </span>
        </div>
        <progress
          className="studyProgress"
          aria-label="Completed activities"
          max={plan.activities.length}
          value={done}
        />
        <p>
          Work in priority order at your own pace. Each activity fits within one
          daily study session.
        </p>
        {plan.activities.map((a, i) => (
          <div
            className="studyItem"
            key={a.topic}
            id={"study-" + i}
            tabIndex={-1}
          >
            <div className="studyTitle">
              <span className="priority" data-priority={a.priority}>
                {a.priority}
              </span>
              <h3>
                {a.subject} · {a.topic}
              </h3>
              <span className="duration">
                <Clock3 size={15} />
                {a.minutes} min
              </span>
            </div>
            <p>
              {a.level} · {a.objective}
            </p>
            <dl>
              {[
                ["Exercise", a.exercise],
                ["Completion criteria", a.criteria],
                ["Reassessment", a.reassessment],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            <details>
              <summary>Ungraded practice · {a.practiceKind}</summary>
              <p>{a.practice}</p>
              <details>
                <summary>Show hint</summary>
                <p>{a.hint}</p>
              </details>
            </details>
            <label className="checkStudy">
              <input
                type="checkbox"
                checked={a.completed}
                disabled={busy}
                onChange={(e) => mark(i, e.target.checked)}
              />
              {a.completed ? "Completed" : "Mark complete"}
              <span className="sr-only"> {a.topic}</span>
            </label>
            {tracking?.index === i && <p role="status">{tracking.message}</p>}
          </div>
        ))}
        {done === plan.activities.length && (
          <div className="flex items-center gap-2 mt-5">
            <CheckCircle2 size={19} />
            All activities complete.{" "}
            <Link className="reportLink" to="/assessment">
              Reassess your skills
            </Link>
          </div>
        )}
      </section>
    </>
  );
}
