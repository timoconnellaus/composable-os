// Stage 101 end to end: a coach makes an online program, sets when people start (one date for
// everyone, then so long before a date of each person's), sees who waits for a date, and gives
// one of them their date so they start. The screen is the pack's own web block, mounted where it
// sits (`/blocks`, development only).
import { type APIRequestContext, expect, test } from "@playwright/test";
import { open, unique } from "./helpers.ts";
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

type Row = { id: string; values: Record<string, unknown> };
const addDays = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

test("a coach sets when people start an online program and starts someone who waited", async ({
  page,
}) => {
  test.setTimeout(150_000);
  const title = unique("Strength at home ");
  const today = new Date().toISOString().slice(0, 10);

  // --- Online: a new program, by name, opens in the builder every program has ---
  await page.goto(block("programs-builder", "OnlineScreen"));
  const screen = byName(page, "part:programs.online");
  await expect(screen.getByRole("heading", { name: "Online" })).toBeVisible({ timeout: 30_000 });
  await screen.getByRole("button", { name: "New program" }).click();
  const dialog = byName(page, "part:programs.online.new");
  await dialog.getByLabel(/Program name/).fill(title);
  await dialog.getByRole("button", { name: "New program" }).click();
  const builder = page.getByTestId("program-builder");
  await expect(builder).toBeVisible({ timeout: 30_000 });
  await expect(builder.getByTestId("session-pill")).toHaveCount(3);
  await builder.getByRole("link", { name: "Online" }).click();

  // --- Its row and panel: when people start ---
  const line = byName(screen, "row:programs.online").filter({ hasText: title });
  await expect(line).toContainText("Not published");
  await expect(line).toContainText("The day they get it");
  await line.click();
  const panel = byName(page, "part:programs.online.panel");
  await expect(panel.getByLabel("The day they get it")).toBeChecked();
  await panel.getByLabel("One date for everyone").click();
  await expect(panel.getByLabel(/Start date/)).toHaveValue(today);
  // So long before a date of each person's: the rule reads as a sentence.
  await panel.getByLabel("Before or after a date").click();
  const rule = byName(panel, "part:programs.online.rule");
  const sentence = byName(rule, "part:programs.online.rule.line");
  await expect(sentence).toHaveText("Starts 1 week after they get this program");
  await rule.getByRole("combobox", { name: "Date", exact: true }).click();
  await page.getByRole("option", { name: "a date of their own" }).click();
  await expect(sentence).toHaveText("Starts 1 week after their competition date");
  await rule.getByRole("combobox", { name: "Before or after" }).click();
  await page.getByRole("option", { name: "before" }).click();
  await expect(sentence).toHaveText("Starts 1 week before their competition date");
  await expect(rule.getByLabel(/With fewer than 1 week to go/)).toBeVisible();
  await expect(line).toContainText("1 week before their competition date");

  const read = async () =>
    (
      await op<{ items: Row[] }>(page.request, "record.list", {
        object: "programs.program",
        filter: { field: "title", op: "eq", value: title },
      })
    ).items[0];
  // The panel shows a change at once and saves it behind: wait for the last save to land.
  await expect
    .poll(async () => (await read())?.values, { timeout: 15_000 })
    .toMatchObject({
      starts: "rule",
      startRule: { n: 1, unit: "weeks", side: "before", from: "own", own: "Competition" },
    });
  const program = await read();

  // --- Someone gets it with no competition date: they wait, and start once it is kept ---
  await op(page.request, "record.publish", { object: "programs.program", id: program?.id });
  const first = unique("Dana");
  const person = await op<{ id: string }>(page.request, "person.create", { givenName: first });
  const held = await op<{ sessions: number; waiting: string | null }>(
    page.request,
    "x.programs.assign",
    { programId: program?.id, personId: person.id, startDate: today },
  );
  expect(held).toMatchObject({ sessions: 0, waiting: "own" });
  await page.reload();
  await line.click();
  await expect(panel).toContainText("Waiting for a date");
  const waiting = byName(panel, "part:programs.online.waiting");
  const competition = addDays(today, 30);
  await waiting.getByLabel(`${first}'s date`).fill(competition);
  await expect(waiting).toHaveCount(0, { timeout: 20_000 });
  await expect(panel).toContainText("Start later");
  const theirs = await op<{ items: Row[] }>(page.request, "record.list", {
    object: "programs.assignment",
    filter: {
      and: [
        { field: "person", op: "eq", value: person.id },
        { field: "state", op: "eq", value: "active" },
      ],
    },
  });
  expect(theirs.items.map((a) => a.values.startDate)).toEqual([addDays(competition, -7)]);
});

test("a member keeps the date their online program waits for, and it starts from it", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(240_000);
  const origin = new URL(baseURL ?? "").origin;
  const today = new Date().toISOString().slice(0, 10);
  const title = unique("Peak for the day ");
  const session = { blocks: [] };
  const program = await op<{ id: string }>(page.request, "record.create", {
    object: "programs.program",
    values: {
      title,
      kind: "course",
      sessionsPerWeek: 2,
      startLevel: "first",
      starts: "rule",
      startRule: { n: 1, unit: "weeks", side: "before", from: "own", own: "Competition" },
      layout: { weeks: [{ sessions: [session, session] }] },
    },
  });
  await op(page.request, "record.publish", { object: "programs.program", id: program.id });
  const email = `${unique("member")}@members.test`.toLowerCase();
  const person = await op<{ id: string }>(page.request, "person.create", {
    givenName: unique("Member "),
    emails: [{ email }],
  });
  const held = await op<{ waiting?: string | null }>(page.request, "x.programs.assign", {
    programId: program.id,
    personId: person.id,
    startDate: today,
  });
  expect(held.waiting).toBe("own");

  // The org's outbox sends members their codes.
  const outbox = fakeAddress("codes");
  await openIntegrations(page);
  const connection = await connectFake(page, outbox, "org");
  await addFakeResource(page, connection, "Outbox", outbox);
  await op(page.request, "customer.settings.update", {
    signup: "open",
    emailConnectionId: await connectionId(connection),
  });
  try {
    await open(page, "/settings/users");
    const signInMail = page.getByTestId("sign-in-mail");
    if ((await signInMail.getAttribute("data-ready")) !== "true") {
      await signInMail.getByRole("switch").click();
      await page
        .getByRole("alertdialog")
        .getByRole("button", { name: "Send without review" })
        .click();
    }
    await expect(signInMail).toHaveAttribute("data-ready", "true");

    // The member, in a browser of their own, signs in with a code.
    const member = await browser.newContext({
      baseURL,
      storageState: { cookies: [], origins: [] },
    });
    const asked = await member.request.post("/api/customer-auth/email-otp/send-verification-otp", {
      data: { email, type: "sign-in" },
      headers: { origin },
      timeout: 60_000,
    });
    expect(asked.status(), await asked.text()).toBe(200);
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

    // Their training: the program asks for the date it counts back from.
    const theirs = await member.newPage();
    await theirs.goto(block("programs-today", "Today"));
    const starts = byName(theirs, "part:programs.starts");
    await expect(starts).toContainText(`Add your competition date to start ${title}`, {
      timeout: 30_000,
    });
    // Saved with no date, the field says what it needs.
    await starts.getByRole("button", { name: "Save date" }).click();
    await expect(starts.getByText("Choose the date")).toBeVisible();
    const competition = addDays(today, 60);
    await starts.getByLabel("Competition date").fill(competition);
    await starts.getByRole("button", { name: "Save date" }).click();

    // The date is theirs, and the program starts a week before it, with no one at the gym.
    await expect
      .poll(
        async () =>
          (
            await op<{ items: Row[] }>(page.request, "record.list", {
              object: "programs.assignment",
              filter: {
                and: [
                  { field: "program", op: "eq", value: program.id },
                  { field: "state", op: "eq", value: "active" },
                ],
              },
            })
          ).items.map((a) => a.values.startDate),
        { timeout: 90_000 },
      )
      .toEqual([addDays(competition, -7)]);
    await theirs.reload();
    await expect(starts).toContainText(`${title} starts`);
    await expect(starts.getByRole("button", { name: "Save date" })).toHaveCount(0);
    await member.close();
  } finally {
    await op(page.request, "outbound.setAutoApprove", { tag: "fake.signin", enabled: false }).catch(
      () => undefined,
    );
    await op(page.request, "customer.settings.update", { signup: "invite_only" }).catch(
      () => undefined,
    );
  }
});
