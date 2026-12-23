import type { User } from "firebase/auth";
import type { Outcome } from "../types/assessment";
import { api } from "./api";
import { headers } from "./profile";

export type SavedPlan = {
  id: string;
  reportId: string;
  dailyMinutes: number;
  createdAt: string;
  role: string;
  provider: string;
  model: string;
};
export type Library = {
  reports: Outcome[];
  plans: SavedPlan[];
  configured: boolean;
};
export type Activity = {
  topic: string;
  subject: string;
  priority: string;
  level: string;
  status: string;
  correct: number;
  answered: number;
  insight: string;
  objective: string;
  exercise: string;
  minutes: number;
  criteria: string;
  reassessment: string;
  practiceKind: string;
  practice: string;
  hint: string;
  completed: boolean;
};
export type Plan = SavedPlan & { activities: Activity[] };
export function roadmapService(user: User) {
  return {
    async get(id: string, signal: AbortSignal) {
      return (
        await api.get<Plan>("/roadmaps/" + id, {
          headers: await headers(user),
          signal,
        })
      ).data;
    },
    async generate(
      reportId: string,
      dailyMinutes: number,
      regenerate: boolean,
    ) {
      return (
        await api.post<Plan>(
          "/roadmaps",
          { reportId, dailyMinutes, regenerate },
          { headers: await headers(user), timeout: 60000 },
        )
      ).data;
    },
    async mark(id: string, index: number, completed: boolean) {
      return (
        await api.patch<Plan>(
          "/roadmaps/" + id + "/activities/" + index,
          { completed },
          { headers: await headers(user) },
        )
      ).data;
    },
  };
}
export type RoadmapService = ReturnType<typeof roadmapService>;
