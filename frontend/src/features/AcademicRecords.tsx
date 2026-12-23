import { useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { isAxiosError } from "axios";
import type { User } from "firebase/auth";
import { Plus, BookOpen, Pencil, Trash2 } from "lucide-react";
import { Button, Input, Modal, Alert } from "../components/ui/Controls";
import { writeMarks, type Subject, type Summary } from "../services/academics";

type Action = { kind: "add" } | { kind: "edit" | "delete"; row: Subject };
export function AcademicRecords({
  data,
  user,
  semester,
  refresh,
}: {
  data: Summary;
  user: User;
  semester: number;
  refresh: () => void;
}) {
  const [params, setParams] = useSearchParams();
  const [action, setAction] = useState<Action | null>(() =>
    params.get("add") === "1" ? { kind: "add" } : null,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const row = action && "row" in action ? action.row : undefined;
  const deleting = action?.kind === "delete";
  function dismiss() {
    setAction(null);
    setError("");
    if (params.has("add")) setParams({}, { replace: true });
  }
  function close() {
    if (!busy) dismiss();
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = new FormData(e.currentTarget);
    const fields = deleting
      ? null
      : {
          subject: String(form.get("subject")).trim(),
          semester: Number(form.get("semester")),
          maximum: Number(form.get("maximum")),
          obtained:
            form.get("obtained") === "" ? null : Number(form.get("obtained")),
        };
    if (fields) {
      if (!fields.subject) return setError("Enter a subject name.");
      if (!(fields.maximum > 0))
        return setError("Maximum marks must be positive.");
      if (
        fields.obtained !== null &&
        (fields.obtained < 0 || fields.obtained > fields.maximum)
      )
        return setError("Obtained marks must be between zero and the maximum.");
    }
    setBusy(true);
    setError("");
    try {
      await writeMarks(user, row?.id, fields);
      dismiss();
      refresh();
    } catch (e) {
      const code = isAxiosError(e) ? e.response?.status : undefined;
      setError(
        code === 409
          ? "This subject already exists in that semester."
          : code === 404
            ? "This record is no longer available. Refresh the page."
            : code === 422
              ? "Check your subject and marks."
              : code === 401
                ? "Your session expired. Sign in again."
                : "Could not update your records. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="pageHead">
        <div>
          <h1>Academic records</h1>
          <p>Enter results from your own syllabus.</p>
        </div>
        <Button onClick={() => setAction({ kind: "add" })}>
          <Plus size={18} />
          Add subject
        </Button>
      </div>
      <section className="panel">
        <div className="panelHead">
          <h2>All subjects</h2>
          <span>
            {data.overall === null
              ? "No graded results"
              : "Weighted total · " + data.overall + "%"}
          </span>
        </div>
        {!data.records.length ? (
          <div className="blank">
            <BookOpen />
            <h3>No subjects yet</h3>
            <p>
              Add your first subject. You can leave obtained marks blank until
              results arrive.
            </p>
          </div>
        ) : (
          <div className="tableScroll">
            <table>
              <thead>
                <tr>
                  {[
                    "Subject",
                    "Semester",
                    "Obtained",
                    "Maximum",
                    "Percentage",
                    "Actions",
                  ].map((label) => (
                    <th key={label}>{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.records.map((item) => (
                  <tr key={item.id}>
                    <td>{item.subject}</td>
                    <td>{item.semester}</td>
                    <td>{item.obtained ?? "—"}</td>
                    <td>{item.maximum}</td>
                    <td>
                      {item.percentage === null ? (
                        <span className="pending">Pending</span>
                      ) : (
                        item.percentage + "%"
                      )}
                    </td>
                    <td>
                      <div className="flex gap-2">
                        <button
                          className="icon"
                          aria-label={
                            "Edit " +
                            item.subject +
                            " semester " +
                            item.semester
                          }
                          onClick={() => setAction({ kind: "edit", row: item })}
                        >
                          <Pencil />
                        </button>
                        <button
                          className="icon danger"
                          aria-label={
                            "Delete " +
                            item.subject +
                            " semester " +
                            item.semester
                          }
                          onClick={() =>
                            setAction({ kind: "delete", row: item })
                          }
                        >
                          <Trash2 />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {action && (
        <Modal
          title={
            deleting ? "Delete record?" : row ? "Edit subject" : "Add subject"
          }
          close={close}
        >
          <form onSubmit={submit} className="recordForm">
            {deleting ? (
              <p>
                Remove <b>{row?.subject}</b> from semester {row?.semester}? This
                cannot be undone.
              </p>
            ) : (
              <>
                <label>
                  Subject name
                  <Input
                    name="subject"
                    required
                    maxLength={120}
                    defaultValue={row?.subject}
                  />
                </label>
                <label>
                  Semester
                  <Input
                    name="semester"
                    type="number"
                    required
                    min={1}
                    max={20}
                    defaultValue={row?.semester ?? semester}
                  />
                </label>
                <div className="flex gap-4">
                  <label>
                    Obtained marks
                    <Input
                      name="obtained"
                      type="number"
                      step="any"
                      min={0}
                      placeholder="Pending"
                      defaultValue={row?.obtained ?? ""}
                    />
                  </label>
                  <label>
                    Maximum marks
                    <Input
                      name="maximum"
                      type="number"
                      step="any"
                      min={0}
                      required
                      defaultValue={row?.maximum}
                    />
                  </label>
                </div>
                <p>
                  Leave obtained marks blank for pending results. Enter 0 only
                  for a recorded zero.
                </p>
              </>
            )}
            {error && <Alert>{error}</Alert>}
            <div className="flex gap-3 justify-end">
              <Button disabled={busy} className="outlineBtn" onClick={close}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={busy}
                className={deleting ? "destructive" : ""}
              >
                {busy ? "Updating…" : deleting ? "Delete" : "Save subject"}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
