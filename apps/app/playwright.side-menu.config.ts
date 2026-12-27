import { defineConfig, devices } from "@playwright/test";
import base from "./playwright.config.ts";

// The one side menu's specs (ADR 2700, e2e/side-menu), at the two widths they are written for.
const { storageState } = base.projects?.find((p) => p.name === "desktop")?.use ?? {};
if (!storageState) throw new Error("playwright.config.ts has no desktop project");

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
});
