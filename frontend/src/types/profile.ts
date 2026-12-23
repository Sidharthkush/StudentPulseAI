export const courses = ["BCA", "MCA", "B.Tech", "B.Sc", "Other"] as const;
export const goals = [
  "Full Stack Developer",
  "Frontend Developer",
  "Backend Developer",
  "Java Developer",
  "Python Developer",
  "Data Analyst",
  "AI/ML Engineer",
  "Undecided",
] as const;
export type ProfileFields = {
  fullName: string;
  college: string;
  specialization: string;
  course: (typeof courses)[number];
  semester: number;
  graduationYear: number;
  careerGoal: (typeof goals)[number];
};
export type Profile = ProfileFields & {
  uid: string;
  createdAt: string;
  updatedAt: string;
  onboardingComplete: boolean;
};
export type Draft = { [K in keyof ProfileFields]: string };
