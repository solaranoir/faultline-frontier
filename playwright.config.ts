import { defineConfig, devices } from "@playwright/test";

const PORT = 4173;
const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",

  use: {
    baseURL: BASE_URL,
    trace: "on-first-retry",
  },

  // The app follows the OS colour scheme when no theme is saved, so the main
  // projects (light) exercise High Noon and the "-midnight" projects re-run the
  // accessibility suite in Midnight Watch.
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], colorScheme: "light" },
    },
    {
      name: "mobile",
      use: { ...devices["Pixel 7"], colorScheme: "light" },
    },
    {
      name: "desktop-midnight",
      testMatch: "accessibility.spec.ts",
      use: { ...devices["Desktop Chrome"], colorScheme: "dark" },
    },
    {
      name: "mobile-midnight",
      testMatch: "accessibility.spec.ts",
      use: { ...devices["Pixel 7"], colorScheme: "dark" },
    },
  ],

  // Smoke tests run against the production bundle, not the dev server.
  webServer: {
    // The simulated grader lets the Proving Grounds be exercised end to end.
    command: `npm run build && npm run preview -- --port ${PORT} --strictPort`,
    env: { VITE_RUNNER: "fake" },
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
