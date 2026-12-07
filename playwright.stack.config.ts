import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests against the containers in compose.yaml (the CI stack job),
 * not the preview server. Start the stack first: `docker compose up --wait`.
 */
export default defineConfig({
  testDir: "./e2e/stack",
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: process.env.STACK_URL ?? "http://localhost:8080",
    trace: "retain-on-failure",
  },
  projects: [{ name: "desktop", use: { ...devices["Desktop Chrome"] } }],
});
