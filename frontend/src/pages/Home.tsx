import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import {
  ArrowRight,
  ArrowDown,
  GraduationCap,
  ClipboardCheck,
  Route,
  Menu,
  X,
  Sparkles,
} from "lucide-react";
import { Logo } from "../components/layout/Logo";
import { Button, ThemeToggle, Modal } from "../components/ui/Controls";
import { Example, Plan } from "../features/Example";
const steps = [
  {
    icon: GraduationCap,
    title: "Set your goal",
    body: "Add your subject marks and choose a career you want to explore.",
  },
  {
    icon: ClipboardCheck,
    title: "Test your skills",
    body: "Solve practical problems and answer follow-up questions that adapt to your responses.",
  },
  {
    icon: Route,
    title: "Follow your plan",
    body: "See which topics need practice, work through suggested exercises and track your progress.",
  },
];
export default function Home() {
  const { user, status } = useAuth();
  const [menu, setMenu] = useState(false);
  const [open, setOpen] = useState(false);
  function show() {
    setMenu(false);
    setOpen(true);
  }
  return (
    <div id="top">
      <header>
        <div className="wrap flex items-center justify-between">
          <Logo />
          <div className="flex items-center gap-4">
            <nav className={menu ? "expanded" : ""} aria-label="Main">
              <a href="#top" onClick={() => setMenu(false)}>
                Home
              </a>
              <a href="#how" onClick={() => setMenu(false)}>
                How it works
              </a>
              <button onClick={show}>Example plan</button>
              {user ? (
                <Link className="btn" to="/dashboard">
                  My account
                </Link>
              ) : (
                status !== "loading" && (
                  <>
                    <Link to="/login">Sign in</Link>
                    <Link className="btn" to="/register">
                      Create account
                    </Link>
                  </>
                )
              )}
            </nav>
            <ThemeToggle />
            <button
              className="icon mobile"
              aria-label="Navigation"
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      <main>
        <section className="hero">
          <div className="wrap grid items-center">
            <div className="copy">
              <span className="eyebrow">
                <Sparkles size={16} /> AI-powered skill analysis
              </span>
              <h1>
                Go beyond
                <br />
                your marks.
                <br />
                <strong>Find your gaps.</strong>
              </h1>
              <p>
                Compare your academic marks with practical skills and get a
                personalised learning plan for your career goals.
              </p>
              <div className="flex flex-wrap gap-3">
                <Button onClick={show}>
                  View example plan <ArrowRight size={18} />
                </Button>
                <a className="btn outlineBtn" href="#how">
                  How it works <ArrowDown size={17} />
                </a>
              </div>
            </div>
            <Example />
          </div>
        </section>
        <section id="how" className="wrap">
          <h2>How it works</h2>
          <div className="grid md:grid-cols-3 gap-10">
            {steps.map(({ icon: Icon, title, body }, i) => (
              <article key={title}>
                <div className="step">
                  <Icon />
                  <span>Step 0{i + 1}</span>
                </div>
                <h3>{title}</h3>
                <p>{body}</p>
              </article>
            ))}
          </div>
        </section>
      </main>
      <footer>
        <div className="wrap flex flex-wrap gap-4 justify-between items-center">
          <Logo />
          <a href="#top">Back to top ↑</a>
        </div>
      </footer>
      {open && (
        <Modal title="Learning plan" close={() => setOpen(false)}>
          <Plan />
        </Modal>
      )}
    </div>
  );
}
