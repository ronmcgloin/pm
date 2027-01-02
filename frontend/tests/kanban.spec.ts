import { expect, test, type Locator, type Page } from "@playwright/test";
import { initialData } from "../src/lib/kanban";

test.use({ viewport: { width: 1440, height: 1000 } });

test.beforeEach(async ({ page }) => {
  const login = await page.request.post("/api/login", {
    data: { username: "user", password: "password" },
  });
  expect(login.ok()).toBe(true);
  const { revision } = await (await page.request.get("/api/board")).json();
  const reset = await page.request.put("/api/board", { data: { board: initialData, revision } });
  expect(reset.ok()).toBe(true);
});

test.afterEach(async ({ page }) => {
  await page.request.post("/api/logout");
});

async function dragCard(page: Page, card: Locator, target: Locator) {
  await card.waitFor();
  await card.getByRole("heading").hover();
  const box = await target.boundingBox();
  if (!box) throw new Error("Missing drop target");
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 16 });
  await page.mouse.up();
}

async function reloadSavedBoard(page: Page) {
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Column title")).toHaveCount(5);
}

test("loads the kanban board", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Kanban Studio" })).toBeVisible();
  await expect(page.getByText("Autosave on")).toBeVisible();
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);
});

test("serves the production assets alongside the API", async ({ page, request }) => {
  const assets: string[] = [];
  page.on("response", (response) => {
    if (response.ok()) assets.push(response.headers()["content-type"] ?? "");
  });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Log out" })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  expect(assets.some((type) => type.includes("text/css"))).toBe(true);
  expect(assets.some((type) => type.includes("javascript"))).toBe(true);
  expect(assets.some((type) => type.includes("font/woff2"))).toBe(true);
  const health = await request.get("/api/health");
  expect(health.ok()).toBe(true);
  expect(await health.json()).toEqual({ message: "Hello, world!" });
  const missing = await request.get("/api/missing");
  expect(missing.status()).toBe(404);
  expect(await missing.json()).toEqual({ detail: "Not Found" });
});

test("fills wide screens and scrolls only the board on narrow ones", async ({ page }) => {
  await page.goto("/");
  const first = page.getByTestId("column-col-backlog");
  const last = page.getByTestId("column-col-done");
  const pageWidth = () => page.evaluate(() => document.documentElement.scrollWidth);
  await page.setViewportSize({ width: 1920, height: 1000 });
  await expect(last).toBeInViewport({ ratio: 1 });
  const left = await first.boundingBox();
  const right = await last.boundingBox();
  if (!left || !right) throw new Error("Missing column");
  expect(left.x).toBeLessThan(40);
  expect(right.x + right.width).toBeGreaterThan(1880);
  await page.setViewportSize({ width: 800, height: 1000 });
  await expect(last).not.toBeInViewport();
  expect(await pageWidth()).toBe(800);
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport({ ratio: 0.9 });
  expect(await pageWidth()).toBe(800);
});

test("saves a column rename on Enter or blur, rejecting blank titles", async ({ page }) => {
  await page.goto("/");
  const title = page.getByTestId("column-col-backlog").getByLabel("Column title");
  await title.fill("Ideas");
  await title.press("Enter");
  await reloadSavedBoard(page);
  await expect(title).toHaveValue("Ideas");
  await title.fill("   ");
  await title.blur();
  await expect(title).toHaveValue("Ideas");
  await title.fill("  New ideas  ");
  await title.blur();
  await reloadSavedBoard(page);
  await expect(title).toHaveValue("New ideas");
});

test("adds, edits, cancels and removes a card", async ({ page }) => {
  await page.goto("/");
  const firstColumn = page.locator('[data-testid^="column-"]').first();
  await firstColumn.getByRole("button", { name: /add a card/i }).click();
  await firstColumn.getByPlaceholder("Card title").fill("Playwright card");
  await firstColumn.getByPlaceholder("Details").fill("Added via e2e.");
  await firstColumn.getByRole("button", { name: /add card/i }).click();
  await expect(firstColumn.getByText("Playwright card")).toBeVisible();
  await reloadSavedBoard(page);
  await expect(firstColumn.getByText("Added via e2e.")).toBeVisible();
  await firstColumn.getByRole("button", { name: "Edit Playwright card" }).click();
  await firstColumn.getByLabel("Card title").fill("   ");
  const save = firstColumn.getByRole("button", { name: "Save" });
  await expect(save).toBeDisabled();
  await firstColumn.getByLabel("Card title").fill("Updated title");
  await firstColumn.getByLabel("Details").fill("Updated details");
  await save.click();
  await reloadSavedBoard(page);
  await expect(firstColumn.getByText("Updated details")).toBeVisible();
  await firstColumn.getByRole("button", { name: "Edit Updated title" }).click();
  await firstColumn.getByLabel("Details").fill("Discard me");
  await firstColumn.getByRole("button", { name: "Cancel" }).click();
  await expect(firstColumn.getByText("Updated details")).toBeVisible();
  await firstColumn.getByRole("button", { name: "Delete Updated title" }).click();
  await reloadSavedBoard(page);
  await expect(firstColumn.getByText("Updated title")).toHaveCount(0);
});

test("reorders cards within a column", async ({ page }) => {
  await page.goto("/");
  const column = page.getByTestId("column-col-backlog");
  await dragCard(page, column.getByTestId("card-card-2"), column.getByTestId("card-card-1"));
  await reloadSavedBoard(page);
  await expect(column.getByRole("heading")).toHaveText([
    "Gather customer signals", "Align roadmap themes",
  ]);
});

test("moves a card between columns", async ({ page }) => {
  await page.goto("/");
  const card = page.getByTestId("card-card-1");
  const targetColumn = page.getByTestId("column-col-review");
  await dragCard(page, card, targetColumn.getByTestId("card-card-6"));
  await reloadSavedBoard(page);
  await expect(targetColumn.getByTestId("card-card-1")).toBeVisible();
});

test("drops an edited third card into a tall empty column instead of its neighbor", async ({ page }) => {
  await page.goto("/");
  const source = page.getByTestId("column-col-backlog");
  await source.getByRole("button", { name: "Add a card" }).click();
  await source.getByLabel("Card title").fill("New work");
  await source.getByLabel("Details").fill("Bring notes");
  await source.getByRole("button", { name: "Add card" }).click();
  await reloadSavedBoard(page);
  const target = page.getByTestId("column-col-review");
  await target.getByRole("button", { name: /^Delete / }).click();
  await reloadSavedBoard(page);
  const card = source.locator("article").last();
  const id = await card.getAttribute("data-testid");
  if (!id) throw new Error("Missing card ID");
  await card.getByRole("button", { name: /^Edit / }).click();
  await card.getByLabel("Card title").fill("Ready for review");
  await card.getByRole("button", { name: "Save" }).click();
  await reloadSavedBoard(page);
  await dragCard(page, card, target.getByText("Drop a card here"));
  await reloadSavedBoard(page);
  await expect(target.getByTestId(id)).toContainText("Ready for review");
  await expect(source.getByTestId(id)).toHaveCount(0);
});

test("shows another tab's saved changes when returning to the board", async ({ page }) => {
  await page.goto("/");
  const title = page.getByLabel("Column title").first();
  await expect(title).toHaveValue("Backlog");
  const other = await page.context().newPage();
  await other.goto("/");
  const otherTitle = other.getByLabel("Column title").first();
  await otherTitle.fill("Shared ideas");
  await otherTitle.press("Enter");
  await expect(other.getByText("Saved", { exact: true })).toBeVisible();
  await other.close();
  // Headless Chromium can keep both pages visible throughout the test.
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(title).toHaveValue("Shared ideas");
});

test("reloads the newer board when another tab saved first", async ({ page }) => {
  await page.goto("/");
  const title = page.getByLabel("Column title").first();
  await expect(title).toHaveValue("Backlog");
  const snapshot = await (await page.request.get("/api/board")).json();
  snapshot.board.columns[0].title = "Other tab";
  expect((await page.request.put("/api/board", { data: snapshot })).ok()).toBe(true);
  await title.fill("Stale");
  await title.press("Enter");
  await expect(page.getByText(/Another session changed/)).toBeVisible();
  await expect(title).toHaveValue("Other tab");
  await title.fill("Retry");
  await title.press("Enter");
  await reloadSavedBoard(page);
  await expect(title).toHaveValue("Retry");
});

test.describe("touch", () => {
  test.use({ viewport: { width: 412, height: 839 }, hasTouch: true, isMobile: true });

  test("swiping over a card scrolls, while press and hold drags it", async ({ page }) => {
    await page.goto("/");
    const column = page.getByTestId("column-col-backlog");
    const heading = column.getByTestId("card-card-1").getByText("Align roadmap themes");
    await heading.scrollIntoViewIfNeeded();
    const client = await page.context().newCDPSession(page);
    const revision = async () => (await (await page.request.get("/api/board")).json()).revision;
    const before = await revision();

    async function touch(distance: number, hold: number) {
      const box = await heading.boundingBox();
      if (!box) throw new Error("Missing card");
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
      await page.waitForTimeout(hold);
      for (let step = 1; step <= 15; step++) {
        await client.send("Input.dispatchTouchEvent", {
          type: "touchMove", touchPoints: [{ x, y: y + (distance * step) / 15 }],
        });
        await page.waitForTimeout(16);
      }
      await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    }

    const start = await page.evaluate(() => window.scrollY);
    await touch(-200, 0);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(start + 50);
    expect(await revision()).toBe(before);

    await heading.scrollIntoViewIfNeeded();
    const target = await column.getByTestId("card-card-2").boundingBox();
    const source = await heading.boundingBox();
    if (!target || !source) throw new Error("Missing card");
    await touch(target.y + target.height / 2 - source.y, 400);
    await reloadSavedBoard(page);
    await expect(column.getByRole("article").first()).toContainText("Gather customer signals");
    expect(await revision()).toBe(before + 1);
  });
});
