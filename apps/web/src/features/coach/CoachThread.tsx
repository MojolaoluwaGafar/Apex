import { useState, type FormEvent, type ReactNode } from "react";
import { useAuth } from "../../context/AuthContext";
import { insightsApi, type CoachMessage } from "../../api/modules";
import { useResource } from "../../hooks/useResource";
import { ErrorText } from "../../components/ui";
import { IconSparkles } from "../../components/icons";
import { useAction } from "../finance/useAction";

const loadThread = (token: string) => insightsApi.thread(token);

// Minimal renderer for the coach's markdown: list items, paragraphs and **bold**.
function renderAdvice(text: string): ReactNode {
  return text
    .split("\n")
    .filter((l) => l.trim())
    .map((line, i) => {
      const clean = line.replace(/^\s*(?:[-*]|\d+\.)\s+/, "");
      const parts = clean.split(/(\*\*[^*]+\*\*)/g).map((part, j) => (part.startsWith("**") && part.endsWith("**") ? <strong key={j}>{part.slice(2, -2)}</strong> : <span key={j}>{part}</span>));
      return <p key={i}>{parts}</p>;
    });
}

/**
 * The Claude coach as a saved thread (D27 phase 1): new advice builds on what
 * it said before, and the user can answer its follow-up question.
 */
export function CoachThread({ claudeAvailable }: { claudeAvailable: boolean }) {
  const { token } = useAuth();
  const thread = useResource(loadThread);
  const [local, setLocal] = useState<CoachMessage[] | null>(null);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const { busy, error, run } = useAction();

  const messages = local ?? thread.data?.messages ?? [];
  const last = messages.at(-1);

  // Without a key on the server the coach is rule-based only; users don't need setup steps.
  if (!claudeAvailable || !token) return null;

  const send = async (text: string | null) => {
    setPending(text ?? "What should I focus on next?");
    await run(async () => {
      const res = text === null ? await insightsApi.advice(token) : await insightsApi.reply(token, text);
      setLocal(res.messages);
      if (text !== null) setDraft("");
    });
    setPending(null);
  };

  const reply = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (draft.trim()) void send(draft.trim());
  };

  const startFresh = () => {
    if (!window.confirm("Clear this conversation with the coach? Your logged data stays.")) return;
    void run(async () => setLocal((await insightsApi.startFresh(token)).messages));
  };

  return (
    <div className="coach-thread">
      {messages.length > 0 && (
        <div className="coach-messages" aria-live="polite">
          {messages.map((m) =>
            m.role === "USER" ? (
              <div key={m.id} className="coach-msg coach-msg-user">
                {m.content}
              </div>
            ) : (
              <div key={m.id} className="coach-msg coach-msg-coach">
                {renderAdvice(m.content)}
              </div>
            ),
          )}
        </div>
      )}
      {busy && pending && (
        <div className="coach-messages">
          <div className="coach-msg coach-msg-user">{pending}</div>
          <div className="coach-msg coach-msg-coach coach-thinking">Thinking…</div>
        </div>
      )}

      {last?.role === "COACH" && (
        <form className="coach-reply" onSubmit={reply}>
          <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Answer the coach…" maxLength={2000} disabled={busy} aria-label="Reply to the coach" />
          <button type="submit" className="btn btn-primary" disabled={busy || !draft.trim()}>
            Send
          </button>
        </form>
      )}

      <div className="coach-actions">
        <button type="button" onClick={() => void send(null)} disabled={busy} className="btn btn-accent">
          <IconSparkles />
          {messages.length ? "Fresh advice" : "Get Claude's advice"}
        </button>
        {messages.length > 0 && (
          <button type="button" className="link" onClick={startFresh} disabled={busy}>
            Start fresh
          </button>
        )}
        {messages.length === 0 && <span className="stat-hint">Claude sees a summary of your stats, not your raw entries.</span>}
      </div>
      {thread.error && <ErrorText>{thread.error}</ErrorText>}
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  );
}
