// Stage 101 end to end, one test per journey: a coach adds a client with the days they train,
// starts their program from the client's panel, writes it in the builder every program has (no
// Publish: a save reaches the client's sessions), sees what the client did beside the plan, and
// lines up the next program and takes it back. The screens are the pack's own web blocks, mounted
// where they sit (`/blocks`, development only).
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

type Row = { id: string; values: Record<string, unknown> };
type Clients = {
  clients: {
    id: string;
    name: string;
    people: { id: string }[];
    days: number[];
    now: { programId: string; title: string } | null;
    next: { programId: string }[];
  }[];
};

test("a coach adds a client, writes their program and lines up the next one", async ({ page }) => {
  test.setTimeout(150_000);
  const first = unique("Nina");
  const last = "Okafor";
  const name = `${first} ${last}`;
  const rowName = unique("Row ");
  const row = await op<Row>(page.request, "record.create", {
    object: "programs.exercise",
    values: { name: rowName, measure: "reps" },
  });

  // --- Clients: a new client, by first name (required) and last name (optional) ---
  await page.goto(block("programs-builder", "ClientsScreen"));
  const screen = byName(page, "part:programs.clients");
  await expect(screen.getByRole("heading", { name: "Clients" })).toBeVisible({ timeout: 30_000 });
  await screen.getByRole("button", { name: "Add client" }).click();
  const dialog = byName(page, "part:programs.clients.add");
  // Only an optional field is marked, and the button is never held back: pressed with no first
  // name, the field says what it needs (ADR 1317).
  await expect(dialog.getByText("(optional)")).toHaveCount(2);
  const add = dialog.getByRole("button", { name: "Add client" });
  await add.click();
  await expect(dialog.getByText("Add a first name")).toBeVisible();
  await dialog.getByLabel(/First name/).fill(first);
  await dialog.getByLabel(/Last name/).fill(last);
  await dialog.getByLabel("Monday").click();
  await dialog.getByLabel("Thursday").click();
  await add.click();
  await expect(dialog).toBeHidden();

  // The client is in the list with their days, and their panel is open.
  const line = byName(screen, "row:programs.client").filter({ hasText: name });
  await expect(line).toContainText("Mon, Thu");
  await expect(line).toContainText("No program");
  const panel = byName(page, "part:programs.client.panel");
  await expect(panel).toBeVisible();

  // --- Their first program, named in the box and started this week ---
  const title = unique("Strength ");
  await panel.getByRole("button", { name: "Add program" }).click();
  await page.getByPlaceholder(`Next program for ${name}`).fill(title);
  await page.keyboard.press("Enter");
  const now = byName(panel, "part:programs.client.program").filter({ hasText: title });
  await expect(now).toContainText("Now, week 1 of 6", { timeout: 20_000 });
  await expect(line).toContainText(title);

  const list = await op<Clients>(page.request, "x.programs.clients", {});
  const client = list.clients.find((c) => c.name === name);
  expect(client?.days).toEqual([1, 4]);
  const programId = client?.now?.programId ?? "";
  const personId = client?.people[0]?.id ?? "";
  const sessions = async () =>
    (
      await op<{ items: Row[] }>(page.request, "record.list", {
        object: "programs.session",
        filter: {
          and: [
            { field: "person", op: "eq", value: personId },
            { field: "program", op: "eq", value: programId },
          ],
        },
        sort: { field: "number", direction: "asc" },
        limit: 50,
      })
    ).items;
  // Six weeks, two sessions a week, on their days.
  expect(await sessions()).toHaveLength(12);

  // --- The builder: their days on the tabs, no Publish, and a save reaches their sessions ---
  await now.getByRole("button", { name: `Edit ${title}` }).click();
  const builder = page.getByTestId("program-builder");
  await expect(builder).toBeVisible({ timeout: 30_000 });
  await expect(builder.getByRole("link", { name: "Clients" })).toBeVisible();
  await expect(builder.getByRole("button", { name: "Publish" })).toHaveCount(0);
  const pills = builder.getByTestId("session-pill");
  await expect(pills).toHaveCount(2);
  await expect(pills.nth(0)).toContainText("Mon");
  await expect(pills.nth(1)).toContainText("Thu");
  // A session is named on its tab by a double-click.
  await pills.nth(0).dblclick();
  await page.keyboard.type("Chest and shoulders");
  await page.keyboard.press("Enter");
  await expect(pills.nth(0)).toContainText("Chest and shoulders");
  await saved(builder);
  await expect
    .poll(async () => (await sessions())[0]?.values.name, { timeout: 20_000 })
    .toBe("Chest and shoulders");

  // An exercise written by another hand (the working copy) reaches the sessions too, in kilograms.
  const program = await op<Row>(page.request, "record.get", {
    object: "programs.program",
    id: programId,
  });
  const layout = program.values.layout as {
    weeks: { sessions: { name?: string; blocks: unknown[] }[] }[];
  };
  const one = layout.weeks[0]?.sessions[0];
  if (one)
    one.blocks = [
      {
        label: "A",
        name: "Strength",
        items: [
          {
            kind: "all",
            label: "A1",
            exercises: [
              {
                exercise: row.id,
                sets: [
                  { kind: "reps", reps: 8, load: 40 },
                  { kind: "reps", reps: 8, load: 40 },
                ],
              },
            ],
          },
        ],
      },
    ];
  await op(page.request, "record.update", {
    object: "programs.program",
    id: programId,
    values: { layout },
  });
  await op(page.request, "x.programs.clientRefresh", { programId });
  // The client does it heavier than planned: the coach reads it beside the plan.
  const firstSession = (await sessions())[0];
  for (const setNumber of [1, 2]) {
    await op(page.request, "x.programs.logAdd", {
      sessionId: firstSession?.id,
      personId,
      item: "A1",
      setNumber,
      actual: { reps: 8, load: 42.5 },
    });
  }
  await op(page.request, "x.programs.sessionComplete", {
    sessionId: firstSession?.id,
    personId,
    state: "done",
  });
  await page.reload();
  await expect(screen.getByRole("heading", { name: "Clients" })).toBeVisible({ timeout: 30_000 });
  await line.click();
  // The session that was done is in the panel; it opens the builder on it.
  await panel.getByRole("button", { name: "Open Chest and shoulders, week 1" }).click();
  await expect(builder).toBeVisible({ timeout: 30_000 });
  await expect(builder.getByTestId("class-card").first()).toContainText("Weight (kg)");
  await expect(byName(builder, "part:programs.card.did")).toHaveText("Did 2 × 8 @ 42.5 kg");
  await expect(byName(builder, "part:programs.client.status")).toContainText("Done");

  // --- Back in Clients: the next program lined up after this one, and taken back ---
  await builder.getByRole("link", { name: "Clients" }).click();
  await line.click();
  const nextTitle = unique("Peak ");
  await panel.getByRole("button", { name: "Next program" }).click();
  await page.getByPlaceholder(`Next program for ${name}`).fill(nextTitle);
  await page.keyboard.press("Enter");
  const next = byName(panel, "part:programs.client.program").filter({ hasText: nextTitle });
  await expect(next).toContainText("Next, starts", { timeout: 20_000 });
  const toast = byName(page, "part:programs.clients.toast");
  await expect(toast).toContainText(`${nextTitle} starts`);
  await toast.getByRole("button", { name: "Undo" }).click();
  await expect(next).toHaveCount(0, { timeout: 20_000 });
  const after = await op<Clients>(page.request, "x.programs.clients", {});
  expect(after.clients.find((c) => c.name === name)?.next).toEqual([]);
});

// Stage 172: a coach has no Person page, so a client's tests, scans and goals open from the list of
// clients. A lower time is the best, and a result deleted by mistake comes back.
test("a coach adds a client's test results from the list of clients", async ({ page }) => {
  test.setTimeout(120_000);
  const row = unique("2 km row ");
  await op(page.request, "record.create", {
    object: "programs.test",
    values: { name: row, measure: "time", better: "lower", againEvery: 12 },
  });
  const first = unique("Priya");
  await page.goto(block("programs-builder", "ClientsScreen"));
  const screen = byName(page, "part:programs.clients");
  await screen.getByRole("button", { name: "Add client" }).click({ timeout: 30_000 });
  const dialog = byName(page, "part:programs.clients.add");
  await dialog.getByLabel(/First name/).fill(first);
  await dialog.getByRole("button", { name: "Add client" }).click();
  await expect(dialog).toBeHidden();
  await byName(page, "part:programs.client.panel")
    .getByRole("button", { name: `See ${first}’s progress` })
    .click();

  const progress = byName(page, "part:programs.client.progress");
  const tests = progress.getByTestId("tests");
  const line = tests.getByRole("row").filter({ hasText: row });
  await expect(line).toContainText("No result yet", { timeout: 30_000 });
  const addResult = async (time: string, day: string) => {
    await line.getByRole("button", { name: "Add a result" }).click();
    const form = page.getByRole("dialog");
    await form.getByLabel("Time").fill(time);
    await form.getByLabel("Day").fill(day);
    await form.getByRole("button", { name: "Save" }).click();
    await expect(form).toBeHidden();
  };
  await addResult("8:42", "2026-01-12");
  await expect(line).toContainText("8:42");
  await addResult("8:50", "2026-04-13");
  // The latest is slower: the best stays the faster one.
  await expect(line.getByRole("cell").nth(1)).toContainText("8:50");
  await expect(line.getByRole("cell").nth(2)).toHaveText("8:42");

  await line.getByRole("button", { name: `Results, ${row}` }).click();
  const results = tests.getByRole("region", { name: row });
  await expect(results.getByRole("listitem")).toHaveCount(2);
  await results
    .getByRole("button", { name: /^Change result/ })
    .first()
    .click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete result" }).click();
  await expect(tests.getByRole("status")).toContainText("Result deleted");
  await expect(results.getByRole("listitem")).toHaveCount(1);
  await tests.getByRole("button", { name: "Undo" }).click();
  await expect(results.getByRole("listitem")).toHaveCount(2);

  // Body scans are off until a gym turns them on.
  await expect(progress.getByText("Body scans", { exact: true })).toHaveCount(0);
  await progress
    .getByRole("link", { name: "Clients" })
    .or(progress.getByRole("button", { name: "Clients" }))
    .click();
  await expect(screen).toBeVisible();
});
