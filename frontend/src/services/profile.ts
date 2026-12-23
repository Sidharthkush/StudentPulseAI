import type { User } from "firebase/auth";
import { api } from "./api";
import type { Profile, ProfileFields } from "../types/profile";

export async function headers(user: User) {
  return { Authorization: "Bearer " + (await user.getIdToken()) };
}
export async function loadProfile(user: User, signal: AbortSignal) {
  const { data } = await api.get<Profile | null>("/profile", {
    headers: await headers(user),
    signal,
  });
  if (data !== null && data.uid !== user.uid) throw Error("Unexpected profile");
  return data;
}
export async function saveProfile(user: User, fields: ProfileFields) {
  const { data } = await api.put<Profile>("/profile", fields, {
    headers: await headers(user),
  });
  if (data.uid !== user.uid || !data.onboardingComplete)
    throw Error("Profile not confirmed");
  return data;
}
