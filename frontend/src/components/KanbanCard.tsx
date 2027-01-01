import { useState } from "react";
import { CardForm } from "@/components/CardForm";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import clsx from "clsx";
import type { Card } from "@/lib/kanban";

type KanbanCardProps = {
  card: Card;
  onEdit: (cardId: string, changes: Partial<Card>) => void;
  onDelete: (cardId: string) => void;
};

export const KanbanCard = ({ card, onEdit, onDelete }: KanbanCardProps) => {
  // The card as it was when its form opened.
  const [editing, setEditing] = useState<Card | null>(null);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: card.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <article
      ref={setNodeRef}
      style={style}
      className={clsx(
        "rounded-2xl border border-transparent bg-white p-4 shadow-[0_12px_24px_rgba(3,33,71,0.08)] @min-[930px]:@max-[1280px]:px-2",
        "transition-all duration-150",
        isDragging && "opacity-60 shadow-[0_18px_32px_rgba(3,33,71,0.16)]"
      )}
      data-testid={`card-${card.id}`}
    >
      {editing ? (
        <CardForm
          card={editing}
          onSave={(title, details) => {
            // Save only what the user changed. The AI or another tab may have edited the rest.
            const changes: Partial<Card> = {};
            if (title !== editing.title.trim()) changes.title = title;
            if (details !== editing.details.trim()) changes.details = details;
            if (Object.keys(changes).length) onEdit(card.id, changes);
            setEditing(null);
          }}
          onCancel={() => setEditing(null)}
        />
      ) : (
        <>
          <div
            {...attributes}
            {...listeners}
            className="cursor-grab touch-manipulation [overflow-wrap:anywhere] active:cursor-grabbing"
          >
            <h4 className="font-display text-base font-semibold text-[var(--navy-dark)]">
              {card.title}
            </h4>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[var(--gray-text)]">
              {card.details || "No details yet."}
            </p>
          </div>
          <div className="mt-3 flex items-center justify-between text-xs font-semibold">
            <button
              type="button"
              onClick={() => setEditing(card)}
              className="py-1 text-[var(--secondary-purple)] hover:underline"
              aria-label={`Edit ${card.title}`}
            >
              Edit
            </button>
            <button
              type="button"
              onClick={() => onDelete(card.id)}
              className="py-1 text-[var(--gray-text)] hover:text-[var(--navy-dark)]"
              aria-label={`Delete ${card.title}`}
            >
              Remove
            </button>
          </div>
        </>
      )}
    </article>
  );
};
