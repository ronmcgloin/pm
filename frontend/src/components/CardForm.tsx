import { useState, type FormEvent } from "react";
import type { Card } from "@/lib/kanban";

type CardFormProps = {
  card?: Card;
  onSave: (title: string, details: string) => void;
  onCancel: () => void;
};

export const CardForm = ({ card, onSave, onCancel }: CardFormProps) => {
  const [title, setTitle] = useState(card?.title ?? "");
  const [details, setDetails] = useState(card?.details ?? "");

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (title.trim()) onSave(title.trim(), details.trim());
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <input
        autoFocus
        required
        aria-label="Card title"
        placeholder="Card title"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        className="w-full rounded-xl border border-[var(--stroke)] bg-white px-3 py-2 text-sm font-medium text-[var(--navy-dark)] outline-none focus:border-[var(--primary-blue)] @min-[930px]:@max-[1280px]:px-2 @min-[930px]:@max-[1280px]:text-xs"
      />
      <textarea
        aria-label="Details"
        placeholder="Details"
        rows={4}
        value={details}
        onChange={(event) => setDetails(event.target.value)}
        className="w-full resize-y rounded-xl border border-[var(--stroke)] bg-white px-3 py-2 text-sm text-[var(--navy-dark)] outline-none focus:border-[var(--primary-blue)] @min-[930px]:@max-[1280px]:px-2 @min-[930px]:@max-[1280px]:text-xs"
      />
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="submit"
          disabled={!title.trim()}
          className="rounded-full bg-[var(--secondary-purple)] px-3 py-2 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-50"
        >
          {card ? "Save" : "Add card"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-full border border-[var(--stroke)] px-3 py-2 text-xs font-semibold text-[var(--navy-dark)] hover:border-[var(--primary-blue)]"
        >
          Cancel
        </button>
      </div>
    </form>
  );
};
