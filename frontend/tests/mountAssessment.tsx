import { createRoot } from "react-dom/client";
import Tutor from "../src/features/Tutor";
import "../src/styles/workspace.css";
import "../src/styles/learning.css";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { Assessment } from "../src/features/Assessment";
import { Reports } from "../src/features/Reports";
import { Roadmap } from "../src/features/Roadmap";
import type { Library, RoadmapService } from "../src/services/roadmaps";
import type { AssessmentService } from "../src/services/assessment";
import type { AssessmentIndex } from "../src/types/assessment";
import { useEffect, useState } from "react";
import { Practice, Notebook } from "../src/features/Practice";
import Progress from "../src/features/Progress";
import type {
  PracticeService,
  Centre,
  ProgressData,
  Mistake,
} from "../src/services/practice";

declare global {
  interface Window {
    assessmentTest: <T>(path: string, body?: object) => Promise<T>;
  }
}
const service: AssessmentService = {
  start: () => window.assessmentTest("/start", {}),
  answer: (id, questionId, choice) =>
    window.assessmentTest("/" + id + "/answer", { questionId, choice }),
  complete: (id, answered) =>
    window.assessmentTest("/" + id + "/complete", { answered }),
  report: (id) => window.assessmentTest("/" + id + "/report"),
};
export function Screen({ report = false }: { report?: boolean }) {
  const [index, setIndex] = useState<AssessmentIndex>();
  useEffect(() => {
    window.assessmentTest<AssessmentIndex>("").then(setIndex);
  }, []);
  if (!index) return null;
  const props = { service, index, reload: () => location.reload() };
  return report ? (
    <Reports {...props} />
  ) : (
    <Assessment {...props} goal="Java Developer" />
  );
}
const roadmapService: RoadmapService = {
  get: (id) => window.assessmentTest("/roadmaps/" + id),
  generate: (reportId, dailyMinutes, regenerate) =>
    window.assessmentTest("/roadmaps", { reportId, dailyMinutes, regenerate }),
  mark: (id, i, completed) =>
    window.assessmentTest("/roadmaps/" + id + "/activities/" + i, {
      completed,
    }),
};
function TestRoadmap() {
  const [data, setData] = useState<Library>();
  useEffect(() => {
    window.assessmentTest<Library>("/roadmaps").then(setData);
  }, []);
  return data ? (
    <Roadmap
      service={roadmapService}
      library={{ ...data, configured: true }}
      reload={() => location.reload()}
    />
  ) : null;
}
const practice: PracticeService = {
  drill: (topic, difficulty, kind) =>
    window.assessmentTest("/practice/ai", { topic, difficulty, kind }),
  tutor: (question, language, history) =>
    window.assessmentTest("/tutor", { question, language, history }),
  question: (topic, difficulty, retry) =>
    window.assessmentTest("/practice/question", { topic, difficulty, retry }),
  answer: (questionId, choice) =>
    window.assessmentTest("/practice/answer", { questionId, choice }),
  reflect: (planId, topic, response, requestId) =>
    window.assessmentTest("/practice/reflection", {
      planId,
      topic,
      response,
      requestId,
    }),
  reassess: (topic) => window.assessmentTest("/reassess", { topic }),
};
function LearningTest({ path }: { path: string }) {
  const [data, setData] = useState<Centre | Mistake[] | ProgressData>();
  const [version, refresh] = useState(0);
  useEffect(() => {
    window
      .assessmentTest<Centre | Mistake[] | ProgressData>(path)
      .then(setData);
  }, [path, version]);
  if (!data) return null;
  if (Array.isArray(data))
    return (
      <Notebook
        key={version}
        entries={data}
        service={practice}
        reload={() => refresh((n) => n + 1)}
      />
    );
  if ("topics" in data && "levels" in data)
    return (
      <>
        <Practice data={data} service={practice} />
        <Tutor service={practice} />
      </>
    );
  return <Progress data={data} service={practice} />;
}
function mount() {
  const host = document.createElement("main");
  const area = document.createElement("div");
  area.className = "workspace";
  area.appendChild(host);
  document.body.replaceChildren(area);
  createRoot(host).render(
    <MemoryRouter>
      <Routes>
        <Route path="/" element={<Screen />} />
        <Route path="/reports" element={<Screen key="report" report />} />
        <Route path="/roadmap" element={<TestRoadmap />} />
        {["/practice", "/mistakes", "/progress"].map((path) => (
          <Route
            key={path}
            path={path}
            element={<LearningTest key={path} path={path} />}
          />
        ))}
      </Routes>
    </MemoryRouter>,
  );
}
mount();
