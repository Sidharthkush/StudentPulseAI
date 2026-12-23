import {
  courses,
  goals,
  type Draft,
  type Profile,
  type ProfileFields,
} from "../types/profile";
export function destination(complete: boolean, path: string) {
  if (!complete) return "/onboarding";
  return [
    "/profile/edit",
    "/academics",
    "/career",
    "/assessment",
    "/reports",
    "/roadmap",
    "/practice",
    "/mistakes",
    "/progress",
  ].includes(path)
    ? path
    : "/dashboard";
}

export const draftKey = (uid: string) => "studentpulse:setup:" + uid;
export function initialDraft(
  uid: string,
  name: string,
  profile: Profile | null,
) {
  const fields: Draft = {
    fullName: profile?.fullName ?? name,
    course: profile?.course ?? "",
    college: profile?.college ?? "",
    specialization: profile?.specialization ?? "",
    semester: String(profile?.semester ?? ""),
    graduationYear: String(profile?.graduationYear ?? ""),
    careerGoal: profile?.careerGoal ?? "",
  };
  if (!profile?.onboardingComplete) {
    try {
      const draft = JSON.parse(sessionStorage.getItem(draftKey(uid)) ?? "null");
      if (
        [0, 1, 2].includes(draft?.step) &&
        Object.keys(fields).every((k) => typeof draft.fields?.[k] === "string")
      )
        return { fields: draft.fields as Draft, step: Number(draft.step) };
    } catch {
      /* Storage can be unavailable in privacy mode. */
    }
  }
  return { fields, step: 0 };
}

export function validate(fields: Draft, step: number) {
  if (step === 0) {
    if (
      fields.fullName.trim().length < 2 ||
      fields.fullName.trim().length > 100
    )
      return "Enter a full name of 2 to 100 characters.";
    if (fields.college.trim().length < 2 || fields.college.trim().length > 180)
      return "Enter your college or university name.";
  }
  if (step === 1) {
    if (!courses.some((c) => c === fields.course)) return "Choose your course.";
    if (fields.specialization.length > 100)
      return "Keep your specialization under 101 characters.";
    if (!/^([1-9]|1[0-9]|20)$/.test(fields.semester))
      return "Enter a semester from 1 to 20.";
    if (
      !/^\d{4}$/.test(fields.graduationYear) ||
      Number(fields.graduationYear) < 1900 ||
      Number(fields.graduationYear) > 2100
    )
      return "Enter a graduation year between 1900 and 2100.";
  }
  if (step === 2 && !goals.some((g) => g === fields.careerGoal))
    return "Choose a career goal or select Undecided.";
  return "";
}

export function profileInput(d: Draft): ProfileFields {
  return {
    fullName: d.fullName.trim(),
    college: d.college.trim(),
    course: d.course as ProfileFields["course"],
    specialization: d.specialization.trim(),
    semester: Number(d.semester),
    graduationYear: Number(d.graduationYear),
    careerGoal: d.careerGoal as ProfileFields["careerGoal"],
  };
}
