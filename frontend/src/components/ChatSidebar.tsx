import { useEffect, useRef } from "react";

export type Message = { role: "user" | "assistant"; content: string };

type ChatProps = {
  history: Message[];
  draft: string;
  onDraft: (text: string) => void;
  pending: string;
  error: string;
  onSend: () => void;
  onClose: () => void;
};

export function ChatIcon() {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M7 4h10a4 4 0 0 1 4 4v7a4 4 0 0 1-4 4h-7l-6 3v-5a4 4 0 0 1-1-2V8a4 4 0 0 1 4-4Z" />
      <path d="M8 10h8m-8 4h5" />
    </svg>
  );
}

export function ChatSidebar({ history, draft, onDraft, pending, error, onSend, onClose }: ChatProps) {
  const input = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [history, pending, error]);

  const messages: Message[] = pending ? [...history, { role: "user", content: pending }] : history;

  return (
    <aside
      id="board-chat"
      aria-label="AI chat"
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
      className="sticky top-0 z-10 flex h-dvh w-full shrink-0 flex-col border-l border-[var(--stroke)] bg-white shadow-[var(--shadow)] md:w-[340px] 2xl:w-[380px]"
    >
      <div className="flex items-center gap-3 border-b border-[var(--stroke)] p-5">
        <div className="rounded-xl bg-[var(--navy-dark)] p-2.5 text-white"><ChatIcon /></div>
        <h2 className="flex-1 font-display text-xl font-semibold">Board assistant</h2>
        <button
          type="button"
          aria-label="Close chat"
          onClick={onClose}
          className="rounded-full p-2 text-slate-600 hover:bg-slate-100"
        >
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <path d="m5 5 10 10M15 5 5 15" />
          </svg>
        </button>
      </div>
      <div ref={log} role="log" aria-label="Conversation" className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-5 text-sm leading-6">
        {!messages.length && (
          <div className="pt-5">
            <div className="mb-4 h-1.5 w-10 rounded-full bg-[var(--accent-yellow)]" />
            <h3 className="font-display text-2xl font-semibold">How can I help?</h3>
            <p className="mb-6 mt-2 text-slate-600">
              Ask about this board or tell me which cards to create, edit or move. Changes save automatically.
            </p>
            {["What’s in progress?", "Summarize the board", "Add a card called Plan the next sprint"].map((text) => (
              <button
                key={text}
                type="button"
                className="mb-2 block w-full rounded-2xl border border-sky-100 bg-sky-50/60 px-4 py-3 text-left font-semibold hover:border-[var(--primary-blue)]"
                onClick={() => {
                  onDraft(text);
                  input.current?.focus();
                }}
              >
                {text}
              </button>
            ))}
          </div>
        )}
        {messages.map(({ role, content }, index) => (
          <div key={index} className={role === "user" ? "ml-6 text-right" : "mr-4"}>
            <p className="mb-1 text-xs font-semibold text-slate-500">{role === "user" ? "You" : "Board assistant"}</p>
            <p className={`inline-block whitespace-pre-wrap rounded-2xl px-4 py-3 text-left [overflow-wrap:anywhere] ${
              role === "user" ? "rounded-tr-sm bg-[var(--secondary-purple)] text-white" : "rounded-tl-sm bg-sky-50"
            }`}>{content}</p>
          </div>
        ))}
        {pending && <p role="status" className="font-semibold text-slate-600">Thinking...</p>}
      </div>
      <form
        className="border-t border-[var(--stroke)] p-5"
        onSubmit={(event) => {
          event.preventDefault();
          onSend();
          input.current?.focus();
        }}
      >
        {error && <p role="alert" className="mb-3 text-sm text-red-700">{error}</p>}
        <div className="rounded-2xl border border-slate-300 p-3 focus-within:border-[var(--primary-blue)] focus-within:ring-2 focus-within:ring-sky-100">
          <textarea
            ref={input}
            autoFocus
            aria-label="Message"
            placeholder="Ask about your board..."
            rows={3}
            readOnly={!!pending}
            value={pending ? "" : draft}
            onChange={(event) => onDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
            className="block w-full resize-none outline-none md:text-sm"
          />
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="text-xs text-slate-500">Shift + Enter for a new line</span>
            <button
              type="submit"
              disabled={!draft.trim() || !!pending}
              className="rounded-full bg-[var(--secondary-purple)] px-5 py-2 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-50"
            >
              Send
            </button>
          </div>
        </div>
        <p className="mt-3 text-xs leading-5 text-slate-500">
          Sending shares your board and chat with OpenRouter. Refresh or sign out to clear this chat.
        </p>
      </form>
    </aside>
  );
}
