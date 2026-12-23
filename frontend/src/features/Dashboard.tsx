import { lazy, Suspense } from "react";
import { Link } from "react-router-dom";
import {
  BookOpen,
  ChartColumn,
  Compass,
  ArrowUpRight,
  Pencil,
  Plus,
} from "lucide-react";
import { LoadingSpinner } from "../components/ui/Controls";
import type { Summary } from "../services/academics";
import type { Profile } from "../types/profile";
const Chart = lazy(() => import("./SubjectChart"));
export function Dashboard({
  profile: p,
  email,
  data,
}: {
  profile: Profile;
  email: string;
  data: Summary;
}) {
  const graded = data.records.filter((r) => r.percentage !== null);
  return (
    <>
      <div className="pageHead">
        <div>
          <span className="eyeline">
            Semester {p.semester} · {p.course}
          </span>
          <h1>Welcome, {p.fullName}</h1>
        </div>
        <Link className="btn" to="/academics?add=1">
          <Plus size={18} />
          Add subject
        </Link>
      </div>
      <div className="metrics">
        <section className="panel">
          <ChartColumn />
          <h2>Overall marks</h2>
          <b>{data.overall === null ? "Pending" : data.overall + "%"}</b>
          <p>Weighted by maximum marks</p>
        </section>
        <section className="panel">
          <BookOpen />
          <h2>Subject records</h2>
          <b>{data.records.length}</b>
          <p>
            {graded.length} graded · {data.records.length - graded.length}{" "}
            pending
          </p>
        </section>
        <section className="panel">
          <Compass />
          <h2>Career goal</h2>
          <b>{p.careerGoal}</b>
          <Link to="/career">
            Review goal <ArrowUpRight size={16} />
          </Link>
        </section>
      </div>
      <section className="panel assessmentBanner">
        <div>
          <h2>Practical skills</h2>
          <p>
            {p.careerGoal === "Java Developer"
              ? "Compare your Java, DSA and DBMS answers with academic marks."
              : "Adaptive assessments currently cover Java Developer."}
          </p>
        </div>
        <div className="flex flex-wrap gap-4">
          <Link to="/assessment">
            Assessment <ArrowUpRight size={16} />
          </Link>
          <Link to="/reports">
            Skill gap report <ArrowUpRight size={16} />
          </Link>
          <Link to="/roadmap">
            Learning roadmap <ArrowUpRight size={16} />
          </Link>
          <Link to="/practice">
            Practice centre <ArrowUpRight size={16} />
          </Link>
          <Link to="/mistakes">
            Mistake notebook <ArrowUpRight size={16} />
          </Link>
          <Link to="/progress">
            Progress analytics <ArrowUpRight size={16} />
          </Link>
        </div>
      </section>
      <div className="overviewGrid">
        <section className="panel">
          <div className="panelHead">
            <h2>Subject performance</h2>
            <Link to="/academics">View records</Link>
          </div>
          {graded.length ? (
            <>
              <p>Percentage of marks by subject and semester</p>
              <Suspense fallback={<LoadingSpinner />}>
                <Chart records={graded} />
              </Suspense>
            </>
          ) : (
            <div className="blank">
              <ChartColumn />
              <h3>
                {data.records.length
                  ? "Waiting for results"
                  : "Your chart starts here"}
              </h3>
              <p>
                {data.records.length
                  ? "Add obtained marks when results arrive. Pending marks stay out of your average."
                  : "Add a subject and its marks to compare your results across semesters."}
              </p>
              <Link to="/academics">
                Manage records <ArrowUpRight size={16} />
              </Link>
            </div>
          )}
        </section>
        <section className="panel">
          <div className="panelHead">
            <h2>My profile</h2>
            <Link to="/profile/edit">
              <Pencil size={15} />
              Edit
            </Link>
          </div>
          <dl>
            {Object.entries({
              "Verified email": email,
              "College or university": p.college,
              Course: p.course,
              Specialization: p.specialization || "Not specified",
              "Graduation year": p.graduationYear,
            }).map(([key, value]) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </>
  );
}
