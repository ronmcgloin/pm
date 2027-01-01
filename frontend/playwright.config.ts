import { defineConfig, devices } from "@playwright/test";

// This suite writes to the single demo user's board. Keep it off the main app.
const baseURL = "http://127.0.0.1:8001";

export default defineConfig({
  testDir: "./tests",
  workers: 1,
  timeout: 60_000,
  expect: {
    timeout: 10_000,
  },
  use: {
    baseURL,
    trace: "retain-on-failure",
  },
  webServer: process.env.PLAYWRIGHT_DOCKER ? undefined : {
    cwd: "../backend",
    command: "uv run --locked uvicorn main:app --port 8001",
    env: { KANBAN_DB_PATH: "kanban.sqlite3.e2e" },
    url: baseURL + "/api/health",
    timeout: 120_000,
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
