// TEMPORARY (not committed): pictures of the built sheet for the PR's review.
import { type APIRequestContext, expect, test } from "@playwright/test";
import { unique } from "./helpers.ts";

const OUT = process.env.SHOTS ?? "/tmp";
async function op<T>(request: APIRequestContext, name: string, input: unknown): Promise<T> {
  const response = await request.post(`/api/v1/op/${name}`, {
    data: input,
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  const body = (await response.json()) as { data?: T; error?: unknown };
  expect(response.status(), `${name}: ${JSON.stringify(body).slice(0, 400)}`).toBe(200);
  return body.data as T;
}
const block = (name: string, component: string, props: Record<string, unknown> = {}) =>
  `/blocks?block=${name}&component=${component}&props=${encodeURIComponent(JSON.stringify(props))}`;
const day = (offset: number) => {
  const at = new Date();
  at.setUTCDate(at.getUTCDate() + offset);
  return at.toISOString().slice(0, 10);
};
const monday = (weeksAgo: number) => {
  const at = new Date();
  at.setUTCDate(at.getUTCDate() - ((at.getUTCDay() + 6) % 7) - weeksAgo * 7);
  return at.toISOString().slice(0, 10);
};

test("shots", async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1600, height: 1500 });
  await op(page.request, "extension.install", { id: "programs", shipped: true }).catch(() => undefined);
  const ex = async (name: string, measure: string, equipment: string[] = []) =>
    (await op<{ id: string }>(page.request, "record.create", {
      object: "programs.exercise",
      values: { name, measure, equipment },
    })).id;
  const press = await ex("Overhead press", "weight_reps", ["barbell"]);
  const scap = await ex("Scapula pull-up", "reps", ["bar"]);
  const hollow = await ex("Hollow body hold", "hold");
  const tuck = await ex("Tuck planche", "hold");
  const adv = await ex("Advanced tuck planche", "hold");
  const straddle = await ex("Straddle planche", "hold");
  const arch = await ex("Arch body hold", "hold");
  const pike = await ex("Pike compression lift", "reps");
  const lean = await ex("Planche lean", "hold");
  const bench = await ex("Bench press", "weight_reps", ["barbell"]);
  const row = await ex("Ring row", "reps", ["rings"]);
  const reps = (r: number, more: Record<string, unknown> = {}) => ({ kind: "reps", reps: r, ...more });
  const hold = (s: number, more: Record<string, unknown> = {}) => ({ kind: "hold", seconds: s, ...more });
  const session = (name: string, d: number) => ({
    name,
    day: d,
    warmup: { text: "Wrist prep, 2 × 10 scapula push-ups, 2 × 10 band dislocates" },
    blocks: [
      {
        label: "A",
        name: "Strength",
        items: [
          {
            kind: "all",
            label: "A1",
            exercises: [{ exercise: press, sets: [
              reps(5, { percent: 60, tempo: "3010", rest: 120 }),
              reps(5, { percent: 65, tempo: "3010", rest: 120 }),
              reps(5, { percent: 70, tempo: "3010", rest: 120 }),
              reps(5, { percent: 70, tempo: "3010", rest: 120 }),
            ] }],
            notes: [{ text: "Brace before each rep.", members: true }],
          },
          { kind: "all", label: "A2", exercises: [{ exercise: scap, sets: [reps(8, { rest: 60 }), reps(8, { rest: 60 }), reps(8, { rest: 60 }), reps(8, { rest: 60 })] }] },
        ],
      },
      {
        label: "B",
        name: "Skill",
        items: [
          { kind: "all", label: "B1", exercises: [{ exercise: hollow, sets: [hold(30, { rest: 60 }), hold(30, { rest: 60 }), hold(30, { rest: 60 })] }] },
          {
            kind: "levels",
            label: "B2",
            name: "Planche",
            levels: [
              { mode: "one", level: 1, exercise: { exercise: tuck, sets: Array.from({ length: 5 }, () => hold(10, { rest: 90 })) } },
              { mode: "one", level: 2, exercise: { exercise: adv, sets: Array.from({ length: 5 }, () => hold(8, { rest: 90 })) } },
              { mode: "one", level: 3, exercise: { exercise: straddle, sets: Array.from({ length: 4 }, () => hold(5, { rest: 120 })) } },
            ],
          },
        ],
      },
      {
        label: "C",
        name: "Core circuit",
        rounds: 3,
        roundsText: "3 rounds · rest 1:30 between rounds",
        items: [
          { kind: "all", label: "C1", exercises: [{ exercise: arch, sets: [hold(30)] }] },
          { kind: "all", label: "C2", exercises: [{ exercise: pike, sets: [reps(8)] }] },
          { kind: "all", label: "C3", exercises: [{ exercise: lean, sets: [hold(20)] }] },
        ],
      },
    ],
  });
  const phases = ["Base", "Base", "Base", "Ease off", "Build", "Build", "Peak", "Test"];
  const classType = await op<{ id: string }>(page.request, "record.create", {
    object: "bookings.classtype",
    values: { name: unique("Bodyweight "), order: 1 },
  });
  const classProgram = await op<{ id: string }>(page.request, "record.create", {
    object: "programs.program",
    values: {
      title: "Bodyweight, term 1",
      kind: "class",
      classType: classType.id,
      layout: { weeks: phases.map((label) => ({ label, sessions: [session("Monday", 1), session("Wednesday", 3), session("Friday", 5)] })) },
    },
  });
  await op(page.request, "record.publish", { object: "programs.program", id: classProgram.id });
  await op(page.request, "x.programs.assign", { programId: classProgram.id, classTypeId: classType.id, startDate: monday(-1) });

  // Sam's program, with six weeks of logged training behind it.
  const samName = unique("Sam Lee ");
  const sam = await op<{ id: string }>(page.request, "person.create", { givenName: samName });
  const personSession = (n: number, d: number) => ({
    name: `Session ${n}`,
    day: d,
    warmup: { text: "Wrist prep, 2 × 10 scapula push-ups, 2 × 10 band dislocates" },
    blocks: [
      {
        label: "A",
        name: "Strength",
        items: [
          { kind: "all", label: "A1", exercises: [{ exercise: bench, sets: Array.from({ length: 4 }, () => reps(5, { percent: 75, rest: 120 })) }] },
          { kind: "all", label: "A2", exercises: [{ exercise: row, sets: Array.from({ length: 4 }, () => reps(10, { rest: 60 })) }] },
        ],
      },
    ],
  });
  const earlier = await op<{ id: string }>(page.request, "record.create", {
    object: "programs.program",
    values: {
      title: "Sam, October to December",
      kind: "client",
      person: sam.id,
      layout: { weeks: phases.map((label) => ({ label, sessions: [personSession(1, 1), personSession(2, 3), personSession(3, 5)] })) },
    },
  });
  await op(page.request, "record.publish", { object: "programs.program", id: earlier.id });
  const assigned = await op<{ assignmentId: string }>(page.request, "x.programs.assign", {
    programId: earlier.id,
    personId: sam.id,
    startDate: monday(6),
  });
  const sessions = (
    await op<{ items: { id: string; values: { date: string } }[] }>(page.request, "record.list", {
      object: "programs.session",
      filter: { field: "assignment", op: "eq", value: assigned.assignmentId },
      sort: { field: "date", direction: "asc" },
      limit: 50,
    })
  ).items.filter((s) => s.values.date <= day(0));
  const logs: [number, number, number, number][] = [
    // session index, bench reps, bench load, row reps
    [0, 5, 60, 8], [3, 5, 62.5, 9], [6, 5, 65, 9], [9, 5, 67.5, 10], [12, 3, 72.5, 11], [15, 1, 80, 12],
  ];
  for (const [index, r, load, rowReps] of logs) {
    const s = sessions[Math.min(index, sessions.length - 1)];
    if (!s) continue;
    await op(page.request, "x.programs.logAdd", { sessionId: s.id, item: "A1", setNumber: 1, actual: { reps: r, load } });
    await op(page.request, "x.programs.logAdd", { sessionId: s.id, item: "A2", setNumber: 1, actual: { reps: rowReps } });
  }
  const next = await op<{ id: string }>(page.request, "record.create", {
    object: "programs.program",
    values: {
      title: "Sam, January to March",
      kind: "client",
      person: sam.id,
      layout: { weeks: phases.map((label) => ({ label, sessions: [personSession(1, 1), personSession(2, 3), personSession(3, 5)] })) },
    },
  });

  const shoot = async (name: string) => {
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
  };
  const gym = async () =>
    page.evaluate(() => {
      document.documentElement.dataset.brand = "Gym";
    });

  // The class session.
  await page.goto(`/s/programs/builder?record=${classProgram.id}`);
  const builder = page.getByTestId("program-builder");
  await expect(builder.getByTestId("item").filter({ visible: true }).first()).toBeVisible();
  await gym();
  await builder.getByTestId("item").filter({ visible: true }).first().hover();
  await shoot("built-session-class");
  // Dark.
  await page.evaluate(() => document.documentElement.classList.add("dark"));
  await shoot("built-session-class-dark");
  await page.evaluate(() => document.documentElement.classList.remove("dark"));
  // Adding in place.
  await builder.getByRole("button", { name: "Exercise", exact: true }).filter({ visible: true }).nth(1).click();
  await page.getByLabel("Add an item to block B").filter({ visible: true }).fill("planche");
  await page.waitForTimeout(800);
  await shoot("built-adding-in-place");
  await page.keyboard.press("Escape");

  // One person's session, with where they stand and their history.
  await page.goto(`/s/programs/builder?record=${next.id}`);
  await expect(builder.getByTestId("standing").filter({ visible: true }).first()).toBeVisible();
  await gym();
  await builder.getByTestId("standing").filter({ visible: true }).first().hover();
  await expect(page.getByTestId("standing-history")).toBeVisible();
  await shoot("built-session-person");

  // The new program page, for a class and for one person.
  await page.goto("/s/programs/builder");
  await page.getByTestId("program-list").getByRole("button", { name: "New program" }).first().click();
  const form = page.getByTestId("new-program");
  await gym();
  await form.getByRole("combobox", { name: "Class" }).filter({ visible: true }).click();
  await page.getByRole("option", { name: /^Bodyweight / }).last().click();
  await expect(form).toContainText("A copy of the current program");
  await form.getByRole("combobox", { name: "Make it harder" }).filter({ visible: true }).click();
  await page.getByRole("option", { name: "+2.5% of 1RM, +5 s on holds" }).click();
  await shoot("built-new-program-class");
  await form.getByRole("radio", { name: "One person" }).click();
  await form.getByRole("combobox", { name: /^Person/ }).click();
  await page.getByRole("combobox", { name: "Search person" }).fill(samName.slice(0, 14));
  await page.getByRole("option", { name: samName }).click();
  await form.getByTestId("pick-program").filter({ visible: true }).first().click();
  await shoot("built-new-program-person");
});

test("shots phone", { tag: "@phone" }, async ({ page }) => {
  test.setTimeout(120_000);
  const found = await op<{ items: { id: string }[] }>(page.request, "record.list", {
    object: "programs.program",
    filter: { field: "title", op: "eq", value: "Bodyweight, term 1" },
    sort: { field: "updatedAt", direction: "desc" },
    limit: 1,
  });
  await page.goto(block("programs-builder", "ProgramEditor", { programId: found.items[0]?.id }));
  await expect(page.getByTestId("program-builder").getByTestId("item").filter({ visible: true }).first()).toBeVisible();
  await page.evaluate(() => {
    document.documentElement.dataset.brand = "Gym";
  });
  await page.screenshot({ path: `${OUT}/built-session-class-phone.png`, fullPage: true });
});
