import { ChartNoAxesColumn, Sparkles } from "lucide-react";
import { Badge, Card } from "../components/ui/Controls";
const results = [
  { subject: "Python", marks: 88, practice: 78 },
  { subject: "Databases", marks: 84, practice: 56 },
  { subject: "Networks", marks: 76, practice: 72 },
];
export function Example() {
  return (
    <div className="example">
      <Card>
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex gap-2 items-center">
            <ChartNoAxesColumn className="accent" strokeWidth={3} />
            Skill snapshot
          </h2>
          <Badge>Example</Badge>
        </div>
        <div className="legend flex flex-wrap gap-x-5 gap-y-2">
          <span>Academic marks</span>
          <span>Practical assessment</span>
        </div>
        {results.map(({ subject, marks, practice }) => (
          <div className="result" key={subject}>
            <h3>{subject}</h3>
            {[marks, practice].map((value, i) => (
              <div key={i} className="row">
                <span className="sr-only">
                  {i ? "Practical assessment" : "Academic marks"}
                </span>
                <div>
                  <div style={{ width: value + "%" }} />
                </div>
                {value}%
              </div>
            ))}
          </div>
        ))}
        <div className="suggest flex items-start gap-3">
          <Sparkles className="shrink-0" size={21} />
          <div>
            <h3>AI recommendation</h3>
            <p>
              Practise SQL joins with a small database of students and courses.
            </p>
          </div>
        </div>
      </Card>
    </div>
  );
}
export function Plan() {
  return (
    <div className="plan">
      <Badge>Example · Data analyst</Badge>
      <h3>Why focus on SQL joins?</h3>
      <p>
        Database marks were 84%, while practical tasks averaged 56%. Across
        several exercises, the student missed rows when combining tables. That
        pattern suggests a topic to revisit.
      </p>
      <h3>1. Compare two queries</h3>
      <p>
        Join students to course enrolments. Try INNER JOIN and LEFT JOIN. Which
        query keeps students without a course?
      </p>
      <h3>2. Check your reasoning</h3>
      <p>
        Predict what happens if a student takes two courses. Run both queries
        and explain each row.
      </p>
      <h3>3. Try a new problem</h3>
      <p>
        List all books, including those never borrowed. Compare the results with
        your predictions and review any differences.
      </p>
    </div>
  );
}
