import Tutor from "../features/Tutor";
import {
  useState,
  useEffect,
  useMemo,
  lazy,
  Suspense,
  type ReactNode,
} from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import {
  BookOpen,
  LayoutDashboard,
  Compass,
  PanelLeft,
  LogOut,
  UserRound,
  Menu,
  X,
  Activity,
  ClipboardList,
  ChartNoAxesCombined,
  Route,
  NotebookPen,
  Dumbbell,
  TrendingUp,
} from "lucide-react";
import type { User } from "firebase/auth";
import type { Profile } from "../types/profile";
import { Logo } from "../components/layout/Logo";
import {
  ThemeToggle,
  Alert,
  Button,
  LoadingSpinner,
} from "../components/ui/Controls";
import { getData, type Summary, type Catalogue } from "../services/academics";
import { Career } from "../features/Career";
import { AcademicRecords } from "../features/AcademicRecords";
import { Dashboard } from "../features/Dashboard";
import { Assessment } from "../features/Assessment";
import { Reports } from "../features/Reports";
import { Roadmap } from "../features/Roadmap";
import { roadmapService, type Library } from "../services/roadmaps";
import type { AssessmentIndex } from "../types/assessment";
import { assessmentService } from "../services/assessment";
import "../styles/workspace.css";
import "../styles/learning.css";
import { Practice, Notebook } from "../features/Practice";
import {
  practiceService,
  type Centre,
  type Mistake,
  type ProgressData,
} from "../services/practice";
const Progress = lazy(() => import("../features/Progress"));

const links = [
  { to: "/dashboard", name: "Dashboard", icon: LayoutDashboard },
  { to: "/academics", name: "Academic records", icon: BookOpen },
  { to: "/career", name: "Career goals", icon: Compass },
  { to: "/assessment", name: "Assessment", icon: ClipboardList },
  { to: "/reports", name: "Skill gap report", icon: ChartNoAxesCombined },
  { to: "/roadmap", name: "Learning roadmap", icon: Route },
  { to: "/practice", name: "Practice centre", icon: Dumbbell },
  { to: "/mistakes", name: "Mistake notebook", icon: NotebookPen },
  { to: "/progress", name: "Progress analytics", icon: TrendingUp },
  { to: "/profile/edit", name: "Edit profile", icon: UserRound },
];

function Resource<T>({
  user,
  path,
  children,
}: {
  user: User;
  path: string;
  children: (data: T, refresh: () => void) => ReactNode;
}) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ data: T } | { error: true }>();
  function refresh() {
    setResult(undefined);
    setRevision((v) => v + 1);
  }
  useEffect(() => {
    const controller = new AbortController();
    getData<T>(user, path, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setResult({ data });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ error: true });
      });
    return () => controller.abort();
  }, [user, path, revision]);
  if (!result)
    return (
      <div className="flex justify-center p-10">
        <LoadingSpinner />
      </div>
    );
  if ("error" in result)
    return (
      <section className="panel">
        <Alert>
          We couldn't load this page. Check your connection and try again.
        </Alert>
        <Button onClick={refresh}>Retry</Button>
      </section>
    );
  return children(result.data, refresh);
}
export default function Workspace({
  user,
  profile,
  update,
  logout,
  logoutError,
}: {
  user: User;
  profile: Profile;
  update: (p: Profile) => void;
  logout: () => void;
  logoutError: boolean;
}) {
  const { pathname } = useLocation();
  const service = useMemo(() => assessmentService(user), [user]);
  const roadmaps = useMemo(() => roadmapService(user), [user]);
  const practice = useMemo(() => practiceService(user), [user]);
  return (
    <WorkspaceFrame profile={profile} logout={logout} logoutError={logoutError}>
      {[
        "/dashboard",
        "/practice",
        "/reports",
        "/roadmap",
        "/progress",
        "/mistakes",
      ].includes(pathname) && <Tutor key={user.uid} service={practice} />}
      {pathname === "/practice" ? (
        <Resource<Centre> key={pathname} user={user} path={pathname}>
          {(data) => <Practice data={data} service={practice} />}
        </Resource>
      ) : pathname === "/mistakes" ? (
        <Resource<Mistake[]> key={pathname} user={user} path={pathname}>
          {(entries, reload) => (
            <Notebook entries={entries} service={practice} reload={reload} />
          )}
        </Resource>
      ) : pathname === "/progress" ? (
        <Resource<ProgressData> key={pathname} user={user} path={pathname}>
          {(data) => (
            <Suspense fallback={<LoadingSpinner />}>
              <Progress data={data} service={practice} />
            </Suspense>
          )}
        </Resource>
      ) : pathname === "/roadmap" ? (
        <Resource<Library> key={pathname} user={user} path="/roadmaps">
          {(library, reload) => (
            <Roadmap library={library} service={roadmaps} reload={reload} />
          )}
        </Resource>
      ) : pathname === "/assessment" || pathname === "/reports" ? (
        <Resource<AssessmentIndex>
          key={pathname}
          user={user}
          path="/assessments"
        >
          {(index, reload) =>
            pathname === "/assessment" ? (
              <Assessment
                service={service}
                goal={profile.careerGoal}
                index={index}
                reload={reload}
              />
            ) : (
              <Reports index={index} service={service} reload={reload} />
            )
          }
        </Resource>
      ) : pathname === "/career" ? (
        <Resource<Catalogue> key="career" user={user} path="/profile/catalogue">
          {(data) => (
            <Career
              user={user}
              profile={profile}
              catalogue={data}
              update={update}
            />
          )}
        </Resource>
      ) : (
        <Resource<Summary> key={pathname} user={user} path="/academics">
          {(data, refresh) =>
            pathname === "/academics" ? (
              <AcademicRecords
                user={user}
                semester={profile.semester}
                data={data}
                refresh={refresh}
              />
            ) : (
              <Dashboard
                profile={profile}
                email={user.email ?? ""}
                data={data}
              />
            )
          }
        </Resource>
      )}
    </WorkspaceFrame>
  );
}
export function WorkspaceFrame({
  profile,
  logout,
  logoutError,
  children,
}: {
  profile: Profile;
  logout: () => void;
  logoutError: boolean;
  children: ReactNode;
}) {
  const { pathname } = useLocation();
  const [mini, setMini] = useState(false);
  const [open, setOpen] = useState(false);
  const title = links.find((item) => item.to === pathname)?.name;
  return (
    <div
      className={`workspace ${mini ? "mini" : ""} ${open ? "menuOpen" : ""}`}
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpen(false);
      }}
    >
      <aside id="side">
        <div className="brandSlot">
          <Logo />
          <Link className="compactLogo" to="/" aria-label="StudentPulse home">
            <Activity />
          </Link>
        </div>
        <div role="navigation" aria-label="Student area">
          {links.map(({ to, name, icon: Icon }) => (
            <NavLink
              onClick={() => setOpen(false)}
              to={to}
              title={name}
              aria-label={name}
              key={to}
            >
              <Icon size={19} />
              <span>{name}</span>
            </NavLink>
          ))}
        </div>
        <button className="exit" aria-label="Log out" onClick={logout}>
          <LogOut size={18} />
          <span>Log out</span>
        </button>
      </aside>
      <div className="workBody">
        <header>
          <button
            className="icon collapseSide"
            aria-label="Toggle sidebar"
            aria-expanded={!mini}
            onClick={() => setMini(!mini)}
          >
            <PanelLeft />
          </button>
          <button
            className="icon mobileSide"
            aria-controls="side"
            aria-label="Toggle menu"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
          <b>{title}</b>
          <div className="ml-auto flex items-center gap-4">
            <ThemeToggle />
            <Link
              to="/profile/edit"
              className="initials"
              aria-label="Edit my profile"
            >
              {profile.fullName
                .split(/\s+/)
                .slice(0, 2)
                .map((word) => word[0])
                .join("")
                .toUpperCase()}
            </Link>
          </div>
        </header>
        <main>
          {logoutError && <Alert>Could not sign out. Please try again.</Alert>}
          {children}
        </main>
      </div>
    </div>
  );
}
