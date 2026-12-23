import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { isAxiosError } from "axios";
import { ArrowRight, RefreshCw, BookOpenCheck } from "lucide-react";
import { Alert, Button, Modal, Select } from "../components/ui/Controls";
import type {
  Centre,
  Feedback,
  Mistake,
  PracticeService,
} from "../services/practice";
import type { Question } from "../types/assessment";
import { Prompt } from "./Assessment";

function message(e: unknown) {
  return isAxiosError(e) && typeof e.response?.data?.detail === "string"
    ? e.response.data.detail
    : "Couldn't save or load this exercise. Please try again.";
}
export function Reassess({
  topic,
  service,
}: {
  topic: string;
  service: PracticeService;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();
  async function start() {
    setBusy(true);
    setError("");
    try {
      await service.reassess(topic);
      navigate("/assessment");
    } catch (e) {
      setError(message(e));
      setBusy(false);
    }
  }
  return (
    <div>
      <button className="textAction" disabled={busy} onClick={start}>
        <RefreshCw size={15} />
        {busy ? "Starting…" : "Reassess " + topic}
      </button>
      {error && (
        <Alert>
          {error} <Link to="/assessment">Open assessment</Link>
        </Alert>
      )}
    </div>
  );
}

function Quiz({
  item,
  service,
  done,
  next,
}: {
  item: Question;
  service: PracticeService;
  done?: () => void;
  next?: (correct: boolean) => void;
}) {
  const [choice, setChoice] = useState<number>();
  const [result, setResult] = useState<Feedback>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit() {
    if (choice === undefined || busy || result) return;
    setBusy(true);
    setError("");
    try {
      setResult(await service.answer(item.id, choice));
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="exam prompt">
      <Prompt question={item} />
      <fieldset disabled={!!result || busy}>
        <legend className="sr-only">Choose one answer</legend>
        {item.choices.map((option, i) => (
          <label key={i}>
            <input
              name="practice"
              type="radio"
              checked={choice === i}
              onChange={() => setChoice(i)}
            />
            {option}
          </label>
        ))}
      </fieldset>
      {error && <Alert>{error}</Alert>}
      {result ? (
        <>
          <div
            role="status"
            className={"practiceFeedback " + (result.correct ? "success" : "")}
          >
            <h3>{result.correct ? "Correct" : "Incorrect"}</h3>
            <p>
              Correct answer · <b>{result.answer}</b>
            </p>
            <p>{result.explanation}</p>
          </div>
          {next ? (
            <Button onClick={() => next(result.correct)}>
              Next question <ArrowRight size={16} />
            </Button>
          ) : (
            <Button onClick={done}>Back to notebook</Button>
          )}
        </>
      ) : (
        <Button disabled={choice === undefined || busy} onClick={submit}>
          {busy ? "Submitting…" : "Submit answer"}
        </Button>
      )}
    </div>
  );
}

function Reflection({
  task,
  planId,
  service,
}: {
  task: Centre["tasks"][number];
  planId: string;
  service: PracticeService;
}) {
  const [response, setResponse] = useState("");
  const [requestId] = useState(() => crypto.randomUUID());
  const [result, setResult] = useState<{ hint: string; criteria: string }>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function record() {
    setBusy(true);
    setError("");
    try {
      setResult(
        await service.reflect(planId, task.topic, response.trim(), requestId),
      );
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel reflection">
      <span className="eyeline">Saved roadmap · Ungraded</span>
      <h2>
        {task.topic} · {task.kind}
      </h2>
      <p className="whitespace-pre-wrap">{task.prompt}</p>
      <label>
        Your response
        <textarea
          className="field"
          rows={4}
          maxLength={3000}
          disabled={busy || !!result}
          value={response}
          onChange={(e) => setResponse(e.target.value)}
        />
      </label>
      {error && <Alert>{error}</Alert>}
      {result ? (
        <div className="practiceFeedback success" role="status">
          <b>Saved for self-review</b>
          <p>Hint · {result.hint}</p>
          <p>Completion criteria · {result.criteria}</p>
        </div>
      ) : (
        <Button disabled={!response.trim() || busy} onClick={record}>
          {busy ? "Saving…" : "Save response"}
        </Button>
      )}
    </section>
  );
}

export function Practice({
  data,
  service,
}: {
  data: Centre;
  service: PracticeService;
}) {
  const [params] = useSearchParams();
  const requested = params.get("topic");
  const [topic, setTopic] = useState(
    requested && Object.hasOwn(data.topics, requested)
      ? requested
      : (data.recommendations[0]?.topic ??
          data.tasks[0]?.topic ??
          Object.keys(data.topics)[0]),
  );
  const initial = (t: string) =>
    data.recommendations.find((r) => r.topic === t)?.canReassess
      ? "Foundational"
      : "Medium";
  const [level, setLevel] = useState(initial(topic));
  const [ai, setAI] = useState(params.get("mode") === "ai");
  const [kind, setKind] = useState("Concept");
  const [item, setItem] = useState<Question & { fallback?: string }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const task = data.tasks.find((t) => t.topic === topic);
  const recommendation = data.recommendations.find((r) => r.topic === topic);
  function choose(t: string) {
    setTopic(t);
    setLevel(initial(t));
    setItem(undefined);
    setError("");
  }
  async function load(correct?: boolean) {
    const step = ai && correct !== undefined ? (correct ? 1 : -1) : 0;
    const difficulty = data.levels[data.levels.indexOf(level) + step] ?? level;
    setBusy(true);
    setError("");
    try {
      setItem(
        ai
          ? await service.drill(topic, difficulty, kind)
          : await service.question(topic, difficulty),
      );
      setLevel(difficulty);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="learning">
      <div className="pageHead">
        <div>
          <span className="eyeline">Independent practice</span>
          <h1>Practice centre</h1>
          <p>Get immediate feedback without changing your assessment score.</p>
          <Link className="textAction" to="/progress">
            Progress analytics →
          </Link>
        </div>
        <Link to="/mistakes" className="btn outlineBtn">
          Mistake notebook
        </Link>
      </div>
      <div className="practiceGrid">
        <div>
          <section className="panel">
            <div className="chips" role="group" aria-label="Question source">
              {["Question bank", "AI assessment"].map((name, i) => (
                <button
                  key={name}
                  disabled={busy}
                  aria-pressed={ai === Boolean(i)}
                  onClick={() => {
                    setAI(Boolean(i));
                    choose(topic);
                  }}
                >
                  {name}
                </button>
              ))}
            </div>
            {ai && (
              <>
                <p>
                  Java Developer · Ungraded. Correct answers raise the
                  difficulty and mistakes lower it. AI answers can be wrong.
                </p>
                <label>
                  Question format
                  <Select
                    disabled={busy}
                    value={kind}
                    onChange={(e) => {
                      setKind(e.target.value);
                      setItem(undefined);
                      setError("");
                    }}
                  >
                    {["Concept", "Predict output", "Debugging"].map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </Select>
                </label>
              </>
            )}
            <div className="pickers">
              <label>
                Topic
                <Select
                  disabled={busy}
                  value={topic}
                  onChange={(e) => choose(e.target.value)}
                >
                  {Object.entries(data.topics).map(([t, s]) => (
                    <option key={t} value={t}>
                      {s} · {t}
                    </option>
                  ))}
                </Select>
              </label>
              <label>
                Difficulty
                <Select
                  disabled={busy}
                  value={level}
                  onChange={(e) => {
                    setLevel(e.target.value);
                    setItem(undefined);
                    setError("");
                  }}
                >
                  {data.levels.map((l) => (
                    <option key={l}>{l}</option>
                  ))}
                </Select>
              </label>
            </div>
            {error && <Alert>{error}</Alert>}
            {busy ? (
              <p role="status">Loading question…</p>
            ) : item ? (
              <>
                {ai &&
                  (item.fallback ? (
                    <Alert>
                      {item.fallback} Using a question from the bank instead.
                    </Alert>
                  ) : (
                    <span className="eyeline">AI generated · {item.kind}</span>
                  ))}
                <Quiz key={item.id} item={item} service={service} next={load} />
              </>
            ) : (
              <Button onClick={() => load()}>
                {ai ? "Generate question" : "Start practice"}{" "}
                <ArrowRight size={17} />
              </Button>
            )}
          </section>
          {task && data.planId && (
            <Reflection
              key={task.topic}
              task={task}
              planId={data.planId}
              service={service}
            />
          )}
        </div>
        <div>
          <section className="panel">
            <h2>Recommended topics</h2>
            {data.recommendations.length ? (
              <>
                <p>Latest evidence for each topic</p>
                <div className="chips">
                  {data.recommendations.map((r) => (
                    <button
                      key={r.topic}
                      onClick={() => choose(r.topic)}
                      disabled={busy}
                      aria-pressed={topic === r.topic}
                    >
                      {r.topic}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <p>
                No practice gaps identified yet. Choose any topic to get
                started.
              </p>
            )}
            {recommendation && (
              <div className="callout">
                <b>
                  {topic} · {recommendation.status}
                </b>
                <p>{recommendation.exercise}</p>
                {recommendation.canReassess && (
                  <Reassess topic={topic} service={service} />
                )}
              </div>
            )}
            <Link
              to={data.latest ? "/reports?id=" + data.latest : "/assessment"}
            >
              {data.latest ? "Latest skill gap report" : "Take an assessment"}
            </Link>
          </section>
          <section className="panel">
            <h2>Roadmap practice</h2>
            {data.tasks.length ? (
              <div className="chips">
                {data.tasks.map((t) => (
                  <button
                    key={t.topic}
                    disabled={busy}
                    onClick={() => choose(t.topic)}
                    aria-pressed={topic === t.topic}
                  >
                    {t.topic}
                  </button>
                ))}
              </div>
            ) : (
              <p>Saved roadmap exercises will appear here.</p>
            )}
            <Link to="/roadmap">Learning roadmap</Link>
          </section>
        </div>
      </div>
    </div>
  );
}

export function Notebook({
  entries,
  service,
  reload,
}: {
  entries: Mistake[];
  service: PracticeService;
  reload: () => void;
}) {
  const [filters, setFilters] = useSearchParams();
  const subject = filters.get("subject") ?? "";
  const topic = filters.get("topic") ?? "";
  const [item, setItem] = useState<Question>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const matching = entries.filter((e) => !subject || e.subject === subject);
  async function retry(entry: Mistake) {
    setBusy(true);
    setError("");
    try {
      setItem(await service.question(entry.topic, entry.difficulty, entry.key));
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="learning">
      <div className="pageHead">
        <div>
          <h1>Mistake notebook</h1>
          <p>
            Incorrect answers from completed assessments and verified practice,
            grouped by question.
          </p>
          <Link className="textAction" to="/progress">
            Progress analytics →
          </Link>
        </div>
        <Link className="btn" to="/practice">
          Practice centre
        </Link>
      </div>
      {entries.length ? (
        <section className="panel">
          <div className="pickers">
            <label>
              Subject
              <Select
                value={subject}
                onChange={(e) =>
                  setFilters({ subject: e.target.value }, { replace: true })
                }
              >
                <option value="">All subjects</option>
                {[...new Set(entries.map((e) => e.subject))].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </Select>
            </label>
            <label>
              Topic
              <Select
                value={topic}
                onChange={(e) =>
                  setFilters(
                    { subject, topic: e.target.value },
                    { replace: true },
                  )
                }
              >
                <option value="">All topics</option>
                {[...new Set(matching.map((e) => e.topic))].map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </Select>
            </label>
          </div>
          {error && <Alert>{error}</Alert>}
          {matching
            .filter((e) => !topic || e.topic === topic)
            .map((e) => {
              const errors = e.history.filter((a) => !a.correct);
              return (
                <details className="entry" key={e.key}>
                  <summary>
                    {e.subject} · {e.topic} · {e.difficulty} · {errors.length}{" "}
                    missed {e.history[0].correct ? "· Latest correct" : ""}
                    <span>{e.prompt}</span>
                  </summary>
                  <Prompt question={e} />
                  <div className="callout">
                    <p>Last incorrect answer · {errors[0].answer}</p>
                    <p>
                      Correct answer · <b>{e.answer}</b>
                    </p>
                    <p>{e.explanation}</p>
                  </div>
                  <Button disabled={busy} onClick={() => retry(e)}>
                    Retry question
                  </Button>
                  <h3>Attempt history</h3>
                  {e.history.map((a, i) => (
                    <p key={i}>
                      {new Date(a.date).toLocaleString()} · {a.source} ·{" "}
                      {a.correct ? "Correct" : "Incorrect"} · {a.answer}
                    </p>
                  ))}
                </details>
              );
            })}
        </section>
      ) : (
        <section className="panel blank">
          <BookOpenCheck />
          <h2>No mistakes recorded</h2>
          <p>Questions you miss will be saved here for review.</p>
        </section>
      )}
      {item && (
        <Modal title="Retry question" close={reload}>
          <Quiz item={item} service={service} done={reload} />
        </Modal>
      )}
    </div>
  );
}
