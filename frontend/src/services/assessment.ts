import type { User } from "firebase/auth";
import type { Session, Outcome, Report } from "../types/assessment";
import { api } from "./api";
import { headers } from "./profile";

export function assessmentService(user: User) {
  async function post<T>(path: string, body?: object) {
    const { data } = await api.post<T>("/assessments/" + path, body, {
      headers: await headers(user),
    });
    return data;
  }
  return {
    start: () => post<Session>("start"),
    answer: (id: string, questionId: string, choice: number) =>
      post<Session>(id + "/answer", { questionId, choice }),
    complete: (id: string, answered: number) =>
      post<Outcome>(id + "/complete", { answered }),
    report: async (id: string, signal: AbortSignal) => {
      const { data } = await api.get<Report>("/assessments/" + id + "/report", {
        headers: await headers(user),
        signal,
      });
      return data;
    },
  };
}
export type AssessmentService = ReturnType<typeof assessmentService>;
