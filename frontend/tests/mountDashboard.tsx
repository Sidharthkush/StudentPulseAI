import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { WorkspaceFrame } from "../src/pages/Workspace";
import { Dashboard } from "../src/features/Dashboard";
import { ThemeProvider } from "../src/contexts/ThemeProvider";
import type { Profile } from "../src/types/profile";
import type { Summary } from "../src/services/academics";

let root: Root;
export function renderDashboard(profile: Profile, data: Summary) {
  if (!root) {
    const host = document.createElement("div");
    document.body.replaceChildren(host);
    root = createRoot(host);
  }
  root.render(
    <MemoryRouter initialEntries={["/dashboard"]}>
      <ThemeProvider>
        <WorkspaceFrame
          profile={profile}
          logout={() => {
            throw Error("No test session");
          }}
          logoutError={false}
        >
          <Dashboard
            profile={profile}
            data={data}
            email={profile.uid + "@example.invalid"}
          />
        </WorkspaceFrame>
      </ThemeProvider>
    </MemoryRouter>,
  );
}
