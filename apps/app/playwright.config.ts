import { defineConfig, devices } from "@playwright/test";
import { e2ePort } from "./dev-database.ts";

// The e2e suite runs against the host on Node as `pnpm dev` runs it (node/dev.mjs, stage 68 step
// 12): the role `all`, the local sandbox, the local Postgres and the local S3, with Vite's dev
// server for the app. dev-server.mjs builds a fresh schema for the run before the server starts
// (apps/app/dev-database.ts). A test that needs what a later stage brings back on the Node host is
// tagged with that stage and skipped until it lands (CONTRIBUTING.md, End-to-end tests).
// - `smoke` signs in through the UI itself, at desktop size.
// - `desktop` (1280 px) runs every app spec signed in, from the storage state global-setup saves.
// - `phone` (390 px) runs only the tests tagged `@phone`: `test("…", { tag: "@phone" }, …)`, on
//   each test (Biome refuses the option on a `test.describe`). Tag a test when its layout really
//   differs at phone width (the nav drawer, sheets, a reflowing table or grid, touch in place of
//   drag or hover, a phone-only assertion), not by default. See CONTRIBUTING.md (End-to-end tests).
//   A walkthrough or screen-check run (below) runs every test at phone width too.
// CI splits the run across runners with `--shard=N/4` (.github/workflows/ci.yml).
const PORT = e2ePort(process.env);
const baseURL = `http://localhost:${PORT}`;
const storageState = "e2e/.auth/user.json";
// A recorded walkthrough (WALKTHROUGH=1, used by QA to show screen work): a video of every test, slowed so a
// person can follow it, at desktop and phone widths alike.
const walkthrough = process.env.WALKTHROUGH === "1";
// The screen checks (SCREEN_CHECKS=1) look at every scene at
// both widths, as the walkthrough records them: the phone project then runs every test too.
const everyWidth = walkthrough || process.env.SCREEN_CHECKS === "1";
// Recorded at the screen's own size, so its words are readable; shrink the file before uploading it.
const video = (width: number, height: number) =>
  walkthrough ? { video: { mode: "on" as const, size: { width, height } } } : {};

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  // One worker: specs share the local database and the org-wide approval policy.
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  // dev-server-reporter.ts records, in CI, what Postgres was doing when a test failed.
  reporter: process.env.CI
    ? [["list"], ["html", { open: "never" }], ["./e2e/dev-server-reporter.ts"]]
    : [["list"], ["./e2e/dev-server-reporter.ts"]],
  globalSetup: "./e2e/global-setup.ts",
  // The first page load on a cold `vite dev` can take a while (dependency optimisation).
  expect: { timeout: 15_000 },
  // A walkthrough holds on each scene's caption and result (e2e/scene.ts), so it gets longer.
  timeout: walkthrough ? 240_000 : 90_000,
  use: {
    baseURL,
    trace: "retain-on-failure",
    ...(walkthrough ? { video: "on" as const, launchOptions: { slowMo: 250 } } : {}),
  },
  projects: [
    { name: "smoke", testMatch: "smoke.spec.ts", use: { ...devices["Desktop Chrome"] } },
    {
      name: "desktop",
      testIgnore: ["smoke.spec.ts", "live/**", "side-menu/phone.spec.ts"],
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 900 },
        storageState,
        ...video(1280, 900),
      },
    },
    {
      name: "phone",
      testIgnore: ["smoke.spec.ts", "live/**", "side-menu/desk.spec.ts"],
      grep: everyWidth ? undefined : /@phone/,
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        storageState,
        ...video(390, 844),
      },
    },
  ],
  webServer: {
    command: "node e2e/dev-server.mjs",
    env: { PORT: String(PORT) },
    url: `${baseURL}/api/health`,
    // A server already on the port is reused only when asked (E2E_REUSE_SERVER=1, for your own
    // `pnpm dev`): otherwise the run refuses to start, rather than write into another checkout's
    // database when several sessions run e2e on one machine. Pick a free port with E2E_PORT.
    reuseExistingServer: !process.env.CI && process.env.E2E_REUSE_SERVER === "1",
    // The dev server builds before it answers; with several factory items running e2e at once it
    // can take longer than two minutes to start (s39-4), so it gets five.
    timeout: 300_000,
  },
});
