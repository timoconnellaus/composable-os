#!/usr/bin/env node
// A class is added inside its stream in the classes click-through (the owner, 2026-12-18): from the
// stream's own Add class, from its panel, and from an empty time on the calendar once its stream is
// pressed. No picker asks for the stream afterwards. Builds the page, then does each at a desktop's
// and a phone's width.
//
//   node apps/screens/scripts/check-add-class.mjs
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";

const ROOT = join(import.meta.dirname, "../../..");
const dir = mkdtempSync(join(tmpdir(), "add-class-"));
const html = join(dir, "classes.html");
const browser = await chromium.launch();
try {
  execFileSync(process.execPath, [join(ROOT, "design/tools/walk.mjs"), html]);
  for (const viewport of [
    { width: 1280, height: 800 },
    { width: 390, height: 844 },
  ]) {
    const at = `at ${viewport.width}`;
    const open = async () => {
      const page = await browser.newPage({ viewport });
      page.setDefaultTimeout(5000);
      await page.goto(pathToFileURL(html).href);
      const panel = page.locator("[role=dialog], [data-slot=dock-panel]").last();
      const stream = page.getByRole("region", { name: "Mobility", exact: true });
      /** The new class's panel: in Mobility, with nothing to pick; named and added. */
      const add = async (name) => {
        await panel.getByText(/^Mobility · /).waitFor();
        assert.equal(await panel.getByLabel("Stream").count(), 0, `a stream picker ${at}`);
        await panel.getByLabel("Name").fill(name);
        await panel.getByRole("button", { name: "Add class", exact: true }).click();
        const plan = page.getByRole("radio", { name: "Plan", exact: true });
        await plan.click();
        await stream
          .getByRole("button", { name: new RegExp(`^${name} Mon|^${name} Thu`) })
          .waitFor();
      };
      return { page, panel, stream, add };
    };

    const plan = await open();
    // Every stream has its own, and there is no other.
    for (const name of ["Strength", "Mobility", "Handstands"])
      await plan.page.getByRole("button", { name: `Add a class to ${name}` }).waitFor();
    assert.equal(
      await plan.page.getByRole("button", { name: "Add class", exact: true }).count(),
      0,
    );
    await plan.page.getByRole("button", { name: "Add a class to Mobility" }).click();
    await plan.add("Deep stretch");
    // From the stream's own panel.
    await plan.stream.getByRole("button", { name: "Mobility", exact: true }).click();
    await plan.panel.getByRole("button", { name: "Add class", exact: true }).click();
    await plan.add("Slow flow");
    // A class that is on can still move to another stream.
    await plan.stream.getByRole("button", { name: /^Slow flow Mon/ }).click();
    await plan.panel.getByLabel("Stream").waitFor();
    await plan.page.close();

    // On the calendar the stream is pressed first, then nothing asks for it.
    const calendar = await open();
    await calendar.page.getByRole("radio", { name: "Calendar", exact: true }).click();
    if (viewport.width < 768)
      await calendar.page.getByRole("radio", { name: "Thu", exact: true }).click();
    await calendar.page.getByRole("button", { name: "Add a class on Thursday at 8:00 am" }).click();
    await calendar.page.getByRole("menuitem", { name: "Mobility" }).click();
    await calendar.add("Morning reset");
    await calendar.page.close();

    // With no streams there is one Add class, and it asks for none.
    const none = await open();
    for (const name of ["Strength", "Mobility", "Handstands"]) {
      await none.page.getByRole("button", { name, exact: true }).click();
      await none.panel.getByRole("button", { name: "Remove stream" }).click();
    }
    await none.page.getByRole("button", { name: "Add class", exact: true }).click();
    assert.equal(await none.panel.getByLabel("Stream").count(), 0);
    await none.page.close();
    console.log(`A class is added inside its stream ${at}.`);
  }
} finally {
  await browser.close();
  rmSync(dir, { recursive: true, force: true });
}
