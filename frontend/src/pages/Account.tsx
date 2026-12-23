import { useEffect, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { signOut, type User } from "firebase/auth";
import Workspace from "./Workspace";
import { LogOut } from "lucide-react";
import { auth } from "../config/firebase";
import { useAuth } from "../hooks/useAuth";
import { Logo } from "../components/layout/Logo";
import {
  Alert,
  Button,
  Card,
  LoadingSpinner,
  ThemeToggle,
} from "../components/ui/Controls";
import { loadProfile, saveProfile } from "../services/profile";
import { destination, draftKey } from "../utils/profile";
import type { Profile } from "../types/profile";
import { ProfileForm } from "../features/ProfileForm";
import "../styles/profile.css";

export default function Account() {
  const { user, status } = useAuth();
  if (status === "loading")
    return (
      <main className="grid min-h-screen place-items-center">
        <LoadingSpinner />
      </main>
    );
  if (!user || status !== "ready") return <Navigate to="/login" replace />;
  return <StudentArea key={user.uid} user={user} />;
}

function StudentArea({ user }: { user: User }) {
  const [profile, setProfile] = useState<Profile | null>();
  const [failed, setFailed] = useState(false);
  const [logoutError, setLogoutError] = useState(false);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    const controller = new AbortController();
    loadProfile(user, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setProfile(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [user]);

  async function logout() {
    try {
      await signOut(auth!);
      sessionStorage.removeItem(draftKey(user.uid));
    } catch {
      setLogoutError(true);
    }
  }
  const target = destination(!!profile?.onboardingComplete, pathname);
  if (
    profile?.onboardingComplete &&
    pathname === target &&
    target !== "/profile/edit"
  )
    return (
      <Workspace
        user={user}
        profile={profile}
        update={setProfile}
        logout={logout}
        logoutError={logoutError}
      />
    );
  return (
    <div className="student">
      <header>
        <div className="wrap flex items-center justify-between">
          <Logo />
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <button
              className="flex items-center gap-2 text-sm font-medium"
              onClick={logout}
            >
              <LogOut size={17} />
              Log out
            </button>
          </div>
        </div>
      </header>
      <main>
        {logoutError && <Alert>Could not sign out. Please try again.</Alert>}
        {failed ? (
          <Card>
            <Alert>
              We couldn't load your profile. Check your connection and try
              again.
            </Alert>
            <Button onClick={() => window.location.reload()}>Retry</Button>
          </Card>
        ) : profile === undefined ? (
          <div className="flex justify-center gap-3">
            <LoadingSpinner />
            Loading profile…
          </div>
        ) : pathname !== target ? (
          <Navigate replace to={target} />
        ) : (
          <ProfileForm
            uid={user.uid}
            email={user.email ?? ""}
            displayName={user.displayName ?? ""}
            profile={profile}
            save={async (fields) => {
              const data = await saveProfile(user, fields);
              setProfile(data);
              navigate("/dashboard", { replace: true });
            }}
          />
        )}
      </main>
    </div>
  );
}
