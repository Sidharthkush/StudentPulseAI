import { useState, useRef, useEffect } from "react";
import { MessageCircle, Send } from "lucide-react";
import { isAxiosError } from "axios";
import { Alert, Modal, Button, Select } from "../components/ui/Controls";
import type { PracticeService } from "../services/practice";

export default function Tutor({ service }: { service: PracticeService }) {
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [language, setLanguage] = useState("English");
  const [history, setHistory] = useState<{ question: string; reply: string }[]>(
    [],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [open, history]);
  async function ask() {
    if (!question.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      const { reply } = await service.tutor(
        question.trim(),
        language,
        history.slice(-3),
      );
      setHistory([...history, { question, reply }]);
      setQuestion("");
    } catch (e) {
      const detail = isAxiosError(e) && e.response?.data?.detail;
      setError(
        typeof detail === "string"
          ? detail
          : "Tutor unavailable. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Button className="tutorLaunch" onClick={() => setOpen(true)}>
        <MessageCircle size={20} />
        AI tutor
      </Button>
      {open && (
        <Modal title="AI tutor" close={() => setOpen(false)}>
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void ask();
            }}
          >
            <p className="text-sm text-[var(--muted)]">
              Gemini receives your question, up to three previous exchanges and
              completed topic results. Leave out private details. Check AI
              answers.
            </p>
            <label>
              Reply in
              <Select
                value={language}
                disabled={busy}
                onChange={(e) => setLanguage(e.target.value)}
              >
                <option>English</option>
                <option>Hinglish</option>
              </Select>
            </label>
            <div
              ref={log}
              role="log"
              aria-label="Conversation"
              tabIndex={0}
              className="grid gap-4 max-h-[32dvh] overflow-auto whitespace-pre-wrap wrap-anywhere text-sm"
            >
              {history.map((turn, i) => (
                <div key={i}>
                  <p className="bg-[var(--soft)] p-3 rounded-xl mb-2">
                    {turn.question}
                  </p>
                  <b>AI tutor</b>
                  <p>{turn.reply}</p>
                </div>
              ))}
              {!history.length &&
                [
                  "What should I practise based on my results?",
                  "Explain recursion with a Java example.",
                ].map((q) => (
                  <button
                    type="button"
                    className="text-left text-[var(--accent)]"
                    key={q}
                    disabled={busy}
                    onClick={() => setQuestion(q)}
                  >
                    {q}
                  </button>
                ))}
            </div>
            <label>
              Your question
              <textarea
                className="field"
                placeholder="Ask a question or follow up…"
                rows={2}
                maxLength={1200}
                disabled={busy}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
              />
            </label>
            {error && <Alert>{error}</Alert>}
            <div className="flex gap-4 flex-wrap">
              <Button type="submit" disabled={busy || !question.trim()}>
                <Send size={16} />
                {busy ? "Thinking…" : "Send"}
              </Button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setHistory([]);
                  setQuestion("");
                  setError("");
                }}
              >
                Clear chat
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
