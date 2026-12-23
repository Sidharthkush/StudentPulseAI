import { createRoot } from "react-dom/client";
import "../src/styles/profile.css";
import { ProfileForm } from "../src/features/ProfileForm";

// Exercise the form in isolation without creating a Firebase account or writing a profile.
export function mountForm(uid: string) {
  const host = document.createElement("div");
  host.className = "student";
  const main = document.createElement("main");
  host.appendChild(main);
  document.body.replaceChildren(host);
  createRoot(main).render(
    <ProfileForm
      uid={uid}
      displayName={uid}
      email={uid + "@example.invalid"}
      profile={null}
      save={async () => {
        throw Error("This component test must never submit");
      }}
    />,
  );
}
