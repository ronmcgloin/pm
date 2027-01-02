import { useEffect, useRef, useState } from "react";
import { KanbanBoard } from "@/components/KanbanBoard";
import { ChatSidebar, type Message } from "@/components/ChatSidebar";
import { ChatIcon } from "@/components/icons";
import type { BoardData } from "@/lib/kanban";

type Snapshot = { board: BoardData; revision: number };
type WorkspaceProps = { username: string; onSignOut: (reason?: string) => void };

// Returns null when the session has ended.
async function readBoard(signal?: AbortSignal): Promise<Snapshot | null> {
  const response = await fetch("/api/board", { signal });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error();
  return response.json();
}

export function Workspace({ username, onSignOut }: WorkspaceProps) {
  const [board, setBoard] = useState<BoardData | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [history, setHistory] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState("");
  const [chatError, setChatError] = useState("");
  const chatButton = useRef<HTMLButtonElement>(null);
  const confirmed = useRef<Snapshot | null>(null);
  const queue = useRef<BoardData[]>([]);
  const saving = useRef<Promise<boolean> | null>(null);

  const loading = board === null && !loadFailed;
  useEffect(() => {
    if (loadFailed || loggingOut) return;
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      if (saving.current) return;
      const previous = confirmed.current;
      try {
        const snapshot = await readBoard(signal);
        if (signal.aborted) return;
        if (!snapshot) return onSignOut("Your session ended. Please sign in again.");
        // A save or a newer read may have finished while this request was in flight.
        if (saving.current || previous !== confirmed.current) return;
        confirmed.current = snapshot;
        setBoard(snapshot.board);
        setStatus("");
      } catch {
        if (signal.aborted || saving.current || previous !== confirmed.current) return;
        if (!loading) {
          setStatus("Could not refresh. Showing the last saved board.");
          return;
        }
        setLoadFailed(true);
        setError("Could not load your board. Please try again.");
      }
    }
    if (loading) {
      load();
    } else {
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") load();
      }, { signal });
      window.addEventListener("pageshow", (event) => {
        if (event.persisted) load();
      }, { signal });
    }
    return () => controller.abort();
  }, [loading, loadFailed, loggingOut, onSignOut]);

  useEffect(() => {
    function warnIfSaving(event: BeforeUnloadEvent) {
      if (saving.current || pending) event.preventDefault();
    }
    window.addEventListener("beforeunload", warnIfSaving);
    return () => window.removeEventListener("beforeunload", warnIfSaving);
  }, [pending]);

  async function saveChanges(lastSaved: Snapshot) {
    setError("");
    setStatus("Saving...");
    try {
      // Each write needs the revision returned by the preceding write.
      while (queue.current.length) {
        const response = await fetch("/api/board", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ board: queue.current[0], revision: lastSaved.revision }),
        });
        if (response.status === 401) {
          onSignOut("Your session ended. Your last change was not saved.");
          return false;
        }
        if (response.status === 409) {
          const latest = await readBoard();
          if (!latest) {
            onSignOut("Your session ended. Your last change was not saved.");
            return false;
          }
          // Edits queued during the read were based on the outdated board.
          queue.current = [];
          confirmed.current = latest;
          setBoard(latest.board);
          setStatus("");
          setError("Your changes were not saved. Another session changed the board. Review the latest version and try again.");
          return false;
        }
        if (!response.ok) throw new Error();
        lastSaved = await response.json();
        confirmed.current = lastSaved;
        queue.current.shift();
      }
      setBoard(lastSaved.board);
      setStatus("Saved");
      return true;
    } catch {
      queue.current = [];
      setBoard(lastSaved.board);
      setStatus("");
      setError("Could not save your changes. Showing the last confirmed board.");
      return false;
    } finally {
      saving.current = null;
    }
  }

  function changeBoard(change: (previous: BoardData) => BoardData) {
    if (!confirmed.current || loggingOut) return;
    const previous = queue.current.at(-1) ?? confirmed.current.board;
    const next = change(previous);
    if (next === previous) return;
    queue.current.push(next);
    setBoard(next);
    saving.current ??= saveChanges(confirmed.current);
  }

  async function sendMessage() {
    const message = draft.trim();
    if (!message || pending || loggingOut || !confirmed.current) return;
    setPending(message);
    setChatError("");
    try {
      if (saving.current && !(await saving.current)) {
        setChatError("Save failed. Check the board before sending again.");
        return;
      }
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, history, revision: confirmed.current.revision }),
      });
      if (response.status === 401) return onSignOut("Your session ended. Your message was not sent.");
      if (response.status === 409) {
        const previous = confirmed.current;
        const latest = await readBoard();
        if (!latest) return onSignOut("Your session ended. Your message was not sent.");
        if (!saving.current && previous === confirmed.current) {
          confirmed.current = latest;
          setBoard(latest.board);
        }
        setChatError("The board changed. Review it and send your message again.");
        return;
      }
      if (!response.ok) throw new Error();
      const { reply, snapshot }: { reply: string; snapshot: Snapshot | null } = await response.json();
      // A newer refresh or an in-flight manual edit takes precedence.
      if (snapshot && !saving.current && snapshot.revision > confirmed.current.revision) {
        confirmed.current = snapshot;
        setBoard(snapshot.board);
        setStatus("Saved");
        setError("");
      }
      setHistory([...history, { role: "user", content: message }, { role: "assistant", content: reply }]);
      setDraft("");
    } catch {
      setChatError("AI chat couldn’t respond. Check the board and try again.");
    } finally {
      setPending("");
    }
  }

  function closeChat() {
    setChatOpen(false);
    requestAnimationFrame(() => chatButton.current?.focus());
  }

  async function logout() {
    setLoggingOut(true);
    try {
      if (saving.current && !(await saving.current)) return;
      const response = await fetch("/api/logout", { method: "POST" });
      if (!response.ok) throw new Error();
      onSignOut();
    } catch {
      setError("Could not log out. Please try again.");
    } finally {
      setLoggingOut(false);
    }
  }

  const logoutButton = (
    <button
      type="button"
      onClick={logout}
      disabled={loggingOut || !!pending}
      className="rounded-full border border-[var(--stroke)] bg-white px-5 py-2 font-semibold text-[var(--secondary-purple)] hover:border-current disabled:opacity-50"
    >
      {loggingOut ? "Logging out..." : "Log out"}
    </button>
  );

  if (!board) {
    return (
      <main className="grid min-h-dvh place-content-center gap-4 text-center">
        {loadFailed ? (
          <>
            <p role="alert">{error}</p>
            <button
              className="font-semibold text-[var(--secondary-purple)]"
              onClick={() => {
                setError("");
                setLoadFailed(false);
              }}
            >
              Try again
            </button>
            {logoutButton}
          </>
        ) : (
          <p role="status">Loading board...</p>
        )}
      </main>
    );
  }

  return (
    <div className="flex items-start">
      <div className={chatOpen ? "min-w-0 flex-1 max-md:hidden" : "min-w-0 flex-1"}>
        <KanbanBoard board={board} onChange={changeBoard}>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span role="status" className="text-slate-600">{status || (!error && "Autosave on")}</span>
            <span className="font-semibold">{username}</span>
            {logoutButton}
            <button
              ref={chatButton}
              type="button"
              aria-expanded={chatOpen}
              aria-controls={chatOpen ? "board-chat" : undefined}
              onClick={() => chatOpen ? closeChat() : setChatOpen(true)}
              className="flex items-center gap-2 rounded-full bg-[var(--secondary-purple)] px-4 py-2 font-semibold text-white hover:brightness-110"
            >
              <ChatIcon />
              {pending ? "Thinking..." : "AI chat"}
            </button>
          </div>
          {error && <p role="alert" className="basis-full text-sm text-red-700">{error}</p>}
        </KanbanBoard>
      </div>
      {chatOpen && (
        <ChatSidebar
          history={history}
          draft={draft}
          onDraft={setDraft}
          pending={pending}
          error={chatError}
          onSend={sendMessage}
          onClose={closeChat}
        />
      )}
    </div>
  );
}
