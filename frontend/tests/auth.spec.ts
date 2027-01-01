import { expect, test } from "@playwright/test";

test("a visitor signs in, refreshes, logs out and returns to their saved board", async ({ page }) => {
  await page.goto("/");
  const username = page.getByLabel("Username");
  const password = page.getByLabel("Password");
  const signIn = page.getByRole("button", { name: "Sign in" });
  const logout = page.getByRole("button", { name: "Log out" });
  const columns = page.getByLabel("Column title");
  await expect(username).toBeVisible();
  await expect(password).toHaveAttribute("type", "password");
  await expect(columns).toHaveCount(0);

  await username.fill("user");
  await password.fill("wrong");
  await signIn.click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Incorrect username or password.");
  await expect(columns).toHaveCount(0);

  await password.fill("password");
  await password.press("Enter");
  await expect(columns).toHaveCount(5);
  await expect(signIn).toHaveCount(0);
  await page.reload();
  await expect(logout).toBeVisible();
  const title = (await columns.first().inputValue()) === "Draft" ? "Ideas" : "Draft";
  await columns.first().fill(title);
  await logout.click();
  await expect(signIn).toBeVisible();
  await expect(columns).toHaveCount(0);
  await expect(password).toHaveValue("");
  await page.reload();
  await expect(signIn).toBeVisible();
  await expect(columns).toHaveCount(0);

  await username.fill("user");
  await password.fill("password");
  await signIn.click();
  await expect(columns.first()).toHaveValue(title);
  await logout.click();
  await expect(signIn).toBeVisible();
});

test("a failed session check keeps the board hidden and allows a retry", async ({ page }) => {
  await page.route("**/api/session", (route) => route.fulfill({ status: 503 }));
  await page.goto("/");
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Could not check your session.");
  await expect(page.getByLabel("Column title")).toHaveCount(0);
  await page.unroute("**/api/session");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByLabel("Username")).toBeVisible();
});
