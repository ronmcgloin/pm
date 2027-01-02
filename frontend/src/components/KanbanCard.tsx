import { useState } from "react";
import { CardForm } from "@/components/CardForm";
import { DeleteIcon, EditIcon } from "@/components/icons";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import clsx from "clsx";
import type { Card } from "@/lib/kanban";

type KanbanCardProps = {
  card: Card;
  onEdit: (cardId: string, changes: Partial<Card>) => void;
  onDelete: (cardId: string) => void;
};

const iconButton =
  "grid size-7 place-items-center rounded-lg text-[var(--gray-text)] transition-colors pointer-coarse:size-9";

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
        "relative shrink-0 rounded-xl border border-[var(--stroke)] bg-white p-3 shadow-sm",
        "transition-all duration-150 hover:shadow-md",
        isDragging && "opacity-40"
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
            <h4 className="pr-12 font-display text-base font-semibold leading-6 text-[var(--navy-dark)] pointer-coarse:pr-16">
              {card.title}
            </h4>
            <p className="mt-1.5 whitespace-pre-wrap text-sm leading-5 text-[var(--gray-text)]">
              {card.details || "No details yet."}
            </p>
          </div>
          <div className="absolute right-1 top-2 flex">
            <button
              type="button"
              onClick={() => setEditing(card)}
              className={`${iconButton} hover:bg-sky-50 hover:text-[var(--primary-blue)]`}
              aria-label={`Edit ${card.title}`}
              title="Edit card"
            >
              <EditIcon />
            </button>
            <button
              type="button"
              onClick={() => onDelete(card.id)}
              className={`${iconButton} hover:bg-red-50 hover:text-red-700`}
              aria-label={`Delete ${card.title}`}
              title="Delete card"
            >
              <DeleteIcon />
            </button>
          </div>
        </>
      )}
    </article>
  );
};
