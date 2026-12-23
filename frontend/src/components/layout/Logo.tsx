import { Activity } from "lucide-react";
export function Logo() {
  return (
    <a href="/#top" className="logo flex items-center gap-2">
      <Activity size={36} strokeWidth={2.6} />
      <span>
        StudentPulse <strong>AI</strong>
      </span>
    </a>
  );
}
