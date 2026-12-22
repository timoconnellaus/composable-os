// Stage 41 end to end, one test per journey: a coach builds, publishes and assigns a program in
// the builder block; a client signs in with an emailed code, logs a session in the today block
// and corrects the set in the history block. The blocks are the pack's own web blocks, mounted
// where they sit (`/blocks`, development only), calling the host's HTTP surface from the browser
// as a client app would. In local dev Programs is the org's own extension (scripts/dev-setup.mjs),
// installed by an admin here as a product that lists the pack would have it.
import {
  type APIRequestContext,
  expect,
  type Locator,
  type Page,
  type Route,
  test,
} from "@playwright/test";
import { open, openPlace, placeTabs, staffAccount, unique, watchRefusals } from "./helpers.ts";
import {
  addFakeResource,
  connectFake,
  connectionId,
  fakeAddress,
  openIntegrations,
  sentMail,
} from "./integration-helpers.ts";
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

/** The builder's save, as its page says it (data-save: the working copy's state). */
const saved = (builder: Locator) =>
  expect(builder).toHaveAttribute("data-save", "saved", { timeout: 15_000 });

/**
 * The new program page, for one person: the person found by name, started blank with one session
 * a week for one week, named, then created and opened in the builder.
 */
async function startProgram(page: Page, client: string, title: string, staff: boolean) {
  const form = page.getByTestId("new-program");
  await expect(form).toBeVisible();
  // Staff choose who it is for; a coach writes one person's only, and is not asked.
  if (staff) await form.getByRole("radio", { name: "One person" }).click();
  else await expect(form.getByRole("radio", { name: "A class" })).toHaveCount(0);
  await form.getByRole("combobox", { name: /^Person/ }).click();
  await page.getByRole("combobox", { name: "Search person" }).fill(client.slice(0, 12));
  await page.getByRole("option", { name: client }).click();
  await form.getByRole("button", { name: "Blank" }).click();
  await form.getByLabel("Name", { exact: true }).fill(title);
  await form.getByRole("radio", { name: "1 session a week" }).click();
  // Eight weeks come filled in with their phases; this one is a week long.
  await expect(form.getByTestId("phase-strip")).toContainText("Base");
  for (let week = 8; week > 1; week -= 1)
    await form.getByRole("button", { name: "One week fewer" }).filter({ visible: true }).click();
  await form
    .getByRole("button", { name: "Create and open session 1" })
    .filter({ visible: true })
    .click();
}

/** The open session's first block, started with an exercise picked from the bank by typing. */
async function addExercise(page: Page, builder: Locator, name: string) {
  await builder.getByRole("button", { name: "Block", exact: true }).click();
  // The field is drawn at both widths (AddingRow and its phone design), one shown.
  await page.getByLabel("The first exercise of a new block").filter({ visible: true }).fill(name);
  await page.getByRole("option", { name }).click();
  await expect(builder.getByTestId("item").filter({ visible: true }).first()).toContainText(name);
}

/** Publishes from the header's Publish (its sheet), then assigns to a client from the first day offered. */
async function publishAndAssign(page: Page, builder: Locator, client: string) {
  await builder.getByRole("button", { name: "Publish", exact: true }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Publish", exact: true }).click();
  await expect(builder.getByTestId("builder-said")).toHaveText("Published as version 1");
  await builder.getByRole("button", { name: "Assign", exact: true }).first().click();
  const sheet = page.getByRole("dialog");
  // A client program is for a person: no class type is offered.
  await expect(sheet.getByLabel("Class type")).toHaveCount(0);
  await sheet.getByLabel("A client").fill(client.slice(0, 12));
  await sheet.getByRole("button", { name: client }).click();
  await sheet.getByRole("button", { name: "Assign", exact: true }).click();
}

/** The pack, a bank of two exercises and a client; returns their ids. */
async function setUp(page: Page) {
  await op(page.request, "extension.install", { id: "programs", shipped: true }).catch(
    () => undefined,
  );
  const row = await op<{ id: string }>(page.request, "record.create", {
    object: "programs.exercise",
    values: { name: unique("Ring row "), measure: "weight_reps" },
  });
  const pike = await op<{ id: string }>(page.request, "record.create", {
    object: "programs.exercise",
    values: { name: unique("Pike press "), measure: "reps" },
  });
  return { row: row.id, pike: pike.id };
}

test("a coach builds a program, publishes it and assigns it", async ({ page }) => {
  test.setTimeout(180_000);
  const bank = await setUp(page);
  const rowName = (
    await op<{ values: { name: string } }>(page.request, "record.get", {
      object: "programs.exercise",
      id: bank.row,
    })
  ).values.name;
  const clientName = unique("Client ");
  const client = await op<{ id: string }>(page.request, "person.create", { givenName: clientName });
  // A progression of two levels in the library, and the client at its second.
  const ladderName = unique("Ladder ");
  const lib = await op<{ progressionId: string }>(page.request, "x.programs.progressionWrite", {
    name: ladderName,
    levels: [{ exercise: bank.pike }, { exercise: bank.row }],
  });
  await op(page.request, "x.programs.levelSet", {
    personId: client.id,
    progressionId: lib.progressionId,
    level: 2,
  });
  // A new program is started on its own page, for the client, and opens in the builder.
  await page.goto(block("programs-builder", "ProgramWorkspace"));
  await page
    .getByTestId("program-list")
    .getByRole("button", { name: "New program" })
    .first()
    .click();
  const title = unique("Block ");
  await startProgram(page, clientName, title, true);
  const builder = page.getByTestId("program-builder");
  await expect(builder).toBeVisible();
  // The host holds it as the client's own program.
  const made = await op<{ items: { id: string; values: Record<string, unknown> }[] }>(
    page.request,
    "record.list",
    { object: "programs.program", filter: { field: "title", op: "eq", value: title } },
  );
  const program = made.items[0] as { id: string; values: Record<string, unknown> };
  expect(program.values).toMatchObject({ kind: "client", person: client.id });
  // It is the client's: the session says who it is for, and its sessions are numbered.
  await expect(builder.getByTestId("session")).toContainText(`For ${clientName}`);
  await expect(builder.getByTestId("session-tab").filter({ visible: true })).toHaveText([
    "Session 1",
  ]);
  await addExercise(page, builder, rowName);
  // Its sets are typed where they stand, in its row: a column added from its menu, and a value
  // it cannot keep said on the row.
  const card = builder.getByTestId("item").filter({ visible: true }).first();
  const cell = (n: number) => card.locator('[data-slot="set-cell"]').nth(n);
  const typeIn = async (n: number, label: string, value: string) => {
    await cell(n).click();
    await card.getByLabel(label, { exact: true }).fill(value);
    await card.getByLabel(label, { exact: true }).press("Enter");
  };
  const more = async (item: string) => {
    await card.getByRole("button", { name: "More for A1" }).filter({ visible: true }).click();
    await page.getByRole("menuitem", { name: item, exact: true }).click();
  };
  // Three sets the same are one row, marked 3×.
  await expect(card.getByTestId("sets")).toHaveCount(1);
  await expect(card.getByTestId("sets")).toContainText("3×");
  await typeIn(0, "Reps", "10");
  await more("Add load");
  await typeIn(1, "Load", "20");
  await more("Add tempo");
  await typeIn(2, "Tempo", "ZZ");
  await expect(card).toContainText("Tempo is four");
  await typeIn(2, "Tempo", "32X1");
  await expect(card).not.toContainText("Tempo is four");
  // Each set on its own row, and back to one row for them all.
  await card.getByRole("button", { name: "Each set" }).click();
  await expect(card.getByTestId("sets")).toHaveCount(3);
  await card.getByRole("button", { name: "Same for all" }).click();
  await expect(card.getByTestId("sets")).toHaveCount(1);
  // A note for coaches, then for members.
  // The row draws its note at each width (ExerciseRow and its phone design), one shown.
  await card.getByRole("button", { name: "Add note" }).click();
  await card.getByLabel("Note on A1").filter({ visible: true }).fill("Elbows in");
  await card.getByLabel("Note on A1").filter({ visible: true }).press("Enter");
  await card.getByRole("button", { name: "Who sees the note" }).filter({ visible: true }).click();
  await expect(card).toContainText("For members");
  await saved(builder);
  // A progression from the library is added in place, listed before the exercises: its levels
  // are a ladder, each with its own sets, and the client's own level is marked on it.
  await builder
    .getByRole("button", { name: "Exercise", exact: true })
    .filter({ visible: true })
    .first()
    .click();
  await page
    .getByLabel("Add an item to block A")
    .filter({ visible: true })
    .fill(ladderName.slice(0, 12));
  await page.getByTestId("pick-progression").first().click();
  const ladder = builder.getByTestId("item").filter({ visible: true }).nth(1);
  await expect(ladder).toContainText(ladderName);
  await expect(ladder.getByTestId("level")).toHaveCount(2);
  await expect(ladder.locator('[data-here="true"]')).toHaveAttribute("data-level", "2");
  await saved(builder);
  // A second week, filled from the first (the session's menu).
  await builder.getByRole("button", { name: "Week", exact: true }).click();
  await builder.getByRole("button", { name: "Week 1" }).first().click();
  await builder.getByRole("button", { name: /^More for Session/ }).click();
  await page.getByRole("menuitem", { name: "Copy week 1 to other weeks" }).click();
  const copy = page.getByTestId("copy-to-weeks");
  await expect(copy.getByRole("button", { name: "Week 2" })).toHaveAttribute("data-state", "on");
  await copy.getByRole("button", { name: "Copy to 1 week" }).click();
  await saved(builder);
  // The weeks side by side: week 2 filled from week 1 with 2.5 kg more.
  await builder.getByRole("radio", { name: "Weeks", exact: true }).click();
  const row = builder.getByTestId("weeks-row").first();
  await row.getByTestId("weeks-cell").first().getByRole("button").click();
  await page.getByRole("menuitem", { name: "Fill later weeks from this" }).click();
  const fill = page.getByTestId("fill-bar");
  await expect(fill).toContainText("Fill week 2 from week 1");
  await fill.getByRole("combobox", { name: "Each week" }).click();
  await page.getByRole("option", { name: "Add 2.5 kg a week" }).click();
  await fill.getByRole("button", { name: "Fill", exact: true }).click();
  await expect(row.getByTestId("weeks-cell").nth(1)).toContainText("22.5 kg");
  await saved(builder);
  await builder.getByRole("radio", { name: "Sessions", exact: true }).click();

  // Published by the coach (an admin here), then assigned to the client from the first day offered.
  await publishAndAssign(page, builder, clientName);
  await expect(builder.getByTestId("builder-said")).toContainText("Assigned version 1: 2 sessions");

  const sessions = await op<{ items: { id: string; values: Record<string, unknown> }[] }>(
    page.request,
    "record.list",
    {
      object: "programs.session",
      filter: { field: "person", op: "eq", value: client.id },
    },
  );
  const dates = sessions.items.map((s) => String(s.values.date)).sort();
  expect(dates).toHaveLength(2);
  expect(Date.parse(dates[1] ?? "") - Date.parse(dates[0] ?? "")).toBe(7 * 24 * 3600 * 1000);
  const byDate = [...sessions.items].sort((a, b) =>
    String(a.values.date).localeCompare(String(b.values.date)),
  );
  const plan = byDate[0]?.values.plan as {
    blocks: { items: { exercises: { sets: Record<string, unknown>[] }[] }[] }[];
  };
  expect(plan.blocks[0]?.items[0]?.exercises[0]?.sets[0]).toMatchObject({
    kind: "reps",
    reps: 10,
    load: 20,
    tempo: "32X1",
  });
  const later = byDate[1]?.values.plan as typeof plan;
  expect(later.blocks[0]?.items[0]?.exercises[0]?.sets[0]).toMatchObject({ reps: 10, load: 22.5 });

  // A link to the program (search, an assignment, a session) opens the builder on it, ready to
  // edit, with no record page in between (ADR 1260).
  await page.goto(`/x/programs.program/${program.id}`);
  await expect(page).toHaveURL(new RegExp(`/s/programs/builder\\?record=${program.id}$`));
  await expect(page.getByTestId("program-builder")).toBeVisible();
  await expect(
    page.getByTestId("program-builder").getByTestId("item").filter({ visible: true }).first(),
  ).toContainText(rowName);
  // The generic record page of a session says what a plan is, never its JSON or the host's keys
  // (U14).
  const details = page.getByTestId("record-fields");
  await page.goto(`/x/programs.session/${sessions.items[0]?.id}`);
  await expect(details.locator('[data-field="plan"]')).toContainText("1 block");
  await expect(details).not.toContainText("rec_");
  await expect(details).not.toContainText("{");
  await expect(details.locator('[data-field="key"]')).toHaveCount(0);
  // Nor in the sessions' list: not a column, not a filter; and no form, since assigning a program
  // makes the sessions (ADR 1050).
  await page.goto("/x/programs.session");
  await page.getByRole("button", { name: "Columns" }).click();
  await expect(page.getByRole("menuitemcheckbox", { name: "Day of the week" })).toBeVisible();
  await expect(page.getByRole("menuitemcheckbox", { name: "Key", exact: true })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Filter" }).click();
  const filters = page.getByRole("dialog", { name: "Filter builder" });
  await filters.getByRole("button", { name: "Add condition" }).click();
  await filters.getByLabel("Field").first().click();
  await expect(page.getByRole("option", { name: "Date", exact: true })).toBeVisible();
  await expect(page.getByRole("option", { name: "Key", exact: true })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: /^New / })).toHaveCount(0);
});

// Stage 93 step 21: a class program is built in the class builder (gym.figcraft, "Class builder"):
// it opens at once with one week and session 1, a block and its first exercise are added in place,
// the card opens on its sets, a session and a week are added, undo takes the last change back, the
// session is reordered, and Publish makes version 1. What the host holds is read back.
test("a coach builds a class program and publishes it", async ({ page }) => {
  test.setTimeout(180_000);
  const bank = await setUp(page);
  const rowName = (
    await op<{ values: { name: string } }>(page.request, "record.get", {
      object: "programs.exercise",
      id: bank.row,
    })
  ).values.name;
  await page.goto(block("programs-builder", "ProgramWorkspace"));
  await page
    .getByTestId("program-list")
    .getByRole("button", { name: "New program" })
    .first()
    .click();
  await page.getByTestId("new-program").getByRole("radio", { name: "A class" }).click();
  const builder = page.getByTestId("program-builder");
  await expect(builder).toBeVisible();
  // A new program: its name first, one week and session 1.
  const title = unique("Strength ");
  await builder.getByLabel("Program name").fill(title);
  await builder.getByLabel("Program name").press("Enter");
  await expect(builder.getByTestId("week-tile")).toHaveCount(1);
  await expect(builder.getByTestId("session-pill")).toHaveCount(1);
  // Its first exercise found by typing in the Add box (stage 100), then its block made rounds.
  await builder.getByRole("button", { name: "Add", exact: true }).click();
  const palette = byName(builder, "part:programs.addPalette");
  // Enter straight after typing: it waits for what is found, and adds the exercise.
  await palette.getByRole("combobox").fill(rowName);
  await palette.getByRole("combobox").press("Enter");
  const card = builder.getByTestId("class-card").first();
  await expect(card).toContainText(rowName);
  await expect(byName(builder, "part:programs.block").first()).toContainText("A");
  await builder.getByRole("button", { name: `More for ${rowName}` }).click();
  await page.getByRole("menuitem", { name: "Kind" }).click();
  await page.getByRole("menuitem", { name: "Rounds" }).click();
  await expect(byName(builder, "part:programs.block").first()).toContainText("3 rounds");
  // The card shows its sets, never a summary to open.
  await expect(card.getByTestId("set-table")).toBeVisible();
  // A class program carries no load (ADR 1300), not even for a lifted exercise.
  await expect(card.getByRole("columnheader", { name: "Load" })).toHaveCount(0);
  // Its rest is the clock under its name: tapped, a stepper.
  await card.getByTestId("rest-clock").click();
  await page.getByRole("button", { name: "More rest" }).click();
  await expect(page.getByTestId("rest")).not.toHaveText("0:00");
  await page.keyboard.press("Escape");
  await saved(builder);
  // A warm-up written in the session, then saved to reuse.
  await builder.getByRole("button", { name: "More", exact: true }).click();
  await page.getByRole("menuitem", { name: "Warm-up" }).click();
  await page.getByRole("menuitem", { name: "New warm-up" }).click();
  const warmup = builder.getByTestId("warmup");
  await warmup.getByRole("button", { name: "Add exercise" }).click();
  await warmup.getByLabel("Search exercises").fill(rowName);
  await warmup.getByRole("option", { name: rowName }).click();
  await expect(warmup).toContainText(rowName);
  await warmup.getByRole("button", { name: "Save as a warm-up" }).click();
  const warmupName = unique("Shoulders ");
  await page.getByTestId("name-dialog").getByLabel("Name").fill(warmupName);
  await page.getByTestId("name-dialog").getByRole("button", { name: "Save" }).click();
  await expect(warmup).toContainText(warmupName);
  await saved(builder);
  // A second session, then a second week; undo takes the week back.
  await builder.getByRole("button", { name: "Add a session" }).click();
  await expect(builder.getByTestId("session-pill")).toHaveCount(2);
  await builder.getByRole("button", { name: "Add a week" }).click();
  await expect(builder.getByTestId("week-tile")).toHaveCount(2);
  await builder.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(builder.getByTestId("week-tile")).toHaveCount(1);
  // Reorder folds session 1 to one line a card, each with its handle.
  await builder.getByRole("button", { name: "Session 1", exact: true }).click();
  await builder.getByRole("button", { name: "Reorder", exact: true }).click();
  await expect(builder).toHaveAttribute("data-mode", "reorder");
  await expect(builder.getByRole("img", { name: "Drag A1" })).toBeVisible();
  await builder.getByRole("button", { name: "Done", exact: true }).click();
  await saved(builder);
  // Published as version 1; the host holds the class program with its block and sessions.
  await builder.getByTestId("publish").first().click();
  await expect(builder.getByTestId("builder-said")).toHaveText("Published as version 1");
  const made = await op<{ items: { id: string; values: Record<string, unknown> }[] }>(
    page.request,
    "record.list",
    { object: "programs.program", filter: { field: "title", op: "eq", value: title } },
  );
  type Held = { blocks: { items: unknown[] }[]; warmup?: { saved?: string } };
  const program = made.items[0] as {
    values: { kind: string; layout: { weeks: { sessions: Held[] }[] } };
  };
  expect(program.values.kind).toBe("class");
  expect(program.values.layout.weeks).toHaveLength(1);
  const [first, second] = program.values.layout.weeks[0]?.sessions ?? [];
  expect(second?.blocks).toEqual([]);
  expect(first?.blocks[0]?.items[0]).toMatchObject({ exercises: [{ exercise: bank.row }] });
  // The warm-up is the saved one, by reference.
  expect(first?.warmup?.saved).toEqual(expect.any(String));
});

// On a phone the session is read down the page: a long warm-up wraps inside the screen and is
// never cut at its edge (the sheet, 2026-12-12). Layout only a browser can measure, so it is here.
test("a coach reads a long warm-up on a phone", { tag: "@phone" }, async ({ page }) => {
  await setUp(page);
  // Long enough to need a second line at a desk's width too, so the check holds at both.
  const warmup =
    "Wrist prep, 2 × 10 scapula push-ups, 2 × 10 band dislocates, then easy hangs from the bar, " +
    "cat and cow on all fours, a slow walk-out to a plank and back, and ten deep squats";
  const program = await op<{ id: string }>(page.request, "record.create", {
    object: "programs.program",
    values: {
      title: unique("Phone "),
      kind: "client",
      layout: {
        weeks: [
          { sessions: [{ name: "Session 1", day: 1, warmup: { text: warmup }, blocks: [] }] },
        ],
      },
    },
  });
  await page.goto(block("programs-builder", "ProgramEditor", { programId: program.id }));
  const words = page
    .getByTestId("program-builder")
    .getByRole("button", { name: warmup })
    .filter({ visible: true });
  await expect(words).toBeVisible();
  const box = await words.boundingBox();
  const width = page.viewportSize()?.width ?? 0;
  // All of it is inside the screen, on more than one line.
  expect(box && box.x >= 0 && box.x + box.width <= width).toBe(true);
  expect(box?.height ?? 0).toBeGreaterThan(30);
});

// Stage 79 step 12 (ADR 1001): a coach (the coach role, nothing else) builds a program for a
// client they look after in the admin's Programs, and adds to the exercise bank. The host decides
// what they may do and the screens offer only that (U3): no draft or import, no editing the bank,
// no other coach's program or class program in their list, and no call of theirs is refused.
test("a coach builds a program for their client, publishes and assigns it, and adds to the bank", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(180_000);
  const bank = await setUp(page);
  const rowName = (
    await op<{ values: { name: string } }>(page.request, "record.get", {
      object: "programs.exercise",
      id: bank.row,
    })
  ).values.name;
  const clientName = unique("Client ");
  const client = await op<{ id: string }>(page.request, "person.create", { givenName: clientName });
  const coach = await staffAccount(browser, page, baseURL ?? "", unique("Coach "), {
    packRole: "programs.staffmember",
  });
  // The client is the coach's: an assignment of a program naming the coach.
  const first = await op<{ id: string }>(page.request, "record.create", {
    object: "programs.program",
    values: {
      title: unique("Starter "),
      kind: "client",
      layout: { weeks: [{ sessions: [] }] },
    },
  });
  await op(page.request, "record.publish", { object: "programs.program", id: first.id });
  const assigned = await op<{ assignmentId: string }>(page.request, "x.programs.assign", {
    programId: first.id,
    personId: client.id,
    startDate: "2028-01-03",
  });
  await op(page.request, "record.update", {
    object: "programs.assignment",
    id: assigned.assignmentId,
    values: { coach: coach.id },
  });
  const classTitle = unique("Class block ");
  await op(page.request, "record.create", {
    object: "programs.program",
    values: { title: classTitle, kind: "class", layout: { weeks: [{ sessions: [] }] } },
  });
  try {
    const watch = watchRefusals(coach.page);
    await open(coach.page, "/");
    // Programs is in their menu, holding the programs and the bank.
    await openPlace(coach.page, "programs");
    await expect(placeTabs(coach.page)).toHaveText(["Programs", "Exercise bank"]);

    // The bank: they open an exercise to read it but edit none, and add an exercise.
    await openPlace(coach.page, "programs", "Exercise bank");
    const bankScreen = coach.page.getByTestId("exercise-bank");
    await bankScreen.getByTestId(`exercise-${bank.row}`).click();
    const opened = coach.page.getByRole("dialog");
    await expect(opened.getByRole("heading", { name: rowName })).toBeVisible();
    await expect(opened.getByRole("button", { name: "Edit" })).toHaveCount(0);
    await opened.getByRole("button", { name: "Cancel" }).click();
    await bankScreen.getByRole("button", { name: "Add exercise" }).click();
    const added = unique("Wall walk ");
    await bankScreen.getByLabel("Name").fill(added);
    await bankScreen.getByRole("button", { name: "Save" }).click();
    // The row draws its name at each width (ProgramLine and its phone design), one shown.
    // It has no training type yet, so it is listed under "No type" too (stage 93 step 1).
    await expect(bankScreen.getByText(added).filter({ visible: true }).first()).toBeVisible();

    // The builder: their client's program is listed, a class program is not; no draft or import.
    await openPlace(coach.page, "programs", "Programs");
    const programs = coach.page.getByTestId("program-list");
    await expect(programs).toContainText("Starter");
    await expect(programs).not.toContainText(classTitle);
    // One press on a program opens it in the builder, and Programs goes back to the list.
    await programs.getByTestId(`program-${first.id}`).filter({ visible: true }).click();
    await expect(coach.page.getByTestId("program-builder")).toBeVisible();
    await openPlace(coach.page, "programs", "Programs");
    await expect(coach.page.getByRole("button", { name: "Draft from the bank" })).toHaveCount(0);
    await expect(coach.page.getByRole("button", { name: "Import" })).toHaveCount(0);
    // A new program for their client, started on its page, built, published and assigned.
    await programs.getByRole("button", { name: "New program" }).first().click();
    await startProgram(coach.page, clientName, unique("Theirs "), false);
    const builder = coach.page.getByTestId("program-builder");
    await expect(builder).toBeVisible();
    await addExercise(coach.page, builder, rowName);
    await saved(builder);
    await publishAndAssign(coach.page, builder, clientName);
    await expect(builder.getByTestId("builder-said")).toContainText(
      "Assigned version 1: 1 session",
    );
    await watch.settled();
    expect(watch.refused).toEqual([]);
  } finally {
    await coach.context.close();
  }
});

test("a client signs in, logs a session and corrects it in their history", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(240_000);
  const bank = await setUp(page);
  const email = `${unique("member")}@members.test`.toLowerCase();
  const person = await op<{ id: string }>(page.request, "person.create", {
    givenName: unique("Member "),
    emails: [{ email }],
  });
  const program = await op<{ id: string }>(page.request, "record.create", {
    object: "programs.program",
    values: {
      title: unique("Today "),
      kind: "client",
      layout: {
        weeks: [
          {
            sessions: [
              {
                name: "Press",
                day: 1,
                blocks: [
                  {
                    label: "A",
                    items: [
                      {
                        kind: "all",
                        label: "A1",
                        exercises: [
                          {
                            exercise: bank.row,
                            sets: [{ kind: "reps", reps: 8, load: 20, rest: 5 }],
                          },
                        ],
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    },
  });
  await op(page.request, "record.publish", { object: "programs.program", id: program.id });
  await op(page.request, "x.programs.assign", {
    programId: program.id,
    personId: person.id,
    startDate: "2028-02-07",
  });

  // The default policy: an ordinary outbound send waits for a person.
  await op(page.request, "policy.update", { preset: "balanced" });
  // The org's outbox sends customers their codes; members of this gym sign up with them.
  const outbox = fakeAddress("codes");
  await openIntegrations(page);
  const connection = await connectFake(page, outbox, "org");
  await addFakeResource(page, connection, "Outbox", outbox);
  await op(page.request, "customer.settings.update", {
    signup: "open",
    emailConnectionId: await connectionId(connection),
  });
  try {
    // A code that would wait for review is never sent (ADR 0456): the admin lets the host's
    // sign-in mail go out without review on Settings → Users, as staff-invite.spec.ts does.
    await open(page, "/settings/users");
    const signInMail = page.getByTestId("sign-in-mail");
    await expect(signInMail).toContainText("Send sign-in codes");
    if ((await signInMail.getAttribute("data-ready")) !== "true") {
      await signInMail.getByRole("switch").click();
      await page
        .getByRole("alertdialog")
        .getByRole("button", { name: "Send without review" })
        .click();
    }
    await expect(signInMail).toHaveAttribute("data-ready", "true");
    await memberLogsTheirSession(page, browser, baseURL ?? "", email, outbox, person.id);
  } finally {
    // Leave sign-in mail reviewed again, and sign-up by invite, for the other specs.
    await op(page.request, "outbound.setAutoApprove", { tag: "fake.signin", enabled: false }).catch(
      () => undefined,
    );
    await op(page.request, "customer.settings.update", { signup: "invite_only" }).catch(
      () => undefined,
    );
  }
});

async function memberLogsTheirSession(
  page: Page,
  browser: import("@playwright/test").Browser,
  baseURL: string,
  email: string,
  outbox: string,
  personId: string,
): Promise<void> {
  // The member, in a browser of their own, asks for a code and signs in with it.
  const member = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  const origin = new URL(baseURL ?? "").origin;
  const asked = await member.request.post("/api/customer-auth/email-otp/send-verification-otp", {
    data: { email, type: "sign-in" },
    headers: { origin },
    timeout: 60_000,
  });
  expect(asked.status(), await asked.text()).toBe(200);
  // The code goes straight out, as the host's sign-in mail.
  let code: string | undefined;
  await expect
    .poll(
      async () => {
        const mail = (await sentMail(page.request, outbox)).filter((m) => m.to.includes(email));
        code = /\b(\d{6})\b/.exec(mail.at(-1)?.text ?? "")?.[1];
        return code;
      },
      { timeout: 30_000 },
    )
    .toMatch(/^\d{6}$/);
  const signedIn = await member.request.post("/api/customer-auth/sign-in/email-otp", {
    data: { email, otp: code },
    headers: { origin },
    timeout: 60_000,
  });
  expect(signedIn.status(), await signedIn.text()).toBe(200);

  // Their day, in the today block: the session, a set logged with one tap on its tick (the reps
  // typed, the load suggested from the target, effort tapped), the rest timer, finished.
  const memberPage = await member.newPage();
  await memberPage.goto(block("programs-today", "Today", { date: "2028-02-07" }));
  await memberPage.getByRole("button", { name: "Press" }).click();
  const view = memberPage.getByTestId("session-view");
  await expect(view).toBeVisible();
  await expect(view.getByTestId("progress")).toContainText("0 of 1 sets");
  const set = view.getByTestId("set-row").first();
  await expect(set.getByLabel("Set 1 load")).toHaveAttribute("placeholder", "20");
  await set.getByRole("button", { name: "Set 1 effort" }).click();
  // The efforts are a toggle group that takes one: each is a radio.
  await set.getByRole("radio", { name: "8.5", exact: true }).click();
  // Typed and ticked straight away, with the field still focused.
  await set.getByLabel("Set 1 reps done").fill("7");
  await set.getByRole("button", { name: "Set 1 done" }).click();
  await expect(view.getByRole("timer")).toBeVisible();
  await expect(view.getByTestId("progress")).toContainText("1 of 1 sets");
  // The exercise folds away once its last set is ticked; opened again, the set is done.
  await view.getByTestId("exercise-folded").click();
  await expect(view.getByTestId("set-row").first()).toHaveAttribute("data-done", "true");
  await view.getByRole("button", { name: "Finish session" }).click();
  await expect(view.getByRole("button", { name: "Done" })).toBeVisible();

  // Looking back, in the history block: the session with its sets done, opened set by set, and
  // the logged set corrected (the host's logUpdate: what was done, never the target).
  await memberPage.goto(block("programs-history", "SessionHistory", { until: "2028-02-07" }));
  const history = memberPage.getByTestId("session-history");
  const past = history.getByTestId("past-session").first();
  await expect(past.getByTestId("sets-done")).toHaveText("1 of 1 sets");
  // Its date as a reader sees it (the display helper's "8 Feb 2028"), not the stored 2028-02-08.
  await expect(past.getByRole("button", { name: /Press/ })).toContainText(
    /\d{1,2} [A-Z][a-z]{2} \d{4}/,
  );
  await expect(past).not.toContainText(/\d{4}-\d{2}-\d{2}/);
  await past.getByRole("button", { name: /Press/ }).click();
  const pastSet = past.getByTestId("past-set").first();
  await expect(pastSet.getByTestId("past-set-done")).toHaveText("7 reps @ 20 kg · RPE 8.5");
  await pastSet.getByRole("button", { name: "Correct" }).click();
  await pastSet.getByLabel("Set 1 reps done").fill("6");
  await pastSet.getByRole("button", { name: "Save" }).click();
  await expect(pastSet.getByTestId("past-set-done")).toHaveText("6 reps @ 20 kg · RPE 8.5");
  await member.close();

  const logged = await op<{ items: { values: Record<string, unknown> }[] }>(
    page.request,
    "record.list",
    {
      object: "programs.log",
      filter: { field: "person", op: "eq", value: personId },
    },
  );
  expect(logged.items.map((l) => l.values)).toEqual([
    expect.objectContaining({
      actualReps: 6,
      actualLoad: 20,
      rpe: 8.5,
      targetReps: 8,
      recordedAs: "self",
    }),
  ]);
}

// UI rules U4, U5, U17 and U18: an exercise's equipment (more than seven options) is a search box
// with chips, and an admin adds a piece the list lacks from the picker itself, without Settings.
// A failed add keeps what was typed and says why; a member is told who can add one.
test("an admin adds a piece of equipment while editing an exercise", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(120_000);
  const bank = await setUp(page);
  const piece = unique("Sandbag ");
  type Editable = {
    field: string;
    edited: boolean;
    options: { value: string; label: string }[];
  };
  const before = (
    await op<{ items: Editable[] }>(page.request, "fieldOptions.list", {
      object: "programs.exercise",
    })
  ).items.find((f) => f.field === "equipment");
  expect(before?.options.length).toBeGreaterThan(7);
  try {
    await open(page, `/x/programs.exercise/${bank.row}`);
    const card = page.getByTestId("record-fields");
    await card.getByRole("button", { name: "Edit Details" }).click();
    await expect(card.getByRole("checkbox", { name: "Rings" })).toHaveCount(0);
    await card.getByRole("combobox", { name: /equipment/i }).click();
    await page.getByRole("combobox", { name: "Search equipment" }).fill("ring");
    await page.getByRole("option", { name: "Rings", exact: true }).click();
    const search = page.getByRole("combobox", { name: "Search equipment" });

    // A failed add: the search stays open with what was typed, and says why.
    const refuse = async (route: Route) =>
      (route.request().postData() ?? "").includes("fieldOptions.add")
        ? route.fulfill({ status: 500, body: "refused for the test" })
        : route.fallback();
    await page.route("**/_serverFn/**", refuse);
    await search.fill(piece);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("alert").filter({ hasText: /./ })).toBeVisible();
    await expect(search).toHaveValue(piece);
    await page.unroute("**/_serverFn/**", refuse);

    await search.fill(piece);
    await expect(page.getByRole("option", { name: `Add “${piece}” to Equipment` })).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(page.getByText(`Added “${piece}” to Equipment`)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("combobox", { name: "Search equipment" })).toBeHidden();
    // The host appended it to the list as it was: nothing else changed.
    const after = (
      await op<{ items: Editable[] }>(page.request, "fieldOptions.list", {
        object: "programs.exercise",
      })
    ).items.find((f) => f.field === "equipment");
    expect(after?.options.map((o) => [o.value, o.label])).toEqual([
      ...(before?.options ?? []).map((o) => [o.value, o.label]),
      [expect.stringMatching(/^sandbag/), piece],
    ]);
    await expect(card.getByRole("button", { name: "Remove Rings" })).toBeVisible();
    await expect(card.getByRole("button", { name: `Remove ${piece}` })).toBeVisible();
    await card.getByRole("button", { name: "Save" }).click();
    await expect(card).toContainText(piece);

    // The save is done when the host holds it (the card shows the edit before then).
    await expect
      .poll(
        async () =>
          (
            await op<{ values: { equipment: string[] | null } }>(page.request, "record.get", {
              object: "programs.exercise",
              id: bank.row,
            })
          ).values.equipment,
      )
      .toEqual(["rings", expect.stringMatching(/^sandbag/)]);
    // The card names the new piece by its label, not its value.
    await expect(card.getByText(piece, { exact: true })).toBeVisible();

    // A short list (joints and regions, seven) has an Add button for the admin.
    await card.getByRole("button", { name: "Edit Details" }).click();
    await card.getByRole("button", { name: "Add to Joints and regions" }).click();
    await page.getByRole("combobox", { name: "Search joints and regions" }).fill("Neck");
    await expect(
      page.getByRole("option", { name: "Add “Neck” to Joints and regions" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await card.getByRole("button", { name: "Cancel" }).click();

    // A member picks but cannot add, and is told who can.
    const member = await staffAccount(browser, page, baseURL as string, unique("Coach "));
    await open(member.page, `/x/programs.exercise/${bank.row}`);
    const theirs = member.page.getByTestId("record-fields");
    await theirs.getByRole("button", { name: "Edit Details" }).click();
    await expect(theirs.getByRole("button", { name: "Add to Joints and regions" })).toHaveCount(0);
    await theirs.getByRole("combobox", { name: /equipment/i }).click();
    await member.page.getByRole("combobox", { name: "Search equipment" }).fill("Foam roller");
    await expect(
      member.page.getByText("No matches. An admin can add it to Equipment."),
    ).toBeVisible();
    await expect(member.page.getByRole("option", { name: /^Add “/ })).toHaveCount(0);
    await member.context.close();
  } finally {
    if (before) {
      await op(page.request, "fieldOptions.update", {
        object: "programs.exercise",
        field: "equipment",
        options: before.edited
          ? before.options.map(({ value, label }) => ({ value, label }))
          : null,
      });
    }
  }
});
