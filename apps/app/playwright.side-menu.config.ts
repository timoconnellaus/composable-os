import { defineConfig, devices } from "@playwright/test";
import base from "./playwright.config.ts";

// The one side menu's specs (ADR 2700, e2e/side-menu), on a host with it switched on. Whether it is
// on is the host's setting, read when the server starts, so these have a server of their own; the
// app's own suite (playwright.config.ts) runs with it off, as every business is until it is moved.
const { storageState } = base.projects?.find((p) => p.name === "desktop")?.use ?? {};
const server = Array.isArray(base.webServer) ? base.webServer[0] : base.webServer;
if (!storageState || !server)
  throw new Error("playwright.config.ts has no desktop project or server");

export default defineConfig({
  ...base,
  projects: [
    {
      name: "desk",
      testMatch: "side-menu/desk.spec.ts",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 }, storageState },
    },
    {
      name: "phone",
      testMatch: "side-menu/phone.spec.ts",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        storageState,
      },
    },
  ],
  webServer: { ...server, env: { ...server.env, COS_SIDE_MENU: "on" } },
});
