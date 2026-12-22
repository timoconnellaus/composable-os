// Stage 101 end to end: a coach makes an online program's sales page from its panel on Online,
// writes its words with the page beside them, picks a session to try, then sells the program on
// its own at a price. The course that sells it is written from the program. Buying it on the
// course's page is the Courses journey (courses.spec.ts). The screen is the pack's own web block,
// mounted where it sits (`/blocks`, development only).
import { type APIRequestContext, expect, test } from "@playwright/test";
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

type Row = { id: string; values: Record<string, unknown> };

test("a coach makes an online program's sales page and sells it on its own", async ({ page }) => {
  test.setTimeout(150_000);
  const title = unique("First pull-up ");
  const exercise = await op<{ id: string }>(page.request, "record.create", {
    object: "programs.exercise",
    values: { name: unique("Ring row "), measure: "reps" },
  });
  const program = await op<{ id: string }>(page.request, "record.create", {
    object: "programs.program",
    values: {
      title,
      kind: "course",
      sessionsPerWeek: 2,
      layout: {
        weeks: [
          {
            sessions: [1, 2].map((n) => ({
              name: n === 1 ? "Pull" : "Hang",
              blocks: [
                {
                  label: "A",
                  items: [
                    {
                      kind: "all",
                      label: "A1",
                      exercises: [
                        {
                          exercise: exercise.id,
                          sets: [
                            { kind: "reps", reps: 8 },
                            { kind: "reps", reps: 8 },
                          ],
                        },
                      ],
                    },
                  ],
                },
              ],
            })),
          },
        ],
      },
    },
  });
  await op(page.request, "record.publish", { object: "programs.program", id: program.id });

  // --- Online: the program's panel says it is not offered, and makes its page ---
  await page.goto(block("programs-builder", "OnlineScreen"));
  const screen = byName(page, "part:programs.online");
  await expect(screen.getByRole("heading", { name: "Online" })).toBeVisible({ timeout: 30_000 });
  const line = byName(screen, "row:programs.online").filter({ hasText: title });
  await expect(line).toContainText("Not offered yet");
  await line.click();
  const offered = byName(page, "part:programs.online.offered");
  await expect(offered).toContainText("Not offered yet");
  await offered.getByRole("button", { name: "Make the sales page" }).click();

  // --- The Sales page: the words on one side, the page as a visitor reads it on the other ---
  const sales = byName(page, "part:programs.sales");
  await expect(sales.getByRole("heading", { name: "Sales page" })).toBeVisible({ timeout: 30_000 });
  const visitor = byName(sales, "part:programs.sales.page");
  await expect(visitor.getByRole("heading", { name: title })).toBeVisible();
  // Nothing written and nobody has reviewed it: no heading for either.
  await expect(visitor).not.toContainText("Reviews");
  await expect(visitor).not.toContainText("Who it's for");
  await sales.getByLabel(/Summary/).fill("From hanging to your first strict pull-up");
  await sales.getByLabel(/Who it's for/).fill("Anyone who can hang for ten seconds");
  await sales.getByLabel(/By the end/).fill("One strict pull-up\nA 45 second hang");
  await expect(visitor).toContainText("From hanging to your first strict pull-up");
  await expect(visitor).toContainText("Anyone who can hang for ten seconds");
  await expect(visitor).toContainText("A 45 second hang");
  await sales.getByRole("combobox", { name: /Session to try/ }).click();
  await page.getByRole("option", { name: /Pull/ }).click();
  await expect(visitor).toContainText("Try a session");
  await sales.getByRole("button", { name: "Done" }).click();

  // --- Back on Online: offered with memberships, then sold on its own at a price ---
  await expect(offered).toContainText("Included with memberships", { timeout: 30_000 });
  await expect(offered.getByRole("button", { name: "Sales page" })).toBeVisible();
  const course = async () =>
    (
      await op<{ items: Row[] }>(page.request, "record.list", {
        object: "courses.course",
        filter: { field: "title", op: "eq", value: title },
      })
    ).items[0];
  // The course is the program's: a lesson a session, the one to try with what it holds.
  const made = await course();
  if (!made) throw new Error("the program has no course");
  expect(made.values).toMatchObject({
    summary: "From hanging to your first strict pull-up",
    whoFor: "Anyone who can hang for ten seconds",
    publishState: "published",
  });
  const lessons = (
    made.values.outline as { sections: { lessons: Record<string, unknown>[] }[] }
  ).sections.flatMap((s) => s.lessons);
  expect(lessons.map((l) => [l.kind, l.title, l.program, l.preview ?? false])).toEqual([
    ["session", "Pull", program.id, true],
    ["session", "Hang", program.id, false],
  ]);
  expect(String(lessons[0]?.sample)).toContain("2 × 8");
  // Not bought on its own until the gym says so: its sale is closed.
  expect(Date.parse(String(made.values.onSaleUntil))).toBeLessThan(Date.now());

  await offered.getByRole("switch", { name: "Sold on its own" }).click();
  const price = offered.getByLabel("Price");
  await price.fill("89");
  await price.blur();
  await expect
    .poll(async () => (await course())?.values, { timeout: 20_000 })
    .toMatchObject({ price: 89, onSaleUntil: null, publishState: "published" });
  await expect(line).toContainText("Offered");
});

test(
  "a coach writes a sales page on a phone, the words and the page one at a time",
  {
    tag: "@phone",
  },
  async ({ page }, testInfo) => {
    // The words and the page sit side by side on a desktop: that is the journey above.
    test.skip(testInfo.project.name !== "phone", "phone width only");
    test.setTimeout(120_000);
    const title = unique("Handstand at home ");
    const program = await op<{ id: string }>(page.request, "record.create", {
      object: "programs.program",
      values: {
        title,
        kind: "course",
        sessionsPerWeek: 1,
        layout: { weeks: [{ sessions: [{ name: "Wrists", blocks: [] }] }] },
      },
    });
    await op(page.request, "record.publish", { object: "programs.program", id: program.id });

    await page.goto(block("programs-builder", "OnlineScreen"));
    const screen = byName(page, "part:programs.online");
    await expect(screen.getByRole("heading", { name: "Online" })).toBeVisible({ timeout: 30_000 });
    await byName(screen, "row:programs.online").filter({ hasText: title }).click();
    const offered = byName(page, "part:programs.online.offered");
    await offered.getByRole("button", { name: "Make the sales page" }).click();

    const sales = byName(page, "part:programs.sales");
    await expect(sales.getByRole("heading", { name: "Sales page" })).toBeVisible({
      timeout: 30_000,
    });
    const visitor = byName(sales, "part:programs.sales.page");
    // One side at a time: the words first, the page behind "Preview".
    await expect(visitor).toBeHidden();
    await sales.getByLabel(/Summary/).fill("Hold a handstand against the wall");
    await sales.getByRole("radio", { name: "Preview" }).click();
    await expect(visitor).toBeVisible();
    await expect(visitor).toContainText("Hold a handstand against the wall");
    await expect(sales.getByLabel(/Summary/)).toBeHidden();
    // Nothing runs off the side of the screen.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      await page.evaluate(() => window.innerWidth),
    );
    await sales.getByRole("button", { name: "Done" }).click();
    await expect(offered).toContainText("Included with memberships", { timeout: 30_000 });
  },
);
