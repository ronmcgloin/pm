import { useState } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { KanbanBoard } from "@/components/KanbanBoard";
import { initialData } from "@/lib/kanban";

function TestBoard() {
  const [board, setBoard] = useState(initialData);
  return <KanbanBoard board={board} onChange={setBoard} />;
}

const getFirstColumn = () => screen.getAllByTestId(/column-/i)[0];

describe("KanbanBoard", () => {
  it("renders five columns", () => {
    render(<TestBoard />);
    expect(screen.getAllByTestId(/column-/i)).toHaveLength(5);
  });

  it("renames a column", async () => {
    render(<TestBoard />);
    const column = getFirstColumn();
    const input = within(column).getByLabelText("Column title");
    await userEvent.clear(input);
    await userEvent.type(input, "New Name");
    expect(screen.queryByText("New Name")).not.toBeInTheDocument();
    await userEvent.keyboard("{Enter}");
    expect(input).toHaveValue("New Name");
    expect(screen.getByText("New Name")).toBeInTheDocument();
  });

  it("edits the same card in place and trims both fields", async () => {
    const user = userEvent.setup();
    render(<TestBoard />);
    const column = within(getFirstColumn());
    const card = within(column.getByTestId("card-card-1"));
    await user.click(card.getByRole("button", { name: "Edit Align roadmap themes" }));
    const title = card.getByLabelText("Card title");
    const details = card.getByLabelText("Details");
    expect(title).toHaveValue("Align roadmap themes");
    expect(details).toHaveValue("Draft quarterly themes with impact statements and metrics.");
    await user.clear(title);
    await user.type(title, "  Plan release  ");
    await user.clear(details);
    await user.type(details, "  Next week  ");
    await user.click(card.getByRole("button", { name: "Save" }));

    expect(column.getAllByTestId(/^card-/).map((el) => el.dataset.testid)).toEqual([
      "card-card-1", "card-card-2",
    ]);
    expect(card.getByRole("heading").textContent).toBe("Plan release");
    expect(card.getByText("Next week").textContent).toBe("Next week");
  });

  it("rejects blank titles and discards cancelled edits", async () => {
    const user = userEvent.setup();
    render(<TestBoard />);
    const card = within(screen.getByTestId("card-card-1"));
    await user.click(card.getByRole("button", { name: /^Edit / }));
    await user.clear(card.getByLabelText("Card title"));
    await user.type(card.getByLabelText("Card title"), "   ");
    await user.clear(card.getByLabelText("Details"));
    expect(card.getByRole("button", { name: "Save" })).toBeDisabled();
    await user.click(card.getByRole("button", { name: "Cancel" }));
    expect(card.getByText("Align roadmap themes")).toBeInTheDocument();
    expect(card.getByText(/Draft quarterly themes/)).toBeInTheDocument();
  });

  it("keeps optional details empty when reopening a new card", async () => {
    const user = userEvent.setup();
    render(<TestBoard />);
    const column = within(getFirstColumn());
    await user.click(column.getByRole("button", { name: "Add a card" }));
    expect(column.getByRole("button", { name: "Add card" })).toBeDisabled();
    await user.type(column.getByLabelText("Card title"), "Follow up");
    await user.click(column.getByRole("button", { name: "Add card" }));
    expect(column.getByText("No details yet.")).toBeInTheDocument();
    await user.click(column.getByRole("button", { name: "Edit Follow up" }));
    expect(column.getByLabelText("Details")).toHaveValue("");
  });

  it("adds and removes a card", async () => {
    render(<TestBoard />);
    const column = getFirstColumn();
    const addButton = within(column).getByRole("button", {
      name: /add a card/i,
    });
    await userEvent.click(addButton);

    const titleInput = within(column).getByPlaceholderText(/card title/i);
    await userEvent.type(titleInput, "New card");
    const detailsInput = within(column).getByPlaceholderText(/details/i);
    await userEvent.type(detailsInput, "Notes");

    await userEvent.click(within(column).getByRole("button", { name: /add card/i }));

    expect(within(column).getByText("New card")).toBeInTheDocument();

    const deleteButton = within(column).getByRole("button", {
      name: /delete new card/i,
    });
    await userEvent.click(deleteButton);

    expect(within(column).queryByText("New card")).not.toBeInTheDocument();
  });
});
