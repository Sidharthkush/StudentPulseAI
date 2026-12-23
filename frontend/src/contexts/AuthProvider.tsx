import { useEffect, useState, type ReactNode } from "react";
import { onIdTokenChanged, type User } from "firebase/auth";
import { isAxiosError } from "axios";
import { auth } from "../config/firebase";
import { api } from "../services/api";
import { AuthContext, type Session } from "../hooks/useAuth";

async function check(user: User): Promise<Session["status"]> {
  if (!user.emailVerified) return "verify";
  try {
    const token = await user.getIdToken();
    const { data } = await api.get<{ uid: string }>("/auth/me", {
      headers: { Authorization: "Bearer " + token },
    });
    return data.uid === user.uid ? "ready" : "failed";
  } catch (error) {
    return isAxiosError(error) && error.response?.status === 403
      ? "verify"
      : "failed";
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session>({
    user: null,
    status: auth ? "loading" : "unavailable",
  });
  useEffect(() => {
    if (!auth) return;
    // Ignore stale API responses after logout, account switches or token refresh.
    let version = 0;
    const unsubscribe = onIdTokenChanged(auth, async (user) => {
      const request = ++version;
      if (!user) {
        setSession({ user: null, status: "guest" });
        return;
      }
      // Keep an open editor mounted during a routine refresh for the same user.
      setSession((current) =>
        current.status === "ready" && current.user === user && user.emailVerified
          ? current
          : { user, status: "loading" },
      );
      const status = await check(user);
      if (version === request) setSession({ user, status });
    });
    return () => {
      version++;
      unsubscribe();
    };
  }, []);
  return (
    <AuthContext.Provider value={session}>{children}</AuthContext.Provider>
  );
}
