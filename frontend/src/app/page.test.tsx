import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { initialData } from "@/lib/kanban";
import Home from "./page";

afterEach(() => vi.unstubAllGlobals());

it("does not render the board or form while checking the session", () => {
  vi.stubGlobal("fetch", () => new Promise(() => {}));
  render(<Home />);
  expect(screen.getByRole("status")).toHaveTextContent("Checking session");
  expect(screen.queryByLabelText("Username")).not.toBeInTheDocument();
  expect(screen.queryByLabelText("Column title")).not.toBeInTheDocument();
});

it("keeps the form available when the login request fails", async () => {
  const user = userEvent.setup();
  vi.stubGlobal("fetch", vi.fn()
    .mockResolvedValueOnce(Response.json({ username: null }))
    .mockRejectedValueOnce(new Error("Offline")));
  render(<Home />);
  await user.type(await screen.findByLabelText("Username"), "user");
  await user.type(screen.getByLabelText("Password"), "password");
  await user.click(screen.getByRole("button", { name: "Sign in" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not sign in");
  expect(screen.getByRole("button", { name: "Sign in" })).toBeEnabled();
  expect(screen.queryByLabelText("Column title")).not.toBeInTheDocument();
});

it("reports a failed logout and lets the user retry", async () => {
  const user = userEvent.setup();
  vi.stubGlobal("fetch", vi.fn()
    .mockResolvedValueOnce(Response.json({ username: "user" }))
    .mockResolvedValueOnce(Response.json({ board: initialData, revision: 1 }))
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(new Response(null, { status: 204 })));
  render(<Home />);
  const logout = await screen.findByRole("button", { name: "Log out" });
  await user.click(logout);
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not log out");
  expect(screen.getAllByLabelText("Column title")).toHaveLength(5);
  await user.click(logout);
  expect(await screen.findByLabelText("Username")).toBeVisible();
  expect(screen.queryByLabelText("Column title")).not.toBeInTheDocument();
});

it("explains a lost edit when the session has ended, but not a normal logout", async () => {
  const request = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ username: "user" }))
    .mockResolvedValueOnce(Response.json({ board: initialData, revision: 1 }))
    .mockResolvedValueOnce(new Response(null, { status: 401 }))
    .mockResolvedValueOnce(Response.json({ username: "user" }))
    .mockResolvedValueOnce(Response.json({ board: initialData, revision: 1 }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", request);
  const user = userEvent.setup();
  render(<Home />);
  await user.type(await screen.findByDisplayValue("Backlog"), " ideas{Enter}");
  expect(await screen.findByRole("alert")).toHaveTextContent("Your last change was not saved");
  await user.type(screen.getByLabelText("Username"), "user");
  await user.type(screen.getByLabelText("Password"), "password");
  await user.click(screen.getByRole("button", { name: "Sign in" }));
  await user.click(await screen.findByRole("button", { name: "Log out" }));
  expect(await screen.findByLabelText("Username")).toBeVisible();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
