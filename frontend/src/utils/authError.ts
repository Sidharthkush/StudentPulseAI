import { FirebaseError } from "firebase/app";
const messages: Record<string, string> = {
  "auth/email-already-in-use":
    "This email is already registered. Try signing in.",
  "auth/invalid-email": "Enter a valid email address.",
  "auth/invalid-credential": "Check your email and password and try again.",
  "auth/user-disabled": "This account has been disabled. Contact support.",
  "auth/weak-password":
    "Choose a stronger password with at least 8 characters.",
  "auth/password-does-not-meet-requirements":
    "Use a longer password with upper and lowercase letters, numbers and symbols.",
  "auth/network-request-failed":
    "Check your internet connection and try again.",
  "auth/too-many-requests":
    "Too many attempts. Please wait before trying again.",
  "auth/popup-blocked": "Allow pop-ups for this site and try again.",
  "auth/popup-closed-by-user": "Google sign-in was cancelled.",
  "auth/unauthorized-domain": "This domain is not authorised in Firebase.",
  "auth/operation-not-allowed": "Enable this sign-in method in Firebase.",
  "auth/invalid-api-key": "Check the Firebase web API key.",
  "auth/account-exists-with-different-credential":
    "Sign in with the method you used when registering.",
};
export function authError(error: unknown) {
  return (
    (error instanceof FirebaseError && messages[error.code]) ||
    "We couldn't complete that request. Please try again."
  );
}
