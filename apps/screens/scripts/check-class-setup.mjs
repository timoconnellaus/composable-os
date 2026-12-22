#!/usr/bin/env node
// Classes set up in their streams, on the built staff timetable (stage 102): the Calendar and
// Classes views, a class added inside its stream with no stream asked for, one row per time, every
// field marked required or optional, the panel beside the page on a laptop with the title on one
// line, and a sheet on a phone. Drawn from the block's preview, at the width a 1280 laptop leaves
// the page beside the admin's menu, and at a phone's.
//
//   node apps/screens/scripts/check-class-setup.mjs [folder for pictures]
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { createServer } from "vite";

const ROOT = join(import.meta.dirname, "../../..");
const shots = process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });

const server = await createServer({
  configFile: join(ROOT, "apps/screens/vite.config.ts"),
  root: join(ROOT, "apps/screens"),
  server: { port: 0, strictPort: false, hmr: false, watch: null },
  logLevel: "warn",
});
await server.listen();
const address = server.httpServer?.address();
const base = `http://localhost:${typeof address === "object" && address ? address.port : 4323}`;
const browser = await chromium.launch();

try {
  // 1024: the page of a 1280 laptop, beside the admin's menu (256).
  for (const viewport of [
    { width: 1024, height: 800 },
    { width: 390, height: 844 },
  ]) {
    const at = `at ${viewport.width}`;
    const phone = viewport.width < 768;
    const context = await browser.newContext({
      viewport,
      timezoneId: "Europe/London",
      locale: "en-GB",
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(String(error)));
    await page.clock.setFixedTime(new Date("2026-03-02T09:30:00Z"));
    const shot = async (name) => {
      // A panel or a question fades in: the picture is of it once it is there.
      if (shots) await page.waitForTimeout(400);
      if (shots) await page.screenshot({ path: join(shots, `${viewport.width}-${name}.png`) });
    };
    await page.goto(`${base}/?block=bookings-staff-timetable`);
    await page.waitForFunction(() => document.body.dataset.ready === "1");
    // The preview's frame is a fixed width for its picture: here it is as wide as the window, with
    // the app's page height, so the page is the one a person has at this width.
    await page.addStyleTag({
      content: "#frame { width: 100% !important; padding: 0 !important }",
    });

    // The week, with the switch to the classes.
    const view = page.getByRole("radiogroup", { name: "View" });
    await view.getByRole("radio", { name: "Calendar" }).waitFor();
    await shot("1-calendar");
    await view.getByRole("radio", { name: "Classes" }).click();
    await page.getByRole("heading", { name: "Classes", exact: true }).waitFor();

    // Every stream has its own Add class, and there is no other once there is a stream.
    for (const name of ["Strength", "Mobility", "Handstands"]) {
      await page.getByRole("button", { name: `Add class in ${name}` }).waitFor();
    }
    assert.equal(
      await page.getByRole("button", { name: "Add class", exact: true }).count(),
      0,
      `an Add class outside a stream ${at}`,
    );
    const mobility = page.getByRole("region", { name: "Mobility", exact: true });
    await mobility.getByRole("button", { name: /^Hips and Hammies\s*Mon 9:30 am$/ }).waitFor();
    // A class at two times reads as two, each with its days.
    await page
      .getByRole("region", { name: "Handstands", exact: true })
      .getByRole("button", { name: /Balance\s*Mon and Wed 5:30 pm, Sat 8:00 am/ })
      .waitFor();
    await shot("2-classes");
    // Nothing runs off the side of the page.
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      `the classes run off the page ${at}`,
    );

    // A class added inside its stream: the stream is set and not asked for.
    await page.getByRole("button", { name: "Add class in Mobility" }).click();
    const panel = page.locator("[role=dialog], [data-slot=dock-panel]").last();
    await panel.getByRole("heading", { name: "New class" }).waitFor();
    await panel.getByText("Mobility", { exact: true }).waitFor();
    assert.equal(await panel.getByLabel("Stream").count(), 0, `a stream picker ${at}`);
    // Every field says whether it must be filled, in the same grey words.
    const needs = await panel.locator("[data-slot=field-need]").allTextContents();
    assert.deepEqual(
      needs,
      ["required", "required", "optional", "required", "required"],
      `the fields' required and optional words ${at}`,
    );
    const addClass = panel.getByRole("button", { name: "Add class", exact: true });
    assert.ok(await addClass.isDisabled(), `Add class with nothing filled ${at}`);
    await panel.getByLabel("Name").fill("Deep stretch");
    // A name a class that is on already has is refused before it is sent.
    await panel.getByLabel("Name").fill("hips and hammies");
    await panel.getByText("Another class has this name").waitFor();
    await panel.getByLabel("Name").fill("Deep stretch");
    // One row per time, its days as buttons; a second time is a second row with its own days.
    await panel.getByRole("button", { name: "Monday" }).click();
    await panel.getByRole("button", { name: "Wednesday" }).click();
    await panel.getByLabel("Starts", { exact: true }).fill("06:00");
    await panel.getByRole("button", { name: "Add a time" }).click();
    await panel.getByLabel("Starts 2").fill("18:00");
    await panel.getByRole("button", { name: "Wednesday" }).nth(1).click();
    assert.ok(await addClass.isDisabled(), `Add class with no capacity ${at}`);
    await panel.getByLabel("Class capacity").fill("14");
    assert.ok(await addClass.isEnabled(), `Add class once it is filled ${at}`);
    await shot("3-new-class");

    if (!phone) {
      // Beside the page, which narrows: the list is still in sight and in use, the panel's title
      // is on one line, and nothing is cut off at the right edge.
      const box = await panel.boundingBox();
      assert.ok(box && box.x + box.width <= viewport.width + 1, `the panel runs off ${at}`);
      assert.ok(box && box.width <= 400, `the panel is wider than a laptop has room for ${at}`);
      const title = await panel.getByRole("heading").boundingBox();
      assert.ok(title && title.height < 40, `the panel's title is on two lines ${at}`);
      await mobility.getByRole("button", { name: /^Hips and Hammies/ }).waitFor();
      const row = await mobility.getByRole("button", { name: /^Hips and Hammies/ }).boundingBox();
      assert.ok(row && box && row.x + row.width <= box.x + 1, `the panel covers the list ${at}`);
    }

    // Escape adds nothing.
    await panel.getByLabel("Name").press("Escape");
    await panel.waitFor({ state: "detached" });
    assert.equal(await page.getByText("Deep stretch").count(), 0, `Escape added a class ${at}`);

    // Added: the panel closes and the page says so.
    await page.getByRole("button", { name: "Add class in Mobility" }).click();
    await panel.getByLabel("Name").fill("Deep stretch");
    await panel.getByRole("button", { name: "Tuesday" }).click();
    await panel.getByLabel("Starts", { exact: true }).fill("07:00");
    await panel.getByLabel("Class capacity").fill("12");
    await addClass.click();
    await page.getByRole("status").getByText("Deep stretch added").waitFor();

    // A stream opens with its name, colour and icon; a new one asks only for its name.
    await page.getByRole("button", { name: "Open Mobility" }).click();
    await panel.getByLabel("Name").waitFor();
    assert.equal(await panel.getByLabel("Name").inputValue(), "Mobility");
    await panel.getByRole("radio", { name: "Teal" }).waitFor();
    await panel.getByRole("button", { name: "Remove stream" }).waitFor();
    await shot("4-stream");
    await panel.getByRole("button", { name: "Close" }).first().click();
    await page.getByRole("button", { name: "Add stream" }).click();
    const addStream = panel.getByRole("button", { name: "Add stream" });
    assert.ok(await addStream.isDisabled(), `Add stream with no name ${at}`);
    await panel.getByLabel("Name").fill("mobility");
    await panel.getByText("Another stream has this name").waitFor();
    await panel.getByLabel("Name").fill("Gymnastics");
    await panel.getByRole("radio", { name: "Sky blue" }).click();
    assert.ok(await addStream.isEnabled(), `Add stream with a name ${at}`);
    await shot("5-new-stream");
    await addStream.click();
    await page.getByRole("status").getByText("Gymnastics added").waitFor();

    // A class opens: its name, its stream (it can move to another) and when it is on, a row for
    // each time, with the date a change starts: the Monday after today unless told.
    await page.getByRole("button", { name: /^Balance/ }).click();
    await panel.getByLabel("Stream").waitFor();
    assert.equal(await panel.getByLabel("Starts 1").inputValue(), "17:30");
    assert.equal(await panel.getByLabel("Starts 2").inputValue(), "08:00");
    assert.equal(await panel.getByLabel("Class capacity").inputValue(), "10");
    assert.equal(await panel.getByLabel("Change from").inputValue(), "2026-03-09");
    const save = panel.getByRole("button", { name: "Save", exact: true });
    assert.ok(await save.isDisabled(), `Save with nothing changed ${at}`);
    await shot("6-class");
    // A new time for every week: people are booked, so it says what happens to them first.
    await panel.getByLabel("Starts 1").fill("18:00");
    await panel.getByLabel("Change from").fill("2026-03-01");
    await panel.getByText("Choose today or later").waitFor();
    assert.ok(await save.isDisabled(), `Save with a date that has passed ${at}`);
    await panel.getByLabel("Change from").fill("2026-03-16");
    await save.click();
    const ask = page.getByRole("alertdialog");
    await ask.getByRole("heading", { name: "Change Balance?" }).waitFor();
    await ask
      .getByText(
        "9 bookings in 3 classes move. 2 bookings in 1 class are cancelled. Everyone booked is emailed.",
      )
      .waitFor();
    await shot("7-change-asks");
    // Keeping it as it is changes nothing and leaves the panel as it was.
    await ask.getByRole("button", { name: "Keep as it is" }).click();
    await ask.waitFor({ state: "detached" });
    assert.equal(await panel.getByLabel("Starts 1").inputValue(), "18:00");
    await save.click();
    await ask.getByRole("button", { name: "Change class" }).click();
    await page.getByRole("status").getByText("Balance saved").waitFor();

    // Back to the week, where it was.
    await view.getByRole("radio", { name: "Calendar" }).click();
    await page.getByRole("region", { name: "Timetable" }).waitFor();
    assert.deepEqual(errors, [], `page errors ${at}`);
    await context.close();
    console.log(`class set-up: pass ${at}`);
  }
} finally {
  await browser.close();
  await server.close();
}
