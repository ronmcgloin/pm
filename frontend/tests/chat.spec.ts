import { expect, test } from "@playwright/test";
import { initialData } from "../src/lib/kanban";

test.beforeEach(async ({ page }) => {
  await page.request.post("/api/login", { data: { username: "user", password: "password" } });
  const { revision } = await (await page.request.get("/api/board")).json();
  const reset = await page.request.put("/api/board", { data: { board: initialData, revision } });
  expect(reset.ok()).toBe(true);
  await page.goto("/");
  await page.getByRole("button", { name: "AI chat" }).click();
});

test.afterEach(async ({ page }) => {
  await page.request.post("/api/logout");
});

test("a follow-up updates two cards and only the board survives a refresh", async ({ page }) => {
  const input = page.getByLabel("Message", { exact: true });
  const send = page.getByRole("button", { name: "Send" });
  const chat = page.getByRole("complementary", { name: "AI chat" });
  const current = await (await page.request.get("/api/board")).json();
  const question = "What is in Backlog?";
  const reply = "Two roadmap and customer tasks.";
  const followUp = "Move both to Done.";
  const calls: unknown[] = [];
  const waiting = Promise.withResolvers<void>();
  await page.route("**/api/chat", async (route) => {
    calls.push(route.request().postDataJSON());
    if (calls.length === 1) {
      await waiting.promise;
      await route.fulfill({ json: { reply, snapshot: null } });
      return;
    }
    // Persist the stubbed model's moves through the real board API.
    const board = structuredClone(initialData);
    board.columns[4].cardIds.push(...board.columns[0].cardIds.splice(0));
    const saved = await page.request.put("/api/board", { data: { board, revision: current.revision } });
    await route.fulfill({ json: { reply: "Moved both.", snapshot: await saved.json() } });
  });

  await expect(input).toBeFocused();
  await expect(send).toBeDisabled();
  await input.fill(question);
  await input.press("Enter");
  await expect(chat.getByText("Thinking...")).toBeVisible();
  await expect(send).toBeDisabled();
  await input.press("Enter");
  waiting.resolve();
  await expect(chat.getByText(reply)).toBeVisible();
  expect(await (await page.request.get("/api/board")).json()).toEqual(current);
  await input.press("Escape");
  const open = page.getByRole("button", { name: "AI chat" });
  await expect(open).toBeFocused();
  await open.click();
  await expect(chat.getByText(reply)).toBeVisible();
  await input.fill(followUp);
  await send.click();
  await expect(chat.getByText("Moved both.")).toBeVisible();
  expect(calls).toEqual([
    { message: question, revision: current.revision, history: [] },
    { message: followUp, revision: current.revision, history: [
      { role: "user", content: question }, { role: "assistant", content: reply },
    ] },
  ]);
  const done = page.getByTestId("column-col-done");
  await expect(done.getByRole("article")).toHaveCount(4);
  await page.reload();
  await expect(done.getByRole("article")).toHaveCount(4);
  await open.click();
  await expect(chat.getByText(reply)).toHaveCount(0);
  await expect(chat.getByText("How can I help?")).toBeVisible();
});

test("chat recovers on a phone and logout clears its history", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  const input = page.getByLabel("Message", { exact: true });
  const close = page.getByRole("button", { name: "Close chat" });
  const send = page.getByRole("button", { name: "Send" });
  await expect(close).toBeInViewport();
  await expect(send).toBeInViewport();
  await expect(page.getByRole("main")).toBeHidden();
  let attempts = 0;
  await page.route("**/api/chat", async (route) => {
    attempts++;
    if (attempts === 1) await route.fulfill({ status: 503 });
    else await route.fulfill({ json: { reply: "All clear.", snapshot: null } });
  });
  await input.fill("Any blockers?");
  await send.click();
  await expect(page.getByRole("complementary").getByRole("alert")).toContainText("try again");
  await expect(input).toHaveValue("Any blockers?");
  await close.click();
  const title = page.getByLabel("Column title").first();
  await title.fill("Ideas");
  await title.press("Enter");
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "AI chat" }).click();
  await send.click();
  await expect(page.getByText("All clear.")).toBeVisible();
  await close.click();
  await page.getByRole("button", { name: "Log out" }).click();
  await page.getByLabel("Username").fill("user");
  await page.getByLabel("Password").fill("password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(title).toHaveValue("Ideas");
  await page.getByRole("button", { name: "AI chat" }).click();
  await expect(page.getByText("All clear.")).toHaveCount(0);
  await expect(input).toHaveValue("");
});
