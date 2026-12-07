import { defineConfig, devices } from "@playwright/test";

// Override when another checkout already serves 4173: reuseExistingServer
// would otherwise test that checkout's build.
const PORT = Number(process.env.PLAYWRIGHT_PORT ?? 4173);
const BASE_URL = `http://localhost:${PORT}`;

// Visual regression (#80) runs only in the pinned Playwright Docker image:
// locally through `npm run test:visual:docker`, and in the CI "visual" job.
// Rendering differs between operating systems, so other runs leave it out.
const VISUAL = Boolean(process.env.VISUAL_REGRESSION);

export default defineConfig({
  testDir: "./e2e",
  // e2e/stack runs against the containers (playwright.stack.config.ts); a
  // project's own testIgnore replaces this one, so each repeats it.
  testIgnore: "stack/**",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",

  use: {
    baseURL: BASE_URL,
    trace: "on-first-retry",
  },

  expect: {
    toHaveScreenshot: {
      animations: "disabled",
      caret: "hide",
      // Absorbs antialiasing noise only; a colour or layout change moves far more.
      maxDiffPixelRatio: 0.001,
    },
  },

  // The app follows the OS colour scheme when no theme is saved, so the main
  // projects (light) exercise High Noon and the "-midnight" projects re-run the
  // accessibility suite in Midnight Watch. The quality and visual suites set
  // the theme and viewport per test.
  projects: [
    {
      name: "desktop",
      testIgnore: ["stack/**", "visual.spec.ts"],
      use: { ...devices["Desktop Chrome"], colorScheme: "light" },
    },
    {
      name: "mobile",
      testIgnore: ["stack/**", "visual.spec.ts", "quality.spec.ts"],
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
    ...(VISUAL
      ? [
          {
            name: "visual",
            testMatch: "visual.spec.ts",
            // One file per screenshot and no OS suffix: baselines come only
            // from the pinned image (README, "Visual regression").
            snapshotPathTemplate: "{testDir}/__screenshots__/{arg}{ext}",
            use: {
              ...devices["Desktop Chrome"],
              locale: "en-US",
              timezoneId: "UTC",
              colorScheme: "light" as const,
            },
          },
        ]
      : []),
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
