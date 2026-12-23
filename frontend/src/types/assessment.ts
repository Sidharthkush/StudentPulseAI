export type Question = {
  id: string;
  topic: string;
  subject: string;
  difficulty: string;
  kind: string;
  prompt: string;
  choices: string[];
};
export type ResponseItem = Question & { selected: number };
export type Session = {
  reassessment?: string | null;
  id: string;
  role: string;
  limit: number;
  current: Question | null;
  history: ResponseItem[];
};
export type Outcome = {
  reassessment?: string | null;
  id: string;
  role: string;
  score: number;
  answered: number;
  limit: number;
  completedAt: string;
  catalogue: string;
};
export type AssessmentIndex = {
  limit: number;
  active: Session | null;
  reports: Outcome[];
};
type Evidence = {
  subject: string;
  answered: number;
  correct: number;
  accuracy: number | null;
};
export type Finding = Evidence & {
  exercise?: string;
  topic: string;
  status: "Strong" | "Developing" | "Needs practice" | "Insufficient evidence";
  coreMisses: number;
  advancedCorrect: number;
};
export type Report = Outcome & {
  subjects: (Evidence & { academic: number | null })[];
  topics: Finding[];
  practice: string[];
  rules: { minimum: number; strong: number; practice: number };
  review: (ResponseItem & { correct: boolean; explanation: string })[];
};
