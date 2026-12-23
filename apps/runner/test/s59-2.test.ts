// Stage 59 step 2 (P2 to P4): who oversees a checklist, a move that needs its checklist done, and
// the wording. On a shipped fixture pack shaped like Equipment's maintenance (step 4 builds the
// real one): a visit with a checklist, its assignee who ticks it, `oversees` naming the pack's own
// restricted, grantable permission, `requiredFor: ["done"]` and `onMissed: "missed"`. Rostering
// is installed beside it, so a rosterer who does not oversee is shown to read nothing of a visit's
// run, and a shift's checklist is shown to behave as before.
//
// Clocks: a tool's own calls read the real clock, so the records that are ticked are placed around
// now; the minute cron is run with an explicit clock (as rostering-checklists.test.ts does).

import {
  type ActingUser,
  coreOperations,
  type ExtensionHost,
  type InvocationContext,
  newId,
  refreshSchemaRegistry,
  runChecklistDue,
} from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { beforeAll, describe, expect, it } from "vitest";
import { integrationRuntime } from "../src/integrations/runtime.ts";
import { setPreset } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import { createAdmin, db, host, refusal, run, unique } from "./helpers.ts";
import { packFiles } from "./pack-files.ts";

const PACK = "inspfix";
const VISIT = `${PACK}.visit`;
const OVERSEE = `${PACK}:manage`;
const SHIFT = "rostering.shift";
const DUTY = "rostering.duty";
const ROSTER = "rostering:manage";

// The fixture's tools call the host's checklist operations directly (each a person's own,
// `humanOnly`), and hold no permission of their own: the operations' own rules decide who may.
const RELAYED = ["forRecord", "tick", "complete", "runs", "correct"] as const;
const relayTool = (n: string) => `    ${n}: defineTool({
      description: "Test fixture: calls the host's checklist.${n} from this pack's tool.",
      input: z.object({}).passthrough(),
      output: z.object({}).passthrough(),
      risk: "${n === "forRecord" || n === "runs" ? "read" : "write"}",
      humanOnly: true,
      handler: async (input, ctx) => ({ out: await ctx.ops.call("checklist.${n}", input) }),
    }),`;

const fixtureIndex = `import { defineExtension, defineTool, z } from "@composable-os/sdk";
export default defineExtension({
  id: "${PACK}",
  version: "0.1.0",
  contractVersion: 1,
  label: "Inspections (fixture)",
  description: "Test fixture: a dated visit on a machine that carries a checklist.",
  permissions: {
    operations: [${RELAYED.map((n) => `"checklist.${n}"`).join(", ")}, "record.update"],
    modules: ["ops"],
  },
  grantable: ["${OVERSEE}"],
  restricted: ["${OVERSEE}"],
  grantableLabels: {
    "${OVERSEE}": "Inspections (fixture): oversee every visit's checklist and how it went.",
  },
  objects: {
    visit: {
      label: "Visit",
      plural: "Visits",
      titleField: "title",
      fields: {
        title: { type: "text", label: "Title", required: true },
        assignee: { type: "user", label: "Assignee" },
        startsAt: { type: "datetime", label: "Starts at" },
        dueBy: { type: "datetime", label: "Due by" },
        checklist: { type: "checklist", label: "Checklist" },
        outcome: {
          type: "select",
          label: "Outcome",
          options: [
            { value: "passed", label: "Passed" },
            { value: "failed", label: "Failed" },
          ],
        },
        state: {
          type: "select",
          label: "State",
          options: [
            { value: "due", label: "Due" },
            { value: "done", label: "Done" },
            { value: "missed", label: "Missed" },
            { value: "cancelled", label: "Cancelled" },
          ],
        },
      },
      states: {
        field: "state",
        initial: "due",
        moves: [
          { from: "due", to: "done", by: ["staff"], requires: ["outcome"], final: true },
          { from: "due", to: "missed", by: ["staff", "host"], final: true },
          { from: "due", to: "cancelled", by: ["staff", "host"], final: true },
        ],
      },
      checklists: {
        template: "checklist",
        who: "assignee",
        opens: "startsAt",
        closes: "dueBy",
        live: ["due"],
        oversees: "${OVERSEE}",
        requiredFor: ["done"],
        onMissed: "missed",
      },
    },
  },
  tools: {
${RELAYED.map(relayTool).join("\n")}
    forRecordOpen: defineTool({
      description: "Test fixture: calls the host's checklist.forRecord from a tool open to an assistant.",
      input: z.object({}).passthrough(),
      output: z.object({}).passthrough(),
      risk: "read",
      handler: async (input, ctx) => ({ out: await ctx.ops.call("checklist.forRecord", input) }),
    }),
    overview: defineTool({
      description: "Test fixture: the overseers' own tool, so the pack's grant names one.",
      permission: "${OVERSEE}",
      input: z.object({}),
      output: z.object({}),
      risk: "read",
      handler: async () => ({}),
    }),
    finish: defineTool({
      description: "Test fixture: marks a visit done with its outcome, as a pack's tool would.",
      input: z.object({ id: z.string(), outcome: z.string() }),
      output: z.object({}).passthrough(),
      risk: "write",
      handler: async (input, ctx) => ({
        out: await ctx.ops.call("record.update", {
          object: "${VISIT}",
          id: input.id,
          values: { state: "done", outcome: input.outcome },
        }),
      }),
    }),
  },
});
`;

const files: Record<string, Record<string, string>> = {
  rostering: packFiles("rostering"),
  [PACK]: { "index.ts": fixtureIndex },
};
const OURS = new Set(Object.keys(files));

const shippedHost: ExtensionHost = {
  ...host,
  shipped: async () => [
    ...(await host.shipped()).filter((s) => !OURS.has(s.id)),
    { id: "rostering", version: "0.1.0" },
    { id: PACK, version: "0.1.0" },
  ],
  commitShipped: (id) =>
    files[id]
      ? host.commit({
          id,
          files: files[id] as Record<string, string>,
          message: `Shipped ${id} 0.1.0`,
          author: { name: "Composable OS", email: "release@composableos.dev" },
        })
      : host.commitShipped(id),
};

const integrations = integrationRuntime(env);
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const ZONE = "Australia/Sydney";

let admin: ActingUser;
let installed: unknown;
const staff = (extra: Partial<InvocationContext> = {}): InvocationContext => ({
  actor: "human",
  user: admin,
  origin: { surface: "ui" },
  db,
  integrations,
  extensionHost: shippedHost,
  ...extra,
});
const asUser = (user: ActingUser, extra: Partial<InvocationContext> = {}) =>
  staff({ user, ...extra });
const asAi = (user: ActingUser) =>
  asUser(user, { actor: "assistant", origin: { surface: "assistant" } });
const create = async (object: string, values: Record<string, unknown>, ctx = staff()) =>
  (await run<{ id: string }>("record.create", { object, values }, ctx)).id;
const rule = async (promise: Promise<unknown>) => {
  const e = await refusal(promise);
  const details = (e.details ?? {}) as Record<string, unknown>;
  const inner = (details.details ?? {}) as Record<string, unknown>;
  return String(details.rule ?? inner.rule ?? details.code ?? e.code);
};

/** A staff account with the member role and nothing else. */
async function account(name: string): Promise<ActingUser> {
  const id = newId("user");
  const email = `${unique("staff")}@example.com`;
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_user (id, name, email, email_verified, created_at, updated_at, role) VALUES (?, ?, ?, TRUE, ?, ?, 'member')",
    id,
    name,
    email,
    now,
    now,
  );
  return { id, email, name, role: "member" };
}
/** A member an admin granted `permission` one by one. */
async function granted(name: string, permission: string): Promise<ActingUser> {
  const user = await account(name);
  await run("user.setPermissions", { id: user.id, permissions: [permission] }, staff());
  return user;
}

async function template(steps: { text: string; required?: boolean }[], name = unique("Check ")) {
  return (await run<{ id: string }>("checklist.save", { name, steps }, staff())).id;
}
/** A visit with `checklist` (or none), starting `inMs` from now, an hour long, for `assignee`. */
async function visit(
  checklist: string | null,
  inMs: number,
  assignee: string | null,
  title = unique("Treadmill check "),
) {
  const startsAt = new Date(Date.now() + inMs).toISOString();
  return create(VISIT, {
    title,
    startsAt,
    dueBy: new Date(Date.parse(startsAt) + HOUR).toISOString(),
    ...(assignee ? { assignee } : {}),
    ...(checklist ? { checklist } : {}),
  });
}
/** A Rostering shift of a duty with `checklist`, starting `inMs` from now, an hour long. */
async function shift(checklist: string, inMs: number, person: string) {
  const duty = await create(DUTY, { name: unique("Cleaning "), place: "Floor", checklist });
  const startsAt = new Date(Date.now() + inMs).toISOString();
  return create(SHIFT, {
    duty,
    startsAt,
    endsAt: new Date(Date.parse(startsAt) + HOUR).toISOString(),
    timezone: ZONE,
    staff: person,
  });
}

const cron = (at = new Date()) => runChecklistDue(db, { clock: () => at });
type Tick = { note: string | null; onBehalf: boolean } | null;
type View = {
  run: { id: string; state: string; steps: { text: string; tick: Tick }[] } | null;
  canTick: boolean;
  onBehalf: boolean;
};
const tool = <T>(name: string, input: Record<string, unknown>, ctx: InvocationContext) =>
  run<{ out: T }>(`x.${PACK}.${name}`, input, ctx).then((r) => r.out);
const view = (user: ActingUser, id: string, object = VISIT) =>
  tool<View>("forRecord", { object, id }, asUser(user));
const tick = (user: ActingUser, id: string, step: number, extra: Record<string, unknown> = {}) =>
  tool("tick", { object: VISIT, id, step, state: "done", ...extra }, asUser(user));
const complete = (user: ActingUser, id: string, extra: Record<string, unknown> = {}) =>
  tool("complete", { object: VISIT, id, ...extra }, asUser(user));
const runsOf = (user: ActingUser) => {
  // From yesterday: a visit begun ten minutes ago began yesterday just after midnight.
  const day = (at: number) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(new Date(at));
  return tool<{ runs: { record: string; object: string }[] }>(
    "runs",
    { from: day(Date.now() - 86_400_000), to: day(Date.now()) },
    asUser(user),
  );
};
const stateOf = async (id: string) =>
  (await run<{ values: Record<string, unknown> }>("record.get", { object: VISIT, id }, staff()))
    .values.state;
const runRow = (object: string, record: string) =>
  rawSql.first<{ id: string; state: string }>(
    "SELECT id, state FROM core_checklist_run WHERE object_type = ? AND record_id = ?",
    object,
    record,
  );
const markDone = (id: string, user = admin) =>
  run(
    "record.update",
    { object: VISIT, id, values: { state: "done", outcome: "passed" } },
    asUser(user),
  );

beforeAll(async () => {
  admin = await createAdmin();
  await setPreset("balanced");
  await refreshSchemaRegistry(db.query);
  for (const id of ["rostering", PACK]) {
    try {
      await run("extension.install", { id, shipped: true }, staff());
    } catch (error) {
      installed ??= { id, error: String((error as Error)?.message ?? error) };
    }
  }
  await refreshSchemaRegistry(db.query);
  await run("settings.update", { timezone: ZONE }, staff()).catch(() => undefined);
}, 120_000);

/** Every example starts on a host where the declaring pack installed. */
const ready = () =>
  expect(installed, "a pack declaring oversees, requiredFor and onMissed installs").toBeUndefined();

// --- P2: who oversees -------------------------------------------------------------------------------

describe("who oversees a checklist (P2)", () => {
  it("the assignee and those who oversee read a visit's run; another staff member is answered not found; an AI gets nothing", async () => {
    ready();
    const overseer = await granted(unique("Overseer Ov"), OVERSEE);
    const person = await account(unique("Assignee As"));
    const colleague = await account(unique("Colleague Co"));
    const v = await visit(
      await template([{ text: "Belt tension" }, { text: "Stop button" }]),
      -10 * MINUTE,
      person.id,
    );
    await cron();
    await tick(person, v, 0, { note: "Slightly loose" });
    expect((await view(person, v)).run?.steps[0]?.tick?.note).toBe("Slightly loose");
    expect((await view(overseer, v)).run?.steps[0]?.tick?.note).toBe("Slightly loose");
    expect((await view(admin, v)).run?.steps[0]?.tick?.note).toBe("Slightly loose");
    expect(await rule(view(colleague, v))).toBe("not_found");
    expect((await refusal(tool("forRecord", { object: VISIT, id: v }, asAi(overseer)))).code).toBe(
      "forbidden",
    );
  });

  it("with Rostering installed, a rosterer who does not oversee reads nothing of a visit's run, and a shift's run is the rosterers' as before", async () => {
    ready();
    const overseer = await granted(unique("Overseer Ow"), OVERSEE);
    const rosterer = await granted(unique("Rosterer Ro"), ROSTER);
    const person = await account(unique("Assignee At"));
    const list = await template([{ text: "Pads checked" }]);
    const v = await visit(list, -10 * MINUTE, person.id);
    const s = await shift(list, -10 * MINUTE, person.id);
    await cron();
    // The visit's run: its overseers', not the rosterers'.
    expect(await rule(view(rosterer, v))).toBe("not_found");
    expect((await view(overseer, v)).run).not.toBeNull();
    // The shift's run: the rosterers', as today, not the visit's overseers'.
    expect((await view(rosterer, s, SHIFT)).run).not.toBeNull();
    expect(await rule(view(overseer, s, SHIFT))).toBe("not_found");
    // How runs went, by date: each reader sees only what they oversee or roster.
    const seenByOverseer = (await runsOf(overseer)).runs.map((r) => r.record);
    expect(seenByOverseer).toContain(v);
    expect(seenByOverseer).not.toContain(s);
    const seenByRosterer = (await runsOf(rosterer)).runs.map((r) => r.record);
    expect(seenByRosterer).toContain(s);
    expect(seenByRosterer).not.toContain(v);
  });

  it("an overseer ticks and marks done for the assignee with why; a rosterer who does not oversee cannot", async () => {
    ready();
    const overseer = await granted(unique("Overseer Ox"), OVERSEE);
    const rosterer = await granted(unique("Rosterer Rx"), ROSTER);
    const person = await account(unique("Assignee Au"));
    const v = await visit(await template([{ text: "Cable frayed?" }]), -10 * MINUTE, person.id);
    await cron();
    await refusal(tick(rosterer, v, 0, { forWhy: "They forgot" }));
    expect((await view(person, v)).run?.steps[0]?.tick).toBeNull();
    await tick(overseer, v, 0, { forWhy: "Done on the phone with them" });
    expect((await view(person, v)).run?.steps[0]?.tick?.onBehalf).toBe(true);
    await refusal(complete(rosterer, v, { forWhy: "Closing up" }));
    await complete(overseer, v, { forWhy: "Done on the phone with them" });
    expect((await runRow(VISIT, v))?.state).toBe("done");
  });

  it("a correction beside a closed visit run is an overseer's, not a rosterer's", async () => {
    ready();
    const overseer = await granted(unique("Overseer Oy"), OVERSEE);
    const rosterer = await granted(unique("Rosterer Ry"), ROSTER);
    const person = await account(unique("Assignee Av"));
    const v = await visit(await template([{ text: "Seat bolts" }]), -10 * MINUTE, person.id);
    await cron();
    await tick(person, v, 0);
    await complete(person, v);
    const runId = (await runRow(VISIT, v))?.id as string;
    await refusal(tool("correct", { run: runId, text: "Bolt 3 was replaced" }, asUser(rosterer)));
    await tool("correct", { run: runId, text: "Bolt 3 was replaced" }, asUser(overseer));
  });

  it("changing which checklist a visit carries is an overseer's: another member and a rosterer are refused", async () => {
    ready();
    const overseer = await granted(unique("Overseer Oz"), OVERSEE);
    const rosterer = await granted(unique("Rosterer Rz"), ROSTER);
    const member = await account(unique("Member Me"));
    const first = await template([{ text: "First" }]);
    const second = await template([{ text: "Second" }]);
    const v = await visit(first, 3 * HOUR, null);
    const change = (user: ActingUser) =>
      run("record.update", { object: VISIT, id: v, values: { checklist: second } }, asUser(user));
    await refusal(change(member));
    await refusal(change(rosterer));
    await change(overseer);
  });
});

// --- P3: a move that needs its checklist done --------------------------------------------------------

describe("a move that needs its checklist done (P3)", () => {
  it("marking a visit done is refused while its run is not done, by the record page, a board and the pack's tool alike", async () => {
    ready();
    const person = await account(unique("Assignee Aw"));
    const v = await visit(
      await template([{ text: "Belt" }, { text: "Rollers" }]),
      -10 * MINUTE,
      person.id,
    );
    await cron();
    await tick(person, v, 0);
    await refusal(markDone(v));
    await refusal(markDone(v, person));
    await refusal(tool("finish", { id: v, outcome: "passed" }, asUser(person)));
    expect(await stateOf(v)).toBe("due");
  });

  it("is refused before its run is even made (the checklist untouched)", async () => {
    ready();
    const v = await visit(await template([{ text: "Belt" }]), 5 * HOUR, null);
    await refusal(markDone(v));
    expect(await stateOf(v)).toBe("due");
  });

  it("once the run is done, its assignee marks the visit done; one carrying no checklist is marked done as before", async () => {
    ready();
    const person = await account(unique("Assignee Ax"));
    const v = await visit(await template([{ text: "Belt" }]), -10 * MINUTE, person.id);
    await cron();
    await tick(person, v, 0);
    await complete(person, v);
    // The assignee marks it done (the run done, nothing of it disappears).
    await markDone(v, person);
    expect(await stateOf(v)).toBe("done");
    // A visit carrying no checklist is marked done as before.
    const plain = await visit(null, -10 * MINUTE, null);
    await markDone(plain);
    expect(await stateOf(plain)).toBe("done");
  });

  it("a run missed at its close and grace moves its visit to missed in the cron's batch; the overseers are told once; a shift's missed run leaves its shift as it was", async () => {
    ready();
    const token = unique("Missedcheck");
    const overseer = await granted(unique("Overseer Om"), OVERSEE);
    const rosterer = await granted(unique("Rosterer Rm"), ROSTER);
    const person = await account(unique("Assignee Ay"));
    const list = await template([{ text: "Emergency stop" }], `${token} list`);
    // The shift's checklist has its own name, so its notice (the rosterers', ADR 0650) is not
    // counted with the visit's.
    const shiftList = await template([{ text: "Emergency stop" }], unique("Shift check "));
    // Ended 1 h 50 min ago: inside its 2-hour grace for ten more minutes.
    const v = await visit(list, -(2 * HOUR + 50 * MINUTE), person.id, `${token} visit`);
    const s = await shift(shiftList, -(2 * HOUR + 50 * MINUTE), person.id);
    await cron();
    expect((await runRow(VISIT, v))?.state).toBe("open");
    await cron(new Date(Date.now() + 11 * MINUTE));
    expect((await runRow(VISIT, v))?.state).toBe("missed");
    expect(await stateOf(v)).toBe("missed");
    // The shift (no onMissed) stays as it was.
    const shiftState = (
      await run<{ values: Record<string, unknown> }>(
        "record.get",
        { object: SHIFT, id: s },
        staff(),
      )
    ).values.state;
    expect((await runRow(SHIFT, s))?.state).toBe("missed");
    expect(shiftState).not.toBe("missed");
    // Told: the overseers (the admin, the one granted), once each; not a rosterer who does not oversee.
    await cron(new Date(Date.now() + 13 * MINUTE));
    const told = await rawSql.all<{ user_id: string }>(
      "SELECT user_id FROM core_notifications WHERE title LIKE ?1 OR body LIKE ?1",
      `%${token}%`,
    );
    const to = told.map((n) => n.user_id);
    expect(to.filter((u) => u === overseer.id)).toHaveLength(1);
    expect(to.filter((u) => u === admin.id).length).toBeGreaterThanOrEqual(1);
    expect(to).not.toContain(rosterer.id);
  });
});

// --- P4: the wording -------------------------------------------------------------------------------

describe("the shared checklist operations' wording (P4)", () => {
  it("each names whoever oversees the record, not only rosters and shifts", async () => {
    ready();
    for (const name of RELAYED) {
      const op = coreOperations.find((o) => o.name === `checklist.${name}`);
      expect(op?.description, `checklist.${name}`).toMatch(/oversee/i);
    }
    const person = await account(unique("Assignee Az"));
    const v = await visit(await template([{ text: "Belt" }]), -10 * MINUTE, person.id);
    // An AI is refused: through a person's own tool by the pipeline, and through a tool open to
    // it by the checklist operation itself, whose refusal names whoever oversees it.
    expect((await refusal(tool("forRecord", { object: VISIT, id: v }, asAi(person)))).code).toBe(
      "forbidden",
    );
    const ai = await refusal(tool("forRecordOpen", { object: VISIT, id: v }, asAi(person)));
    expect(ai.message ?? "").toMatch(/oversee/i);
  });
});
