import type { User } from "firebase/auth";
import { api } from "./api";
import { headers } from "./profile";
import type { Profile } from "../types/profile";

export type Marks = {
  subject: string;
  semester: number;
  obtained: number | null;
  maximum: number;
};
export type Subject = Marks & { id: string; percentage: number | null };
export type Summary = { records: Subject[]; overall: number | null };
export type Catalogue = {
  version: string;
  roles: Record<string, Record<string, Record<string, string[]>> | null>;
};

export async function getData<T>(user: User, url: string, signal: AbortSignal) {
  const response = await api.get<T>(url, {
    headers: await headers(user),
    signal,
  });
  return response.data;
}
export async function writeMarks(
  user: User,
  id: string | undefined,
  fields: Marks | null,
) {
  const config = { headers: await headers(user) };
  if (!fields && id) return api.delete("/academics/" + id, config);
  if (id) return api.put<Subject>("/academics/" + id, fields, config);
  return api.post<Subject>("/academics", fields, config);
}
export async function changeGoal(user: User, careerGoal: string) {
  const { data } = await api.patch<Profile>(
    "/profile/goal",
    { careerGoal },
    { headers: await headers(user) },
  );
  if (data.uid !== user.uid || data.careerGoal !== careerGoal)
    throw Error("Goal update not confirmed");
  return data;
}
