import { createContext, useContext } from "react";
import type { User } from "firebase/auth";

export type Session = {
  user: User | null;
  status: "loading" | "guest" | "verify" | "ready" | "failed" | "unavailable";
};
export const AuthContext = createContext<Session>({
  user: null,
  status: "loading",
});
export const useAuth = () => useContext(AuthContext);
