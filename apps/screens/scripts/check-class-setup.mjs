#!/usr/bin/env node
// Classes set up in their streams, on the built staff timetable (stage 102): the Calendar and
// Classes views, a class added inside its stream with no stream asked for, one row per time, only
// an optional field marked and each missed field saying what it needs, the panel beside the page on a laptop with the title on one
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
    if (!phone) {
      // The week on an hour scale: a class is as tall as it is long, under its day's name.
      const week = page.getByRole("region", { name: "Timetable" });
      await week.locator("span", { hasText: /^Wed 4$/ }).waitFor();
      const tuesday = week.locator('[data-day="2026-03-03"]');
      const strength = tuesday.getByRole("button", { name: "Open Strength Foundations" });
      const from = await strength.boundingBox();
      const yoga = await tuesday.getByRole("button", { name: "Open Lunchtime Yoga" }).boundingBox();
      // An hour is 64 high: 9:30 to 12:15 is two and three quarter hours down.
      assert.ok(from && yoga && Math.abs(yoga.y - from.y - 176) <= 2, `the hours' scale ${at}`);
      const wednesday = await week.locator('[data-day="2026-03-04"]').boundingBox();
      assert.ok(from && wednesday, `the days ${at}`);
      const drag = async (toX, toY, drop = true) => {
        await page.mouse.move(from.x + from.width / 2, from.y + 12);
        await page.mouse.down();
        await page.mouse.move(toX, toY - 20, { steps: 4 });
        await page.mouse.move(toX, toY, { steps: 4 });
        if (drop) await page.mouse.up();
      };
      const onWednesday = wednesday.x + wednesday.width / 2;
      // Escape while it is dragged leaves it where it was, and asks nothing.
      await drag(onWednesday, from.y + 12 + 96, false);
      await week.locator("[data-dragged]").waitFor();
      await page.keyboard.press("Escape");
      await page.mouse.up();
      assert.equal(await page.getByRole("alertdialog").count(), 0, `Escape asked ${at}`);
      // Dropped on Wednesday an hour and a half later: one question, naming where it ends up.
      await drag(onWednesday, from.y + 12 + 96);
      const moved = page.getByRole("alertdialog");
      await moved.getByRole("heading", { name: "Move Strength Foundations?" }).waitFor();
      await moved.getByText("Wed 4 Mar, 11:00 am, 60 min").waitFor();
      await moved.getByRole("button", { name: "Only this week" }).waitFor();
      await shot("1b-moved-asks");
      await moved.getByRole("button", { name: "Every Wednesday from 4 Mar" }).click();
      // People are booked: it says how many move before anything does.
      await moved.getByText("6 bookings in 1 class move. Everyone booked is emailed.").waitFor();
      await moved.getByRole("button", { name: "Move class" }).click();
      await page.getByRole("status").getByText("Strength Foundations moved").waitFor();
      // Every week's move is put back too.
      await page.locator('[data-slot="undo"]').getByRole("button", { name: "Undo" }).click();
      await page.getByRole("status").getByText("Strength Foundations put back").waitFor();
      // Its bottom edge makes it longer, and asks the same.
      const edge = tuesday.locator("[data-stretch]").nth(1);
      const grip = await edge.boundingBox();
      assert.ok(grip, `the edge a class is stretched by ${at}`);
      await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
      await page.mouse.down();
      await page.mouse.move(grip.x + grip.width / 2, grip.y + 20, { steps: 3 });
      await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2 + 32, { steps: 3 });
      await page.mouse.up();
      await moved.getByText("Tue 3 Mar, 9:30 am, 90 min").waitFor();
      await moved.getByRole("button", { name: "Keep as it is" }).click();
      await moved.waitFor({ state: "detached" });
      // A class that has started is not picked up.
      const past = week
        .locator('[data-day="2026-03-02"]')
        .getByRole("button", { name: "Open Morning HIIT" });
      const was = await past.boundingBox();
      assert.ok(was, `Monday's first class ${at}`);
      await page.mouse.move(was.x + 20, was.y + 10);
      await page.mouse.down();
      await page.mouse.move(was.x + 20, was.y + 90, { steps: 4 });
      assert.equal(await week.locator("[data-dragged]").count(), 0, `a past class dragged ${at}`);
      await page.mouse.up();
      await page.keyboard.press("Escape");
      // One class moved alone can be put back.
      await drag(onWednesday, from.y + 12 + 96);
      await moved.getByRole("button", { name: "Only this week" }).click();
      await moved.getByRole("button", { name: "Move class" }).click();
      const undo = page.locator('[data-slot="undo"]');
      await undo.getByText("Strength Foundations moved").waitFor();
      await shot("1c-undo");
      await undo.getByRole("button", { name: "Undo" }).click();
      await page.getByRole("status").getByText("Strength Foundations put back").waitFor();
      // One location's classes alone.
      const everywhere = await week.locator("[data-class]").count();
      await page.getByRole("combobox", { name: "Location" }).click();
      await page.getByRole("option", { name: "Studio 2" }).click();
      await past.waitFor({ state: "detached" });
      await shot("1c-location");
      await week.locator("[data-class]").first().waitFor();
      const there = await week.locator("[data-class]").count();
      assert.ok(there > 0 && there < everywhere, `one location: ${there} of ${everywhere} ${at}`);
      await page.getByRole("combobox", { name: "Location" }).click();
      await page.getByRole("option", { name: "All locations" }).click();
      // A closed day says so with its reason, and is opened again from it.
      const sunday = week.locator('[data-closed="2026-03-08"]');
      await sunday.getByText("Stocktake").waitFor();
      await sunday.getByText("Closed").click();
      const closure = page.getByRole("dialog");
      await closure.getByText("Closed Sun 8 Mar").waitFor();
      await closure.getByRole("button", { name: "Open again" }).click();
      await sunday.waitFor({ state: "detached" });
      // The gym closed for two days: only the optional field is marked, and it asks first.
      await page.getByRole("button", { name: "Close the gym" }).click();
      await closure.getByRole("heading", { name: "Close the gym" }).waitFor();
      assert.deepEqual(
        (await closure.locator("label").allInnerTexts()).map((l) => l.replace(/\s+/g, " ").trim()),
        ["From", "Until", "Reason (optional)"],
        `the close form's fields ${at}`,
      );
      await closure.getByLabel("From").fill("2026-03-05");
      await closure.getByLabel("Until").fill("2026-03-06");
      await closure.getByLabel("Reason").fill("Floor resurfaced");
      await shot("1d-close");
      await closure.getByRole("button", { name: "Close the gym" }).click();
      await closure.getByRole("heading", { name: "Close Thu 5 Mar to Fri 6 Mar?" }).waitFor();
      await closure
        .getByText("11 bookings in 2 classes are cancelled. Everyone booked is emailed.")
        .waitFor();
      await closure.getByRole("button", { name: "Close the gym" }).click();
      await week.locator('[data-closed="2026-03-05"]').getByText("Floor resurfaced").waitFor();
      await week.locator('[data-closed="2026-03-06"]').waitFor();
      await shot("1e-closed");
    } else {
      // On a phone the week is a strip of its days over one day's hours.
      const week = page.getByRole("region", { name: "Timetable" });
      const strip = week.locator('[data-slot="week-strip"]');
      assert.equal(await strip.getByRole("radio").count(), 7, `the strip's days ${at}`);
      await strip.getByRole("button", { name: "Next week" }).click();
      await strip.getByRole("radio", { name: "Monday 9 Mar" }).waitFor();
      await strip.getByRole("button", { name: "Previous week" }).click();
      assert.equal(
        await strip
          .getByRole("radio", { name: "Sunday 8 Mar" })
          .locator("[data-dot]")
          .getAttribute("data-dot"),
        "closed",
        `a closed day's dot ${at}`,
      );
      await week.locator('[data-day="2026-03-02"]').waitFor();
      await strip.getByRole("radio", { name: "Tuesday 3 Mar" }).click();
      await week.locator('[data-day="2026-03-03"]').waitFor();
      assert.equal(await week.locator("[data-day]").count(), 1, `one day at a time ${at}`);
      const box = await week.locator('[data-day="2026-03-03"]').boundingBox();
      assert.ok(box && box.x + box.width <= viewport.width + 1, `the day fits the phone ${at}`);
      await shot("1b-day");
    }
    {
      // An empty time pressed: the stream is asked for, then the new class opens with that time.
      const week = page.getByRole("region", { name: "Timetable" });
      /** The first empty half hour of a day from two in the afternoon, by its date and start. */
      const free = (date) =>
        page.evaluate((on) => {
          for (const cell of document.querySelectorAll(`[data-add^="${on} "]`)) {
            const box = cell.getBoundingClientRect();
            const time = cell.getAttribute("data-add").slice(11);
            if (time < "14:00") continue;
            cell.scrollIntoView({ block: "center" });
            const at = cell.getBoundingClientRect();
            const top = document.elementFromPoint(at.x + at.width / 2, at.y + at.height / 2);
            if (box.height > 0 && top === cell) return time;
          }
          return null;
        }, date);
      const first = phone ? "2026-03-03" : "2026-03-04";
      const starts = await free(first);
      assert.ok(starts, `an empty time on ${first} ${at}`);
      await week.locator(`[data-add="${first} ${starts}"]`).click();
      const menu = page.getByRole("menu");
      await menu.getByText(/^Add a class, (Tuesday|Wednesday), /).waitFor();
      await shot("1f-slot-streams");
      await menu.getByRole("menuitem", { name: "Strength" }).click();
      const fresh = page.locator("[role=dialog], [data-slot=dock-panel]").last();
      await fresh.getByRole("button", { name: "Add class" }).waitFor();
      assert.equal(await fresh.getByLabel("Starts").inputValue(), starts, `the pressed time ${at}`);
      assert.equal(
        await fresh
          .getByRole("button", { name: phone ? "Tuesday" : "Wednesday" })
          .getAttribute("data-state"),
        "on",
        `the pressed day ${at}`,
      );
      await shot("1g-slot-class");
      if (!phone) {
        // Another day pressed at the same time joins its row; another time is a row of its own.
        await week.locator(`[data-add="2026-03-07 ${starts}"]`).click();
        await fresh
          .getByRole("button", { name: "Saturday" })
          .and(fresh.locator("[data-state=on]"))
          .waitFor();
        assert.equal(await fresh.getByLabel(/^Starts/).count(), 1, `one row for one time ${at}`);
        const later = await page.evaluate(
          (was) =>
            [...document.querySelectorAll('[data-add^="2026-03-07 "]')]
              .map((c) => c.getAttribute("data-add").slice(11))
              .find((t) => t > was),
          starts,
        );
        await week.locator(`[data-add="2026-03-07 ${later}"]`).click();
        await fresh.getByLabel("Starts 2").waitFor();
        assert.equal(await fresh.getByLabel("Starts 2").inputValue(), later, `a second time ${at}`);
      }
      await fresh.getByRole("button", { name: "Close" }).first().click();
      await fresh.getByRole("button", { name: "Add class" }).waitFor({ state: "detached" });
    }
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
    await mobility.getByRole("button", { name: /^Morning Mobility\s*Mon 9:30 am$/ }).waitFor();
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
    // Only an optional field is marked (ADR 1317): Location, of the five.
    assert.deepEqual(
      (await panel.locator("[data-slot=field-label]").allInnerTexts()).map((l) =>
        l.replace(/\s+/g, " ").trim(),
      ),
      ["Name", "Days and times", "Location (optional)", "Class capacity", "First date"],
      `the fields and their marks ${at}`,
    );
    // The button is never held back: pressed with nothing filled, each missed field says what
    // it needs, the caret goes to the first, and nothing is added.
    const addClass = panel.getByRole("button", { name: "Add class", exact: true });
    assert.ok(await addClass.isEnabled(), `Add class held back with nothing filled ${at}`);
    await addClass.click();
    await panel.getByText("Add a name").waitFor();
    await panel.getByText("Choose the days", { exact: true }).waitFor();
    await panel.getByText("Enter the class capacity").waitFor();
    assert.ok(
      await panel.getByLabel("Name").evaluate((el) => el === document.activeElement),
      `the caret is not in the first missed field ${at}`,
    );
    await panel.getByLabel("Name").fill("Deep stretch");
    await panel.getByText("Add a name").waitFor({ state: "detached" });
    // A name a class that is on already has is refused before it is sent.
    await panel.getByLabel("Name").fill("morning mobility");
    await panel.getByText("Another class has this name").waitFor();
    await panel.getByLabel("Name").fill("Deep stretch");
    // One row per time, its days as buttons; a second time is a second row with its own days.
    await panel.getByRole("button", { name: "Monday" }).click();
    await panel.getByRole("button", { name: "Wednesday" }).click();
    await panel.getByLabel("Starts", { exact: true }).fill("06:00");
    await panel.getByRole("button", { name: "Add a time" }).click();
    await panel.getByLabel("Starts 2").fill("18:00");
    await panel.getByRole("button", { name: "Wednesday" }).nth(1).click();
    // Its times are filled, so their words have gone; the capacity's are still there.
    await panel.getByText("Choose the days", { exact: true }).waitFor({ state: "detached" });
    await panel.getByText("Enter the class capacity").waitFor();
    // A number that is not whole says so, and is not sent.
    await panel.getByLabel("Class capacity").fill("2.5");
    await panel.getByText("Enter a whole number").waitFor();
    await addClass.click();
    await panel.getByLabel("Name").waitFor();
    await panel.getByLabel("Class capacity").fill("14");
    await panel.getByText("Enter a whole number").waitFor({ state: "detached" });
    await panel.getByText("Enter the class capacity").waitFor({ state: "detached" });
    await shot("3-new-class");

    if (!phone) {
      // Beside the page, which narrows: the list is still in sight and in use, the panel's title
      // is on one line, and nothing is cut off at the right edge.
      const box = await panel.boundingBox();
      assert.ok(box && box.x + box.width <= viewport.width + 1, `the panel runs off ${at}`);
      assert.ok(box && box.width <= 400, `the panel is wider than a laptop has room for ${at}`);
      const title = await panel.getByRole("heading").boundingBox();
      assert.ok(title && title.height < 40, `the panel's title is on two lines ${at}`);
      await mobility.getByRole("button", { name: /^Morning Mobility/ }).waitFor();
      const row = await mobility.getByRole("button", { name: /^Morning Mobility/ }).boundingBox();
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
    await addStream.click();
    await panel.getByText("Add a name").waitFor();
    await panel.getByLabel("Name").fill("mobility");
    await panel.getByText("Another stream has this name").waitFor();
    // A name another stream has adds nothing.
    await addStream.click();
    await panel.getByLabel("Name").waitFor();
    await panel.getByLabel("Name").fill("Gymnastics");
    await panel.getByRole("radio", { name: "Sky blue" }).click();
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
    // A date that has passed changes nothing: no question is asked.
    await save.click();
    assert.equal(await page.getByRole("alertdialog").count(), 0, `a passed date was sent ${at}`);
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
    // A change that goes back exactly offers Undo: a class renamed. (The one above cancelled a
    // class, so it offered none.)
    assert.equal(
      await page.locator('[data-slot="undo"]').count(),
      0,
      `no Undo after a cancel ${at}`,
    );
    await page.getByRole("button", { name: /^Balance/ }).click();
    await panel.getByLabel("Name").fill("Balance and core");
    await save.click();
    const undone = page.locator('[data-slot="undo"]');
    await undone.getByText("Balance and core saved").waitFor();
    await shot("8-saved-undo");
    await undone.getByRole("button", { name: "Undo" }).click();
    await page.getByRole("status").getByText("Change undone").waitFor();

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
