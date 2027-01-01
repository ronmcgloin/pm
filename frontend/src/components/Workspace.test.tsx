import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Workspace } from "./Workspace";
import { initialData } from "@/lib/kanban";

const snapshot = { board: initialData, revision: 7 };
const request = vi.fn<typeof fetch>();
const signOut = vi.fn();

beforeEach(() => {
  vi.stubGlobal("fetch", request);
  request.mockReset();
  signOut.mockReset();
});

afterEach(() => vi.unstubAllGlobals());

function openBoard() {
  render(<Workspace username="user" onSignOut={signOut} />);
}

function rename(input: HTMLElement, value: string) {
  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
}

it("retries a failed load without writing a fallback board", async () => {
  const saved = structuredClone(snapshot);
  saved.board.columns[0].title = "From SQLite";
  request.mockRejectedValueOnce(new Error("Offline")).mockResolvedValueOnce(Response.json(saved));
  openBoard();
  expect(screen.getByText("Loading board...")).toBeInTheDocument();
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not load");
  expect(screen.queryByLabelText("Column title")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByDisplayValue("From SQLite")).toBeVisible();
  expect(request.mock.calls.map(([, options]) => options?.method ?? "GET")).toEqual(["GET", "GET"]);
});

it("does not write while typing or when a rename is blank or unchanged", async () => {
  request.mockResolvedValueOnce(Response.json(snapshot));
  openBoard();
  const title = await screen.findByDisplayValue("Backlog");
  fireEvent.change(title, { target: { value: "Draft" } });
  rename(title, "  ");
  expect(title).toHaveValue("Backlog");
  rename(title, " Backlog ");
  expect(request).toHaveBeenCalledTimes(1);
});

it("sends rapid edits in order using the last successful revision", async () => {
  const firstSave = Promise.withResolvers<Response>();
  request.mockResolvedValueOnce(Response.json(snapshot))
    .mockReturnValueOnce(firstSave.promise)
    .mockImplementationOnce(async (_, options) => {
      const { board } = JSON.parse(options?.body as string);
      return Response.json({ board, revision: 9 });
    });
  openBoard();
  const [first, second] = await screen.findAllByLabelText("Column title");
  rename(first, "Ideas");
  rename(second, "Research");
  expect(request).toHaveBeenCalledTimes(2);
  expect(screen.getByText("Saving...")).toBeInTheDocument();
  const initialWrite = JSON.parse(request.mock.calls[1][1]?.body as string);
  expect(initialWrite.revision).toBe(7);
  expect(initialWrite.board.columns[1].title).toBe("Discovery");
  await act(async () => firstSave.resolve(Response.json({ board: initialWrite.board, revision: 8 })));
  expect(await screen.findByText("Saved")).toBeVisible();
  const secondWrite = JSON.parse(request.mock.calls[2][1]?.body as string);
  expect(secondWrite.revision).toBe(8);
  expect(secondWrite.board.columns[0].title).toBe("Ideas");
  expect(secondWrite.board.columns[1].title).toBe("Research");
});

it("ignores a slow refresh that predates a local save", async () => {
  const refresh = Promise.withResolvers<Response>();
  request.mockResolvedValueOnce(Response.json(snapshot))
    .mockReturnValueOnce(refresh.promise)
    .mockImplementationOnce(async (_, options) => {
      const { board } = JSON.parse(options?.body as string);
      return Response.json({ board, revision: 8 });
    });
  openBoard();
  const title = await screen.findByDisplayValue("Backlog");
  fireEvent(window, new PageTransitionEvent("pageshow", { persisted: true }));
  rename(title, "Local edit");
  expect(await screen.findByText("Saved")).toBeVisible();
  await act(async () => refresh.resolve(Response.json(snapshot)));
  expect(title).toHaveValue("Local edit");
  expect(screen.getByText("Saved")).toBeVisible();
});

it("rolls back a failed write, drops queued edits and allows another save", async () => {
  const failed = Promise.withResolvers<Response>();
  request.mockResolvedValueOnce(Response.json(snapshot)).mockReturnValueOnce(failed.promise);
  openBoard();
  const [first, second] = await screen.findAllByLabelText("Column title");
  rename(first, "Not saved");
  rename(second, "Queued");
  await act(async () => failed.resolve(new Response(null, { status: 500 })));
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not save");
  expect(first).toHaveValue("Backlog");
  expect(second).toHaveValue("Discovery");
  expect(request).toHaveBeenCalledTimes(2);
  request.mockImplementationOnce(async (_, options) => {
    const { board } = JSON.parse(options?.body as string);
    return Response.json({ board, revision: 8 });
  });
  rename(first, "Retry");
  expect(await screen.findByText("Saved")).toBeVisible();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(first).toHaveValue("Retry");
  expect(second).toHaveValue("Discovery");
});

it.each(["load", "save"])("returns to sign-in if the session expires during %s", async (phase) => {
  if (phase === "save") request.mockResolvedValueOnce(Response.json(snapshot));
  request.mockResolvedValueOnce(new Response(null, { status: 401 }));
  openBoard();
  if (phase === "save") rename(await screen.findByDisplayValue("Backlog"), "Ideas");
  await waitFor(() => expect(signOut).toHaveBeenCalledOnce());
});

async function ask() {
  fireEvent.click(await screen.findByRole("button", { name: "AI chat" }));
  const input = screen.getByLabelText("Message");
  fireEvent.change(input, { target: { value: "Add a card" } });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
  });
}

it("waits for autosave before sending and uses the AI revision on the next edit", async () => {
  const saving = Promise.withResolvers<Response>();
  const saved = structuredClone(snapshot);
  saved.revision = 8;
  saved.board.columns[0].title = "Ideas";
  const updated = structuredClone(saved);
  updated.revision = 9;
  updated.board.cards.new = { id: "new", title: "New task", details: "" };
  updated.board.columns[0].cardIds.push("new");
  request.mockResolvedValueOnce(Response.json(snapshot))
    .mockReturnValueOnce(saving.promise)
    .mockResolvedValueOnce(Response.json({ reply: "Added.", snapshot: updated }))
    .mockImplementationOnce(async (_, options) => Response.json({
      board: JSON.parse(options?.body as string).board, revision: 10,
    }));
  openBoard();
  rename(await screen.findByDisplayValue("Backlog"), "Ideas");
  await ask();
  expect(request).toHaveBeenCalledTimes(2);
  await act(async () => saving.resolve(Response.json(saved)));
  expect(await screen.findByText("New task")).toBeVisible();
  expect(request.mock.calls[2][0]).toBe("/api/chat");
  expect(JSON.parse(request.mock.calls[2][1]?.body as string).revision).toBe(8);
  rename(screen.getByDisplayValue("Ideas"), "New ideas");
  expect(await screen.findByText("Saved")).toBeVisible();
  const write = JSON.parse(request.mock.calls[3][1]?.body as string);
  expect(write.revision).toBe(9);
  expect(write.board.cards.new.title).toBe("New task");
});

it("keeps a manual save and the message for retry after a chat conflict", async () => {
  const chat = Promise.withResolvers<Response>();
  const saved = structuredClone(snapshot);
  saved.board.columns[0].title = "My edit";
  saved.revision++;
  request.mockResolvedValueOnce(Response.json(snapshot))
    .mockReturnValueOnce(chat.promise)
    .mockResolvedValueOnce(Response.json(saved))
    .mockResolvedValueOnce(Response.json(saved));
  openBoard();
  await ask();
  rename(screen.getByDisplayValue("Backlog"), "My edit");
  expect(await screen.findByText("Saved")).toBeVisible();
  await act(async () => chat.resolve(new Response(null, { status: 409 })));
  expect(await screen.findByRole("alert")).toHaveTextContent("board changed");
  expect(screen.getByDisplayValue("My edit")).toBeVisible();
  expect(screen.getByLabelText("Message")).toHaveValue("Add a card");
});

it("returns to sign-in when the chat session expires", async () => {
  request.mockResolvedValueOnce(Response.json(snapshot))
    .mockResolvedValueOnce(new Response(null, { status: 401 }));
  openBoard();
  await ask();
  await waitFor(() => expect(signOut).toHaveBeenCalledOnce());
});

const card = () => within(screen.getByTestId("card-card-1"));

it("keeps an AI edit when saving a form that was already open", async () => {
  const updated = structuredClone(snapshot);
  updated.revision = 8;
  updated.board.cards["card-1"].details = "From the AI";
  request.mockResolvedValueOnce(Response.json(snapshot))
    .mockResolvedValueOnce(Response.json({ reply: "Updated.", snapshot: updated }))
    .mockImplementationOnce(async (_, options) => Response.json({
      board: JSON.parse(options?.body as string).board, revision: 9,
    }));
  openBoard();
  fireEvent.click(await screen.findByRole("button", { name: "Edit Align roadmap themes" }));
  await ask();
  fireEvent.change(card().getByLabelText("Card title"), { target: { value: "My title" } });
  fireEvent.click(card().getByRole("button", { name: "Save" }));
  expect(await card().findByText("My title")).toBeVisible();
  expect(card().getByText("From the AI")).toBeVisible();
  await waitFor(() => expect(request).toHaveBeenCalledTimes(3));
  const write = JSON.parse(request.mock.calls[2][1]?.body as string);
  expect(write.board.cards["card-1"]).toEqual({ id: "card-1", title: "My title", details: "From the AI" });
});

it.each(["chat", "save"])("keeps an open form and shows the latest board after a %s conflict", async (source) => {
  const latest = structuredClone(snapshot);
  latest.revision = 8;
  latest.board.columns[1].title = "Other tab";
  request.mockResolvedValueOnce(Response.json(snapshot))
    .mockResolvedValueOnce(new Response(null, { status: 409 }))
    .mockResolvedValueOnce(Response.json(latest))
    .mockImplementationOnce(async (_, options) => Response.json({
      board: JSON.parse(options?.body as string).board, revision: 9,
    }));
  openBoard();
  fireEvent.click(await screen.findByRole("button", { name: "Edit Align roadmap themes" }));
  fireEvent.change(card().getByLabelText("Details"), { target: { value: "Long draft" } });
  if (source === "chat") await ask();
  else rename(screen.getByDisplayValue("Backlog"), "Rejected");
  expect(await screen.findByDisplayValue("Other tab")).toBeVisible();
  expect(await screen.findByRole("alert")).toHaveTextContent(/board changed|changed the board/);
  expect(screen.getByDisplayValue("Backlog")).toBeVisible();
  expect(card().getByLabelText("Details")).toHaveValue("Long draft");
  fireEvent.click(card().getByRole("button", { name: "Save" }));
  expect(await screen.findByText("Saved")).toBeVisible();
  const write = JSON.parse(request.mock.calls[3][1]?.body as string);
  expect(write.revision).toBe(8);
  expect(write.board.columns[1].title).toBe("Other tab");
  expect(write.board.cards["card-1"].details).toBe("Long draft");
});

it("restores the last confirmed board if the refresh after a conflict fails", async () => {
  request.mockResolvedValueOnce(Response.json(snapshot))
    .mockResolvedValueOnce(new Response(null, { status: 409 }))
    .mockResolvedValueOnce(new Response(null, { status: 500 }));
  openBoard();
  const title = await screen.findByDisplayValue("Backlog");
  rename(title, "Rejected");
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not save");
  expect(title).toHaveValue("Backlog");
});
