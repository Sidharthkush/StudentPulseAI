import { useState, type FormEvent } from "react";
import { Navigate, Link } from "react-router-dom";
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from "firebase/auth";
import { FirebaseError } from "firebase/app";
import { ArrowRight, MailCheck, ShieldAlert } from "lucide-react";
import { auth } from "../config/firebase";
import { useAuth } from "../hooks/useAuth";
import { authError } from "../utils/authError";
import { Logo } from "../components/layout/Logo";
import {
  Button,
  Input,
  PasswordInput,
  Card,
  ThemeToggle,
  LoadingSpinner,
  Alert,
} from "../components/ui/Controls";
import "../styles/auth.css";

type Mode = "login" | "register" | "reset";
export default function Auth({ mode }: { mode: Mode }) {
  return (
    <div className="auth">
      <header>
        <div className="wrap flex items-center justify-between">
          <Logo />
          <ThemeToggle />
        </div>
      </header>
      <main>
        <Card>
          <Screen key={mode} mode={mode} />
        </Card>
      </main>
    </div>
  );
}

function Screen({ mode }: { mode: Mode }) {
  const { user, status } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const register = mode === "register",
    reset = mode === "reset";
  async function run(action: () => Promise<unknown>) {
    if (!auth || busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
    } catch (e) {
      setError(authError(e));
    } finally {
      setBusy(false);
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email")).trim();
    const password = String(form.get("password"));
    if (register && password.trim().length < 8) {
      setError(
        "Use at least 8 characters, excluding leading and trailing spaces.",
      );
      return;
    }
    if (register && form.get("confirm") !== password) {
      setError("The passwords don't match.");
      return;
    }
    void run(async () => {
      if (!auth) return;
      if (reset) {
        try {
          await sendPasswordResetEmail(auth, email);
        } catch (e) {
          if (!(e instanceof FirebaseError && e.code === "auth/user-not-found"))
            throw e;
        }
        setNotice(
          "If an account exists for that email, check your inbox for a reset link.",
        );
      } else if (register) {
        const result = await createUserWithEmailAndPassword(
          auth,
          email,
          password,
        );
        await sendEmailVerification(result.user);
        setNotice("Verification email sent. Check your inbox and spam folder.");
      } else await signInWithEmailAndPassword(auth, email, password);
    });
  }
  const feedback = (
    <>
      {busy && <LoadingSpinner />}
      {error && <Alert>{error}</Alert>}
      {notice && (
        <p role="status" className="notice">
          {notice}
        </p>
      )}
    </>
  );
  if (status === "loading")
    return (
      <div className="flex gap-3">
        <LoadingSpinner />
        Checking your session…
      </div>
    );
  if (user) {
    if (status === "ready") return <Navigate to="/dashboard" replace />;
    return (
      <div className="authStack">
        {status === "verify" ? (
          <>
            <MailCheck className="authIcon" />
            <h1>Verify your email</h1>
            <p>
              Open the verification link sent to <b>{user.email}</b>, then
              return here to continue. If you need a new link, send another
              email.
            </p>
            <Button
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await user.reload();
                  if (!user.emailVerified) {
                    setError(
                      "Your email is still unverified. Open the latest link first.",
                    );
                    return;
                  }
                  await user.getIdToken(true);
                })
              }
            >
              I've verified my email
            </Button>
            <Button
              disabled={busy}
              className="outlineBtn"
              onClick={() =>
                run(async () => {
                  await sendEmailVerification(user);
                  setNotice("Verification email sent.");
                })
              }
            >
              Resend verification email
            </Button>
          </>
        ) : status === "failed" ? (
          <>
            <ShieldAlert className="authIcon" />
            <h1>Session unavailable</h1>
            <p>
              We couldn't verify your session with the server. Check your
              connection and the Firebase Admin configuration, or sign in again.
            </p>
            <Button disabled={busy} onClick={() => window.location.reload()}>
              Try again
            </Button>
          </>
        ) : null}
        {feedback}
        <button
          disabled={busy}
          className="textLink"
          onClick={() => run(() => signOut(auth!))}
        >
          Log out
        </button>
      </div>
    );
  }

  return (
    <div className="authStack">
      <div>
        <h1>
          {reset
            ? "Reset your password"
            : register
              ? "Create your account"
              : "Welcome back"}
        </h1>
        <p>
          {reset
            ? "Enter your account email to request a reset link."
            : register
              ? "Start your personalised learning journey."
              : "Sign in to your StudentPulse account."}
        </p>
      </div>
      {!auth && (
        <p role="status" className="warning">
          Sign-in is unavailable. Configure Firebase in the local environment
          files to enable authentication.
        </p>
      )}
      {!reset && (
        <>
          <Button
            disabled={busy || !auth}
            className="outlineBtn"
            onClick={() =>
              run(() => signInWithPopup(auth!, new GoogleAuthProvider()))
            }
          >
            <span className="googleMark" aria-hidden="true">
              G
            </span>{" "}
            Continue with Google
          </Button>
          <div className="divider">or use email</div>
        </>
      )}
      <form className="authStack" onSubmit={submit}>
        <div>
          <label htmlFor="email">Email address</label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            name="email"
            required
            placeholder="you@college.edu"
          />
        </div>
        {!reset && (
          <>
            <div>
              <div className="flex justify-between gap-1">
                <label htmlFor="password">Password</label>
                {!register && (
                  <Link to="/forgot-password">Forgot password?</Link>
                )}
              </div>
              <PasswordInput
                id="password"
                name="password"
                autoComplete={register ? "new-password" : "current-password"}
                required
                minLength={register ? 8 : undefined}
                placeholder={
                  register ? "At least 8 characters" : "Enter your password"
                }
              />
            </div>
            {register && (
              <div>
                <label htmlFor="confirm">Confirm password</label>
                <PasswordInput
                  id="confirm"
                  name="confirm"
                  autoComplete="new-password"
                  required
                  placeholder="Repeat your password"
                />
              </div>
            )}
          </>
        )}
        {feedback}
        <Button type="submit" disabled={busy || !auth}>
          {reset ? "Send reset link" : register ? "Create account" : "Sign in"}
          <ArrowRight size={18} />
        </Button>
      </form>
      <p className="text-center">
        {reset
          ? ""
          : register
            ? "Already have an account? "
            : "New to StudentPulse? "}
        <Link to={register || reset ? "/login" : "/register"}>
          {reset
            ? "Back to sign in"
            : register
              ? "Sign in"
              : "Create an account"}
        </Link>
      </p>
    </div>
  );
}
