"use client";

import { useState, type ReactNode } from "react";
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  pointerWithin,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { KanbanColumn } from "@/components/KanbanColumn";
import { Logo } from "@/components/icons";
import { KanbanCardPreview } from "@/components/KanbanCardPreview";
import { createId, moveCard, type BoardData, type Card } from "@/lib/kanban";

type KanbanBoardProps = {
  board: BoardData;
  onChange: (change: (previous: BoardData) => BoardData) => void;
  children?: ReactNode;
};

export const KanbanBoard = ({ board, onChange, children }: KanbanBoardProps) => {
  const [activeCardId, setActiveCardId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(MouseSensor, {
      activationConstraint: { distance: 6 },
    }),
    // Press and hold to drag, so swiping over a card still scrolls the page.
    useSensor(TouchSensor, {
      activationConstraint: { delay: 200, tolerance: 8 },
    })
  );

  const handleDragStart = (event: DragStartEvent) => {
    setActiveCardId(event.active.id as string);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveCardId(null);

    if (!over || active.id === over.id) {
      return;
    }

    onChange((prev) => {
      const columns = moveCard(prev.columns, active.id as string, over.id as string);
      return columns === prev.columns ? prev : { ...prev, columns };
    });
  };

  const handleRenameColumn = (columnId: string, title: string) => {
    onChange((prev) => ({
      ...prev,
      columns: prev.columns.map((column) =>
        column.id === columnId ? { ...column, title } : column
      ),
    }));
  };

  const handleAddCard = (columnId: string, title: string, details: string) => {
    const id = createId("card");
    onChange((prev) => ({
      ...prev,
      cards: {
        ...prev.cards,
        [id]: { id, title, details },
      },
      columns: prev.columns.map((column) =>
        column.id === columnId
          ? { ...column, cardIds: [...column.cardIds, id] }
          : column
      ),
    }));
  };

  const handleEditCard = (cardId: string, changes: Partial<Card>) => {
    onChange((prev) => ({
      ...prev,
      cards: { ...prev.cards, [cardId]: { ...prev.cards[cardId], ...changes } },
    }));
  };

  const handleDeleteCard = (columnId: string, cardId: string) => {
    onChange((prev) => {
      return {
        ...prev,
        cards: Object.fromEntries(
          Object.entries(prev.cards).filter(([id]) => id !== cardId)
        ),
        columns: prev.columns.map((column) =>
          column.id === columnId
            ? {
                ...column,
                cardIds: column.cardIds.filter((id) => id !== cardId),
              }
            : column
        ),
      };
    });
  };

  const activeCard = activeCardId ? board.cards[activeCardId] : null;

  return (
    <div className="@container">
      <main className="flex min-h-dvh flex-col bg-[radial-gradient(ellipse_at_top_left,#209dd71f,transparent_50%),radial-gradient(ellipse_at_bottom_right,#7539911a,transparent_50%)] @min-[640px]:h-dvh">
        <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-[var(--stroke)] bg-white px-4 py-3">
          <Logo />
          <h1 className="mr-auto font-display text-2xl font-semibold tracking-tight text-[var(--navy-dark)]">
            Kanban Studio
          </h1>
          {children}
        </header>

        <DndContext
          id="kanban"
          sensors={sensors}
          collisionDetection={pointerWithin}
          onDragStart={handleDragStart}
          onDragCancel={() => setActiveCardId(null)}
          onDragEnd={handleDragEnd}
        >
          <section className="relative grid min-h-0 flex-1 gap-3 p-4 @min-[640px]:grid-cols-[repeat(5,minmax(200px,1fr))] @min-[640px]:grid-rows-[minmax(0,1fr)] @min-[640px]:overflow-x-auto">
            {board.columns.map((column) => (
              <KanbanColumn
                key={column.id}
                column={column}
                cards={column.cardIds.map((cardId) => board.cards[cardId])}
                onRename={handleRenameColumn}
                onAddCard={handleAddCard}
                onEditCard={handleEditCard}
                onDeleteCard={handleDeleteCard}
              />
            ))}
          </section>
          <DragOverlay>
            {activeCard ? (
              <KanbanCardPreview card={activeCard} />
            ) : null}
          </DragOverlay>
        </DndContext>
      </main>
    </div>
  );
};
