import type { User } from "firebase/auth";
import { api } from "./api";
import { headers } from "./profile";
import type { Question, Outcome, Session } from "../types/assessment";

export type Centre = {
  topics: Record<string, string>;
  levels: string[];
  latest: string | null;
  planId: string | null;
  recommendations: {
    topic: string;
    status: string;
    exercise: string;
    reportId: string;
    canReassess: boolean;
  }[];
  tasks: { topic: string; kind: string; prompt: string }[];
};
export type Mistake = Pick<
  Question,
  "subject" | "topic" | "prompt" | "difficulty" | "kind"
> & {
  key: string;
  answer: string;
  explanation: string;
  history: { date: string; answer: string; correct: boolean; source: string }[];
};
export type Feedback = {
  correct: boolean;
  answer: string;
  explanation: string;
};
type Sample = {
  id: string;
  date: string;
  answered: number;
  correct: number;
  levels: string[];
  accuracy: number;
  status: string;
};
export type Comparison = {
  subject: string;
  topic: string;
  latest: Sample;
  initial: Sample | null;
  delta: number | null;
  canReassess: boolean;
};
export type ProgressData = {
  sessions: (Outcome & {
    subjects: {
      subject: string;
      accuracy: number | null;
      answered: number;
      correct: number;
    }[];
    sourceId?: string;
  })[];
  topics: Comparison[];
  plans: {
    id: string;
    createdAt: string;
    done: number;
    total: number;
    percentage: number;
    next: string | null;
  }[];
  practice: {
    topic: string;
    subject: string;
    difficulty: string;
    answeredAt: string;
    source: string;
    correct: boolean | null;
    prompt: string;
    response: string;
  }[];
};
export function practiceService(user: User) {
  async function post<T>(path: string, body: object) {
    return (
      await api.post<T>(path, body, {
        headers: await headers(user),
        timeout: path === "/practice/ai" || path === "/tutor" ? 60000 : 8000,
      })
    ).data;
  }
  return {
    drill: (topic: string, difficulty: string, kind: string) =>
      post<Question & { fallback?: string }>("/practice/ai", {
        topic,
        difficulty,
        kind,
      }),
    tutor: (
      question: string,
      language: string,
      history: { question: string; reply: string }[],
    ) => post<{ reply: string }>("/tutor", { question, language, history }),
    question: (topic: string, difficulty: string, retry?: string) =>
      post<Question>("/practice/question", { topic, difficulty, retry }),
    answer: (questionId: string, choice: number) =>
      post<Feedback>("/practice/answer", { questionId, choice }),
    reflect: (
      planId: string,
      topic: string,
      response: string,
      requestId: string,
    ) =>
      post<{ hint: string; criteria: string }>("/practice/reflection", {
        planId,
        topic,
        response,
        requestId,
      }),
    reassess: (topic: string) =>
      post<Session>("/assessments/reassess", { topic }),
  };
}
export type PracticeService = ReturnType<typeof practiceService>;
