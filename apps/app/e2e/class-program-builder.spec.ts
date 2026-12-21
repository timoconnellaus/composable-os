// Stage 100 end to end, one test per journey: a coach writes a class's program from the Add box
// (the library's blocks, the bank's exercises and the sessions already written, in one search),
// takes an add back on its row and with the keys, saves a block the library already has, and gives
// the class its next program on the Plan; and a coach makes a block on the Library screen. The
// screens are the pack's own web blocks, mounted where they sit (`/blocks`, development only).
import { type APIRequestContext, expect, type Locator, test } from "@playwright/test";
import { unique } from "./helpers.ts";
import { byName } from "./names.ts";

async function op<T>(request: APIRequestContext, name: string, input: unknown): Promise<T> {
  const response = await request.post(`/api/v1/op/${name}`, {
    data: input,
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  const body = (await response.json()) as { data?: T; error?: unknown };
  expect(response.status(), `${name}: ${JSON.stringify(body).slice(0, 300)}`).toBe(200);
  return body.data as T;
}

const block = (name: string, component: string, props: Record<string, unknown> = {}) =>
  `/blocks?block=${name}&component=${component}&props=${encodeURIComponent(JSON.stringify(props))}`;

const saved = (builder: Locator) =>
  expect(builder).toHaveAttribute("data-save", "saved", { timeout: 15_000 });

/** The Monday of this week (UTC, as the host reads today), and days from a date. */
const addDays = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
function thisMonday(): string {
  const today = new Date().toISOString().slice(0, 10);
  const day = new Date(`${today}T00:00:00Z`).getUTCDay();
  return addDays(today, -((day + 6) % 7));
}

type Made = { id: string };
type LibraryRecord = { values: { name: string; content: { blocks: { items: unknown[] }[] } } };

const card = (exercise: string, reps: number, label: string) => ({
  kind: "all",
  label,
  exercises: [{ exercise, sets: [{ kind: "reps", reps }] }],
});

// Tagged for the phone too: there a block's Save to library is in its menu, Undo on a row is its
// icon alone and the Add box fills the width.
test(
  "a coach writes a class program from the Add box, saves to the library and plans the next program",
  {
    tag: "@phone",
  },
  async ({ page }, testInfo) => {
    const onPhone = testInfo.project.name === "phone";
    test.setTimeout(120_000);
    const create = (object: string, values: Record<string, unknown>) =>
      op<Made>(page.request, "record.create", { object, values });
    // An exercise bank, a class, and its program: two sessions a week, published and running.
    const squatName = unique("Squat ");
    const pressName = unique("Press ");
    const hollowName = unique("Hollow ");
    const squat = await create("programs.exercise", { name: squatName, measure: "reps" });
    const press = await create("programs.exercise", { name: pressName, measure: "reps" });
    const hollow = await create("programs.exercise", { name: hollowName, measure: "reps" });
    const className = unique("Class ");
    const cls = await create("bookings.classtype", { name: className });
    const title = unique("Foundations ");
    const legsName = unique("Legs ");
    const upperName = unique("Upper ");
    const pushName = unique("Push ");
    const program = await create("programs.program", {
      title,
      kind: "class",
      classType: cls.id,
      layout: {
        weeks: [
          {
            sessions: [
              {
                blocks: [{ label: "A", name: legsName, items: [card(squat.id, 5, "A1")] }],
              },
              {
                name: upperName,
                blocks: [{ label: "A", name: pushName, items: [card(press.id, 8, "A1")] }],
              },
            ],
          },
          { repeat: true, sessions: [] },
        ],
      },
    });
    await op(page.request, "record.publish", { object: "programs.program", id: program.id });
    const monday = thisMonday();
    await op(page.request, "x.programs.classNext", {
      classTypeId: cls.id,
      programId: program.id,
      startDate: monday,
    });
    // The library holds a block; another by the same exercises as Legs, with other sets.
    const coreName = unique("Core ");
    await op(page.request, "x.programs.librarySave", {
      kind: "block",
      name: coreName,
      blocks: [{ label: "A", name: coreName, items: [card(hollow.id, 10, "A1")] }],
    });
    const kept = await op<{ item: Made }>(page.request, "x.programs.librarySave", {
      kind: "block",
      name: legsName,
      blocks: [{ label: "A", name: legsName, items: [card(squat.id, 3, "A1")] }],
    });

    // --- The builder, full screen ---
    await page.goto(block("programs-builder", "ProgramWorkspace", { recordId: program.id }));
    const builder = page.getByTestId("program-builder");
    await expect(builder).toBeVisible();
    await expect(builder.getByRole("heading", { name: title })).toBeVisible();
    await expect(builder).toContainText(className);
    await expect(byName(builder, "part:programs.block")).toHaveCount(1);
    const palette = byName(builder, "part:programs.addPalette");
    const search = palette.getByRole("combobox");

    // Add opens the box where the block will go; this program's other session is listed first.
    await builder.getByRole("button", { name: "Add after A" }).click();
    await expect(palette).toBeVisible();
    await expect(palette.getByRole("option").first()).toContainText(upperName);
    // A library block, found by name: Enter adds it and closes the box. It has Undo on its row.
    await search.fill(coreName);
    await expect(palette.getByRole("option").first()).toContainText(coreName);
    await search.press("Enter");
    await expect(palette).toHaveCount(0);
    await expect(byName(builder, "part:programs.block")).toHaveCount(2);
    await expect(byName(builder, "part:programs.block").nth(1)).toContainText(hollowName);
    await expect(builder.getByRole("button", { name: `Undo adding ${coreName}` })).toBeVisible();

    // The keys open the box again where the last one went; Shift+Enter adds and keeps it open.
    await page.keyboard.press("ControlOrMeta+k");
    await expect(palette).toBeVisible();
    // The box opened afresh: the block added before is no longer taken out on its row.
    await expect(builder.locator("[data-undo]")).toHaveCount(0);
    // A word typed letter by letter is searched for once, when the typing has paused.
    const searches: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("/op/x.programs.libraryFind")) searches.push(request.url());
    });
    await search.pressSequentially("press", { delay: 30 });
    await expect.poll(() => searches.length).toBeGreaterThan(0);
    await expect(palette.getByRole("option").first()).toBeVisible();
    expect(searches.length).toBe(1);
    await search.fill(pressName);
    await expect(palette.getByRole("option").first()).toContainText(pressName);
    await search.press("Shift+Enter");
    await expect(byName(builder, "part:programs.block")).toHaveCount(3);
    await expect(palette).toBeVisible();
    await expect(search).toHaveValue("");
    // A session opens on its blocks, each added on its own.
    await palette.getByRole("button", { name: `Show the blocks of ${upperName}` }).click();
    await palette.getByRole("button", { name: `Add ${pushName}`, exact: true }).click();
    await expect(palette).toHaveCount(0);
    await expect(byName(builder, "part:programs.block")).toHaveCount(4);
    await expect(byName(builder, "part:programs.block").nth(3)).toContainText(pushName);

    // Undo stays on the row of each block added since the box opened, through a change to another
    // block; a change to the block itself takes its Undo away.
    await expect(builder.locator("[data-undo]")).toHaveCount(2);
    await builder.getByRole("button", { name: "Name of block A" }).click();
    await builder.getByRole("textbox", { name: "Name of block A" }).fill("Legs first");
    await page.keyboard.press("Enter");
    await expect(builder.locator("[data-undo]")).toHaveCount(2);
    // The keys undo the last thing done (the name), then the last add; Undo on a row takes its add out.
    await page.keyboard.press("ControlOrMeta+z");
    await page.keyboard.press("ControlOrMeta+z");
    await expect(byName(builder, "part:programs.block")).toHaveCount(3);
    await builder.getByRole("button", { name: `Undo adding ${pressName}` }).click();
    await expect(byName(builder, "part:programs.block")).toHaveCount(2);
    await page.keyboard.press("ControlOrMeta+z");
    await expect(byName(builder, "part:programs.block")).toHaveCount(1);
    await expect(builder.locator("[data-undo]")).toHaveCount(0);
    if (!onPhone) {
      // The arrow keys are left to a group that moves between its own buttons with them.
      await builder.evaluate((el) => {
        const group = document.createElement("div");
        group.id = "e2e-arrows";
        group.setAttribute("role", "radiogroup");
        group.innerHTML = '<button type="button" role="radio">One</button>';
        el.append(group);
      });
      const radio = builder.locator("#e2e-arrows button");
      await radio.focus();
      await page.keyboard.press("ArrowDown");
      await expect(radio).toBeFocused();
      await builder.evaluate(() => document.getElementById("e2e-arrows")?.remove());
    }
    // Added again, to stay.
    await builder.getByRole("button", { name: "Add after A" }).click();
    await search.fill(coreName);
    await expect(palette.getByRole("option").first()).toContainText(coreName);
    if (!onPhone) {
      // A search that fails offers nothing left from the search before, only what is typed.
      await page.route("**/api/v1/op/x.programs.libraryFind**", (route) =>
        route.fulfill({ status: 500, contentType: "application/json", body: "{}" }),
      );
      await search.fill("zz failed search");
      await expect(palette.getByRole("option")).toHaveCount(1, { timeout: 30_000 });
      await expect(palette.getByRole("option")).toContainText("zz failed search");
      await page.unroute("**/api/v1/op/x.programs.libraryFind**");
      await search.fill(coreName);
      await expect(palette.getByRole("option").first()).toContainText(coreName);
    }
    await search.press("Enter");
    await expect(byName(builder, "part:programs.block")).toHaveCount(2);
    await saved(builder);

    // Save to library: the library has one by this name, so it asks, with the three answers.
    if (onPhone) {
      await builder.getByRole("button", { name: `More for ${legsName}` }).click();
      await page.getByRole("menuitem", { name: "Save to library" }).click();
    } else await builder.getByRole("button", { name: `Save ${legsName} to library` }).click();
    const dialog = byName(page, "dialog:x.programs.librarySave");
    await expect(dialog.getByLabel("Name")).toHaveValue(legsName);
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(dialog).toContainText("This block is already in the library");
    await expect(byName(dialog, "part:programs.setsApart")).toContainText(squatName);
    await expect(dialog.getByRole("button", { name: /^Use that one/ })).toBeVisible();
    await expect(dialog.getByRole("button", { name: /^Save as new/ })).toBeVisible();
    await dialog.getByRole("button", { name: /^Update it/ }).click();
    await expect(byName(builder, "part:programs.notice")).toContainText(
      `${legsName} updated in library`,
    );
    const item = await op<{
      values: { content: { blocks: { items: { exercises: { sets: { reps: number }[] }[] }[] }[] } };
    }>(page.request, "record.get", { object: "programs.libraryitem", id: kept.item.id });
    expect(item.values.content.blocks[0]?.items[0]?.exercises[0]?.sets[0]?.reps).toBe(5);
    // Nothing on these screens says "copy" or "commit".
    await expect(builder).not.toContainText(/\bcommit/i);

    // Saved again, to keep both: "Save as new" asks for a name of its own once, then saves, with
    // no second round of the three answers.
    if (onPhone) {
      await builder.getByRole("button", { name: `More for ${legsName}` }).click();
      await page.getByRole("menuitem", { name: "Save to library" }).click();
    } else await builder.getByRole("button", { name: `Save ${legsName} to library` }).click();
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(dialog).toContainText(`${legsName} is the same.`);
    await dialog.getByRole("button", { name: /^Save as new/ }).click();
    await expect(dialog).toContainText(
      `Name the new block. ${legsName} is already in the library.`,
    );
    const secondName = `${legsName} two`;
    await dialog.getByLabel("Name").fill(secondName);
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(byName(builder, "part:programs.notice")).toContainText(secondName);

    // Every class runs the same session: an option of the program.
    await builder.getByRole("button", { name: "More", exact: true }).click();
    await page.getByRole("menuitemcheckbox", { name: "Same session every day" }).click();
    await expect
      .poll(async () => {
        const held = await op<{ values: { sameSession?: boolean } }>(page.request, "record.get", {
          object: "programs.program",
          id: program.id,
        });
        return held.values.sameSession;
      })
      .toBe(true);

    // Publish brings the class's sessions up to the new version. When that fails the coach is told
    // the sessions were not updated, and tries again.
    type Running = { queue: { programVersion: number | null }[] };
    const running = async () =>
      (await op<Running>(page.request, "x.programs.classQueue", { classTypeId: cls.id })).queue[0]
        ?.programVersion;
    // A block may be empty while it is written; a program with one is not published.
    const emptyName = unique("Finisher ");
    await builder.getByRole("button", { name: "Add after A" }).click();
    await search.fill(emptyName);
    await palette.getByRole("option").filter({ hasText: emptyName }).last().click();
    await expect(palette).toHaveCount(0);
    await builder.getByTestId("publish").first().click();
    await page
      .getByTestId("publish-changes")
      .getByRole("button", { name: "Publish", exact: true })
      .click();
    // Said where everyone sees it, not only to a screen reader (review 2, finding 2).
    const refusal = byName(builder, "part:programs.publishRefused");
    await expect(refusal).toBeVisible();
    await expect(refusal).toContainText(`(${emptyName}) in week 1, `);
    await expect(refusal).toContainText("has no exercises");
    expect(await running()).toBe(1);
    await builder.getByRole("button", { name: `More for ${emptyName}` }).click();
    await page.getByRole("menuitem", { name: "Remove" }).click();
    // The menu gone and the block out before Publish is pressed again.
    await expect(page.getByRole("menu")).toHaveCount(0);
    await expect(builder.getByRole("button", { name: `More for ${emptyName}` })).toHaveCount(0);
    await saved(builder);
    let broken = true;
    await page.route("**/api/v1/op/x.programs.classRefresh", (route) =>
      broken
        ? route.fulfill({
            status: 500,
            contentType: "application/json",
            body: JSON.stringify({ error: { code: "internal", message: "Internal error" } }),
          })
        : route.continue(),
    );
    await builder.getByTestId("publish").first().click();
    await page
      .getByTestId("publish-changes")
      .getByRole("button", { name: "Publish", exact: true })
      .click();
    await expect(builder.getByTestId("builder-said")).toHaveText("Published as version 2");
    const notUpdated = byName(builder, "part:programs.sessionsNotUpdated");
    await expect(notUpdated).toContainText("the class's sessions were not updated");
    expect(await running()).toBe(1);
    broken = false;
    await notUpdated.getByRole("button", { name: "Try again" }).click();
    await expect(notUpdated).toHaveCount(0);
    expect(await running()).toBe(2);
    await page.unroute("**/api/v1/op/x.programs.classRefresh");

    // --- The Plan: the class's next program, from the week after this one ends ---
    await page.goto(block("programs-builder", "ClassPlan"));
    const plan = byName(page, "part:programs.plan");
    const row = plan.locator(`[data-cos="row:programs.plan.class"][data-class="${className}"]`);
    await expect(byName(row, "part:programs.plan.program")).toHaveCount(1);
    await row.getByRole("button", { name: /^Next program for / }).click();
    const next = byName(page, "part:programs.addPalette");
    // The program is two weeks long: the next one starts the Monday after.
    const starts = addDays(monday, 14);
    await expect(next.getByLabel("Starts")).toHaveValue(starts);
    // A week already gone is refused in the Starts field, and nothing is queued for it.
    await next.getByLabel("Starts").fill(addDays(monday, -7));
    await expect(byName(next, "part:programs.plan.startProblem")).toHaveText(
      "A program can't start before this week",
    );
    await next.getByLabel("Starts").fill(starts);
    await expect(byName(next, "part:programs.plan.startProblem")).toHaveCount(0);
    // Enter in the Starts field queues nothing: it is the date's key there, not the list's.
    await next.getByLabel("Starts").press("Enter");
    await expect(next).toBeVisible();
    expect(
      (await op<Queue>(page.request, "x.programs.classQueue", { classTypeId: cls.id })).queue,
    ).toHaveLength(1);
    // The program running now is listed with its dates: what tells two of one name apart.
    await next.getByRole("combobox").fill(title);
    await expect(next.getByRole("option").first()).toContainText(" to ");
    const nextTitle = unique("Phase two ");
    await next.getByRole("combobox").fill(nextTitle);
    await next.getByRole("combobox").press("Enter");
    await expect(byName(page, "part:programs.plan.toast")).toContainText(nextTitle);
    await expect(byName(row, "part:programs.plan.program")).toHaveCount(2);
    type Queue = { queue: { title: string | null; startDate: string; programId: string }[] };
    const queued = await op<Queue>(page.request, "x.programs.classQueue", { classTypeId: cls.id });
    expect(queued.queue.map((q) => q.startDate)).toEqual([monday, starts]);
    // Undo takes it back out of the queue.
    await byName(page, "part:programs.plan.toast").getByRole("button", { name: "Undo" }).click();
    await expect(byName(row, "part:programs.plan.program")).toHaveCount(1);
    const after = await op<Queue>(page.request, "x.programs.classQueue", { classTypeId: cls.id });
    expect(after.queue).toHaveLength(1);
    // The program made for it goes with it: none is left to be listed twice under one name.
    await expect
      .poll(async () => {
        const left = await op<{ items: unknown[] }>(page.request, "record.list", {
          object: "programs.program",
          filter: { field: "title", op: "eq", value: nextTitle },
        });
        return left.items.length;
      })
      .toBe(0);
  },
);

test("a coach makes a block on the Library screen", async ({ page }) => {
  test.setTimeout(120_000);
  const rowName = unique("Ring row ");
  const row = await op<Made>(page.request, "record.create", {
    object: "programs.exercise",
    values: { name: rowName, measure: "reps" },
  });
  await page.goto(block("programs-builder", "LibraryScreen"));
  const library = byName(page, "part:programs.library");
  await library.getByRole("button", { name: "New block" }).click();
  const blockName = unique("Pulling ");
  await byName(page, "dialog:programs.libraryitem.new").getByLabel("Name").fill(blockName);
  await byName(page, "dialog:programs.libraryitem.new")
    .getByRole("button", { name: "Create" })
    .click();
  const editor = byName(page, "record:programs.libraryitem");
  await expect(editor.getByRole("heading", { name: blockName })).toBeVisible();
  // One block, written with the cards a program's session is.
  await editor.getByRole("button", { name: "Add exercise" }).click();
  await editor.getByLabel("Search exercises").fill(rowName);
  await editor.getByRole("option", { name: rowName }).click();
  await expect(editor.getByTestId("class-card")).toContainText(rowName);
  await saved(editor);
  // Back on the list it is among the blocks, with what is in it.
  await editor.getByRole("link", { name: "Library" }).click();
  await expect(byName(library, "list:programs.libraryitem.block")).toContainText(blockName);
  await expect(byName(library, "list:programs.libraryitem.block")).toContainText(rowName);
  const held = await op<{ items: LibraryRecord[] }>(page.request, "record.list", {
    object: "programs.libraryitem",
    filter: { field: "name", op: "eq", value: blockName },
  });
  expect(held.items[0]?.values.content.blocks[0]?.items).toHaveLength(1);
  // A library session is written with the same Add box: what is added has Undo on its row, and
  // the keys take the last add back.
  const dayName = unique("Pull day ");
  await op(page.request, "x.programs.librarySave", {
    kind: "session",
    name: dayName,
    blocks: [{ label: "A", name: "Rows", items: [card(row.id, 8, "A1")] }],
  });
  await page.goto(block("programs-builder", "LibraryScreen"));
  await byName(library, "row:programs.libraryitem").filter({ hasText: dayName }).click();
  await expect(editor.getByRole("heading", { name: dayName })).toBeVisible();
  const add = byName(editor, "part:programs.addPalette");
  await editor.getByRole("button", { name: "Add after A" }).click();
  await add.getByRole("combobox").fill(blockName);
  await expect(add.getByRole("option").first()).toContainText(blockName);
  await add.getByRole("combobox").press("Shift+Enter");
  await expect(byName(editor, "part:programs.block")).toHaveCount(2);
  await add.getByRole("combobox").fill("Finisher");
  await add.getByRole("combobox").press("Enter");
  await expect(byName(editor, "part:programs.block")).toHaveCount(3);
  await expect(editor.locator("[data-undo]")).toHaveCount(2);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(byName(editor, "part:programs.block")).toHaveCount(2);
  await editor.getByRole("button", { name: `Undo adding ${blockName}` }).click();
  await expect(byName(editor, "part:programs.block")).toHaveCount(1);
  await saved(editor);
  await editor.getByRole("link", { name: "Library" }).click();
  // Deleted, it leaves the list, and Undo brings it back (U20).
  await byName(library, "row:programs.libraryitem").filter({ hasText: blockName }).click();
  await editor.getByRole("button", { name: "More", exact: true }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  const deleted = byName(page, "part:programs.library.deleted");
  await expect(deleted).toContainText(`${blockName} deleted`);
  await expect(library).not.toContainText(blockName);
  await deleted.getByRole("button", { name: "Undo" }).click();
  await expect(byName(library, "list:programs.libraryitem.block")).toContainText(blockName);
  await expect(deleted).toHaveCount(0);
});
