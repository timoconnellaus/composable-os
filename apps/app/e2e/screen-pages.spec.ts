// The pages of the packs' screens, at a desk's width and a phone's (2026-12-11): one title per
// page (a screen drawn from its design brings its own header, and the page then draws none), and
// the exercise bank fits a phone: its filters wrap inside the page, nothing scrolls sideways, and
// each row is one block of text on a phone and lines up in columns on a desk. Two screens that ran
// past a phone's right edge once they held something (2026-12-22) stay inside it: the class list's
// choice of today's classes, and the slide editor.
import { expect, type Page, test } from "@playwright/test";
import { expectNoHorizontalScroll, installShipped, isPhone, open, unique } from "./helpers.ts";

async function op<T>(page: Page, name: string, input: unknown): Promise<T> {
  const response = await page.request.post(`/api/v1/op/${name}`, {
    data: input,
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  const body = (await response.json()) as { data?: T };
  expect(response.status(), name).toBe(200);
  return body.data as T;
}

/** Nothing in the page's body runs past its right edge (the body scrolls only up and down). */
async function expectBodyFits(page: Page) {
  await expectNoHorizontalScroll(page);
  const over = await page
    .getByTestId("page-body")
    .evaluate((body) => body.scrollWidth - body.clientWidth);
  expect(over).toBeLessThanOrEqual(0);
}

test("every pack screen's page has one title", { tag: "@phone" }, async ({ page }) => {
  await op(page, "extension.install", { id: "programs", shipped: true }).catch(() => undefined);
  const program = unique("Block ");
  await op(page, "record.create", {
    object: "programs.program",
    values: { title: program, kind: "client", layout: { weeks: [{ sessions: [] }] } },
  });
  const mine = await op<{ screens: { route: string; record: unknown }[] }>(
    page,
    "screens.mine",
    {},
  );
  const routes = mine.screens.filter((s) => !s.record).map((s) => s.route);
  expect(routes).toContain("/s/programs/bank");
  // A page load for each screen, so the time allowed grows with the screens the packs bring: about
  // two seconds each on CI's slower machines.
  test.setTimeout(60_000 + routes.length * 4_000);
  for (const [i, route] of routes.entries()) {
    // Chrome keeps the pages a tab has left in memory until it next collects garbage, and pages
    // opened this fast can give it no pause to: at 1.6 to 2.1 GB it dropped the page it was loading
    // (issue #1397). Every ten screens the test asks for the collection a person's pause allows.
    if (i % 10 === 9) await page.requestGC();
    await open(page, route);
    await expect(page.locator("[data-screen]")).toBeAttached();
    await expect(page.locator("h1:visible"), route).toHaveCount(1);
    await expectBodyFits(page);
  }
  // A program open in the builder: its own header, the program's name the page's one title.
  await open(page, "/s/programs/builder");
  await page.getByText(program).filter({ visible: true }).first().click();
  await expect(page.getByTestId("program-builder")).toBeVisible();
  await expect(page.locator("h1:visible")).toHaveCount(1);
  await expect(page.locator("h1:visible")).toHaveText(program);
});

test("the program builder fits a phone, its set table too", { tag: "@phone" }, async ({ page }) => {
  await op(page, "extension.install", { id: "programs", shipped: true }).catch(() => undefined);
  const exercise = await op<{ id: string }>(page, "record.create", {
    object: "programs.exercise",
    values: { name: unique("Overhead press "), measure: "weight_reps" },
  });
  const set = { kind: "reps", reps: 5, load: 40, tempo: "31X1", rest: 180 };
  // One person's program: a class program opens in the class builder (ADR 1300), which carries no
  // load and has its own journey (programs.spec.ts).
  const program = unique("Strength, term ");
  const created = await op<{ id: string }>(page, "record.create", {
    object: "programs.program",
    values: {
      title: program,
      kind: "client",
      layout: {
        weeks: [1, 2].map(() => ({
          sessions: [
            {
              name: "Push and planche",
              day: 1,
              blocks: [
                {
                  label: "A",
                  items: [
                    {
                      kind: "all",
                      label: "A1",
                      exercises: [{ exercise: exercise.id, sets: [set, set, set, set] }],
                    },
                  ],
                },
              ],
            },
          ],
        })),
      },
    },
  });
  await open(page, `/s/programs/builder?record=${created.id}`);
  const builder = page.getByTestId("program-builder");
  await expect(builder).toBeVisible();
  await expect(page.locator("h1:visible")).toHaveCount(1);
  await expectBodyFits(page);
  // The exercise's card is edited where it stands, at a desk and on a phone, in the one builder
  // every kind of program opens (ADR 1360): its set table, a row for each set, inside the page. A
  // person's program carries its load.
  const card = builder.getByTestId("class-card").filter({ visible: true }).first();
  const table = card.getByTestId("set-table");
  await expect(table.getByTestId("set-row")).toHaveCount(4);
  await expect(table.getByRole("columnheader", { name: "Weight (kg)" })).toBeVisible();
  const reps = table.getByLabel("Set 1 Reps", { exact: true });
  await expect(reps).toHaveValue("5");
  await reps.fill("6");
  await reps.press("Enter");
  await expect(reps).toHaveValue("6");
  const width = page.viewportSize()?.width ?? 0;
  const cells = table.getByRole("textbox");
  // Four sets, each its reps, weight and tempo.
  await expect(cells).toHaveCount(12);
  for (const cell of await cells.all()) {
    const box = await cell.boundingBox();
    expect(box && box.x >= 0 && box.x + box.width <= width).toBe(true);
  }
  await expectNoHorizontalScroll(page);
});

test("the exercise bank fits a phone and lines up on a desk", { tag: "@phone" }, async ({
  page,
}) => {
  await op(page, "extension.install", { id: "programs", shipped: true }).catch(() => undefined);
  for (const [name, measure] of [
    [unique("Pike press "), "reps"],
    [unique("Ring row with a long name that wraps on a phone "), "weight_reps"],
    [unique("L-sit "), "time"],
  ])
    await op(page, "record.create", { object: "programs.exercise", values: { name, measure } });

  await open(page, "/s/programs/bank");
  const bank = page.getByTestId("exercise-bank");
  await expect(bank.locator('[data-testid^="exercise-"]').first()).toBeVisible();
  // One title, the screen's own, with its action for someone who may add.
  await expect(page.locator("h1:visible")).toHaveCount(1);
  await expect(page.locator("h1:visible")).toHaveText("Exercise bank");
  await expect(page.getByRole("button", { name: "Add exercise" })).toBeVisible();
  // The search and the three filters are inside the page.
  const width = page.viewportSize()?.width ?? 1280;
  for (const control of [
    page.getByLabel("Search the bank"),
    ...(await bank.getByRole("combobox").all()),
  ]) {
    const box = await control.boundingBox();
    expect(box && box.x >= 0 && box.x + box.width <= width).toBe(true);
  }
  await expectBodyFits(page);

  const rows = bank.locator('[data-testid^="exercise-"]');
  const boxes = await rows.evaluateAll((els) =>
    els.map((row) => {
      const r = row.getBoundingClientRect();
      const shown = [...row.children].filter((c) => (c as HTMLElement).offsetParent !== null);
      return {
        left: r.left,
        right: r.right,
        kids: shown.map((c) => {
          const k = c.getBoundingClientRect();
          return { left: k.left, right: k.right };
        }),
      };
    }),
  );
  for (const row of boxes)
    for (const kid of row.kids) expect(kid.right).toBeLessThanOrEqual(row.right + 0.5);
  if (isPhone(page)) {
    // One block of text: every line starts where the name starts.
    for (const row of boxes) {
      const starts = new Set(row.kids.map((k) => Math.round(k.left)));
      expect(starts.size).toBe(1);
    }
  } else {
    // Columns: each row's second column starts at the same place.
    const seconds = new Set(boxes.map((row) => Math.round(row.kids[1]?.left ?? -1)));
    expect(seconds.size).toBe(1);
  }
});

test("today's classes to choose a list from fit a phone", { tag: "@phone" }, async ({ page }) => {
  await op(page, "extension.install", { id: "bookings", shipped: true }).catch(() => undefined);
  // A class a minute from now, so it is one of today's. Today is the browser's day: in the minute
  // before midnight the class would be tomorrow's, and there is nothing to look at.
  const startsAt = new Date(Date.now() + 60_000);
  test.skip(startsAt.getDate() !== new Date().getDate(), "the class would start tomorrow");
  const name = unique("Handstands and ring strength for beginners ");
  const classType = await op<{ id: string }>(page, "record.create", {
    object: "bookings.classtype",
    values: { name },
  });
  await op(page, "record.create", {
    object: "bookings.class",
    values: {
      classType: classType.id,
      startsAt: startsAt.toISOString(),
      endsAt: new Date(startsAt.getTime() + 3_600_000).toISOString(),
      timezone: "UTC",
      places: 6,
    },
  });
  await open(page, "/s/bookings/classList");
  const row = page.getByRole("button", { name: new RegExp(name) });
  await expect(row).toBeVisible();
  // The long name wraps inside its row: the row, and how many are booked, stay on the screen.
  const width = page.viewportSize()?.width ?? 1280;
  const box = await row.boundingBox();
  expect(box && box.x >= 0 && box.x + box.width <= width).toBe(true);
  await expect(row.getByText("0 booked")).toBeInViewport();
  if (isPhone(page)) expect(box?.height).toBeGreaterThanOrEqual(44);
  await expectBodyFits(page);
});

test("the slide editor fits a phone", { tag: "@phone" }, async ({ page }) => {
  await installShipped(page.request, "signage");
  await open(page, "/s/signage/slides");
  await page.getByRole("button", { name: "Add a slide" }).click();
  const editor = page.getByRole("form", { name: "New slide" });
  await expect(editor).toBeVisible();
  // The HTML box holds lines longer than a phone is wide: they wrap inside it.
  const width = page.viewportSize()?.width ?? 1280;
  for (const part of [editor, editor.getByLabel("HTML"), page.getByLabel("Search slides")]) {
    const box = await part.boundingBox();
    expect(box && box.x >= 0 && box.x + box.width <= width).toBe(true);
  }
  await expectBodyFits(page);
});
