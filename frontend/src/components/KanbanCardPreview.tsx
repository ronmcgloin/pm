import type { Card } from "@/lib/kanban";

type KanbanCardPreviewProps = {
  card: Card;
};

export const KanbanCardPreview = ({ card }: KanbanCardPreviewProps) => (
  <article className="rounded-xl border border-[var(--primary-blue)] bg-white p-3 shadow-[var(--shadow)] [overflow-wrap:anywhere]">
    <h4 className="pr-12 font-display text-base font-semibold leading-6 text-[var(--navy-dark)] pointer-coarse:pr-16">
      {card.title}
    </h4>
    <p className="mt-1.5 whitespace-pre-wrap text-sm leading-5 text-[var(--gray-text)]">
      {card.details || "No details yet."}
    </p>
  </article>
);
