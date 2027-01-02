import { defineConfig, devices } from "@playwright/test";

// The whole gym, end to end (stage 191): the Gym product itself, filled with its demo (Kestrel Lane
// Gym), and eight days in its life, each through the real screens: the staff's on the web, the
// members' web blocks and the phone app. The app is the template's own, drawn in a browser
// (apps/screens/phone). The other specs run on the fixture product (playwright.config.ts).
//
//   pnpm --filter @composable-os/app test:e2e:gym
//
// The first run builds the business and its demo, which takes some minutes. To keep a server up
// between runs: `node e2e-gym/server.mjs` in one terminal, then GYM_REUSE=1 with the command above.
export const GYM_PORT = Number(process.env.GYM_PORT ?? 5190);
export const PHONE_PORT = Number(process.env.GYM_PHONE_PORT ?? 4324);
const baseURL = `http://localhost:${GYM_PORT}`;
const reuseExistingServer = !process.env.CI && process.env.GYM_REUSE === "1";

export default defineConfig({
  testDir: "./e2e-gym",
  fullyParallel: false,
  // One worker: the days share one gym.
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  // None, not even in CI: a day changes the gym, so a second try would start from another one.
  retries: 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : [["list"]],
  globalSetup: "./e2e-gym/global-setup.ts",
  globalTimeout: 60 * 60_000,
  expect: { timeout: 15_000 },
  timeout: 300_000,
  use: {
    actionTimeout: 20_000,
    ...devices["Desktop Chrome"],
    viewport: { width: 1280, height: 900 },
    baseURL,
    storageState: "e2e-gym/.auth/owner.json",
    trace: "retain-on-failure",
    timezoneId: "Australia/Sydney",
    locale: "en-AU",
  },
  webServer: [
    {
      command: "node e2e-gym/server.mjs",
      env: { PORT: String(GYM_PORT) },
      url: `${baseURL}/api/health`,
      reuseExistingServer,
      timeout: 180_000,
    },
    {
      command: "pnpm --filter @composable-os/screens phone",
      env: { COS_HOST: baseURL, PHONE_PORT: String(PHONE_PORT) },
      url: `http://localhost:${PHONE_PORT}/`,
      reuseExistingServer,
      timeout: 180_000,
    },
  ],
});
