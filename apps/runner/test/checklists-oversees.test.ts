// Stage 59 step 2 (ADR 0861): who oversees a checklist, a move that needs its checklist done, and
// where a missed run leaves its record, on a fixture pack with Rostering installed. The fixture's
// visit declares `checklists { oversees: "kit:manage", requiredFor: ["done"], onMissed: "missed" }`
// as Equipment's maintenance will. Its overseers (admins and kit:manage holders) read, tick for
// someone, correct and change which checklist a visit carries; a rosterer without kit:manage
// cannot, and Rostering's own runs stay the rosterers'. A visit is marked done only once its run
// is done, by its tool, the record page and a board alike; a missed run moves its visit to missed
// in the cron's batch and tells the overseers once. The harness is rostering-checklists.test.ts's.

import {
  type ActingUser,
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

const tool = (name: string, op: string, risk: "read" | "write") => `    ${name}: defineTool({
      description: "Test fixture: calls the host's ${op} for a visit.",
      input: z.object({}).passthrough(),
      output: z.object({}).passthrough(),
      risk: "${risk}",
      humanOnly: true,
      handler: async (input, ctx) => ({ out: await ctx.ops.call("${op}", input) }),
    }),`;

const KIT = `import { defineExtension, defineTool, z } from "@composable-os/sdk";
export default defineExtension({
  id: "kit",
  version: "0.1.0",
  contractVersion: 1,
  label: "Kit (fixture)",
  permissions: {
    operations: ["checklist.forRecord", "checklist.tick", "checklist.complete", "checklist.runs", "checklist.correct", "record.update"],
    modules: ["ops"],
  },
  grantable: ["kit:manage"],
  restricted: ["kit:manage"],
  objects: {
    visit: {
      label: "Visit",
      plural: "Visits",
      titleField: "title",
      fields: {
        title: { type: "text", label: "Title", required: true },
        checklist: { type: "checklist", label: "Checklist", personApproves: true },
        assignee: { type: "user", label: "Assignee" },
        startsAt: { type: "datetime", label: "Starts" },
        dueBy: { type: "datetime", label: "Due by" },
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
          { from: "due", to: "done", by: ["staff"], final: true },
          { from: "due", to: "missed", by: ["staff"], final: true },
          { from: "due", to: "cancelled", by: ["staff", "host"], final: true },
        ],
      },
      checklists: {
        template: "checklist",
        who: "assignee",
        opens: "startsAt",
        closes: "dueBy",
        live: ["due"],
        oversees: "kit:manage",
        requiredFor: ["done"],
        onMissed: "missed",
      },
    },
  },
  tools: {
${tool("checklist", "checklist.forRecord", "read")}
${tool("tick", "checklist.tick", "write")}
${tool("done", "checklist.complete", "write")}
${tool("runs", "checklist.runs", "read")}
${tool("correct", "checklist.correct", "write")}
    // The overseers' own tool (a restricted permission is some tool's): the same read.
    managerRuns: defineTool({
      description: "Test fixture: the visits' runs, for kit:manage.",
      input: z.object({}).passthrough(),
      output: z.object({}).passthrough(),
      risk: "read",
      humanOnly: true,
      permission: "kit:manage",
      handler: async (input, ctx) => ({ out: await ctx.ops.call("checklist.runs", input) }),
    }),
    finish: defineTool({
      description: "Test fixture: marks a visit done through record.update.",
      input: z.object({ id: z.string() }),
      output: z.object({}).passthrough(),
      risk: "write",
      humanOnly: true,
      handler: async (input, ctx) => ({
        out: await ctx.ops.call("record.update", { object: "kit.visit", id: input.id, values: { state: "done" } }),
      }),
    }),
  },
});
`;

const files: Record<string, Record<string, string>> = {
  rostering: packFiles("rostering"),
  kit: { "index.ts": KIT },
};
const OURS = new Set(Object.keys(files));

const shippedHost: ExtensionHost = {
  ...host,
  shipped: async () => [
    ...(await host.shipped()).filter((s) => !OURS.has(s.id)),
    { id: "rostering", version: "0.1.0" },
    { id: "kit", version: "0.1.0" },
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
const VISIT = "kit.visit";
const ZONE = "Australia/Sydney";

let admin: ActingUser;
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
const rule = async (promise: Promise<unknown>) => {
  const e = await refusal(promise);
  const details = (e.details ?? {}) as Record<string, unknown>;
  const inner = (details.details ?? {}) as Record<string, unknown>;
  return String(details.rule ?? inner.rule ?? details.code ?? e.code);
};

async function account(name: string, grants: string[] = []): Promise<ActingUser> {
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
  if (grants.length) await run("user.setPermissions", { id, permissions: grants }, staff());
  return { id, email, name, role: "member" };
}

const template = async (name = unique("Safety check ")) =>
  (
    await run<{ id: string }>(
      "checklist.save",
      { name, steps: [{ text: "Belt tension" }, { text: "Emergency stop" }] },
      staff(),
    )
  ).id;

// A visit starting `inMs` from now, an hour long, for `who`, carrying `checklist`.
async function visit(checklist: string | null, who: string, inMs: number) {
  const startsAt = new Date(Date.now() + inMs).toISOString();
  return (
    await run<{ id: string }>(
      "record.create",
      {
        object: VISIT,
        values: {
          title: unique("Treadmill 3 "),
          assignee: who,
          startsAt,
          dueBy: new Date(Date.parse(startsAt) + HOUR).toISOString(),
          ...(checklist ? { checklist } : {}),
        },
      },
      staff(),
    )
  ).id;
}
const kit = (name: string, input: Record<string, unknown>, user: ActingUser) =>
  run<{ out: Record<string, unknown> }>(`x.kit.${name}`, input, asUser(user));
const tickAll = async (user: ActingUser, id: string, extra: Record<string, unknown> = {}) => {
  for (const step of [0, 1]) {
    await kit("tick", { object: VISIT, id, step, state: "done", ...extra }, user);
  }
};
const stateOf = async (id: string) =>
  (await run<{ values: { state: string } }>("record.get", { object: VISIT, id }, staff())).values
    .state;
const runRow = (record: string) =>
  rawSql.first<{ id: string; state: string }>(
    "SELECT * FROM core_checklist_run WHERE object_type = ? AND record_id = ?",
    VISIT,
    record,
  );
const cron = (at = new Date()) => runChecklistDue(db, { clock: () => at });

beforeAll(async () => {
  admin = await createAdmin();
  await setPreset("balanced");
  await refreshSchemaRegistry(db.query);
  for (const id of ["rostering", "kit"]) {
    await run("extension.install", { id, shipped: true }, staff());
  }
  await refreshSchemaRegistry(db.query);
  await run("settings.update", { timezone: ZONE }, staff()).catch(() => undefined);
}, 120_000);

describe("who oversees a visit's checklist (P2)", () => {
  it("a kit:manage holder reads the run, ticks for its person with why, lists and corrects it; a rosterer without kit:manage cannot", async () => {
    const person = await account(unique("Tech Te"));
    const manager = await account(unique("Manager Ma"), ["kit:manage"]);
    const rosterer = await account(unique("Rosterer Ro"), ["rostering:manage"]);
    const other = await account(unique("Other Ot"));
    const started = Date.now() - 10 * MINUTE;
    const id = await visit(await template(), person.id, -10 * MINUTE);

    const seen = await kit("checklist", { object: VISIT, id }, manager);
    expect(seen.out).toMatchObject({ canTick: true, onBehalf: true, youOversee: true });
    for (const who of [rosterer, other]) {
      expect(await rule(kit("checklist", { object: VISIT, id }, who))).toBe("not_found");
      expect(
        await rule(kit("tick", { object: VISIT, id, step: 0, state: "done", forWhy: "x" }, who)),
      ).toBe("not_found");
    }
    // Ticking for the person needs why; the overseer's tick is kept as theirs for the person.
    expect(await rule(kit("tick", { object: VISIT, id, step: 0, state: "done" }, manager))).toBe(
      "checklist_for_why",
    );
    await tickAll(manager, id, { forWhy: "Phone was flat" });
    await kit("done", { object: VISIT, id, forWhy: "Phone was flat" }, manager);
    expect((await runRow(id))?.state).toBe("done");

    // From the day the visit started to today, in the business's zone: in the ten minutes after
    // its midnight the visit, which started ten minutes ago, is yesterday's, and a list of
    // today's runs rightly leaves it out.
    const dayOf = (at: number) =>
      new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(new Date(at));
    const range = { from: dayOf(started), to: dayOf(Date.now()) };
    for (const name of ["runs", "managerRuns"]) {
      const listed = (await kit(name, range, manager)).out as { runs: { record: string }[] };
      expect(listed.runs.map((r) => r.record)).toContain(id);
    }
    expect(await rule(kit("managerRuns", range, rosterer))).toBe("forbidden");
    // The rosterer reads Rostering's runs as before, never the visit's.
    const theirs = await run<{ runs: { record: string }[] }>(
      "x.rostering.checklistRuns",
      range,
      asUser(rosterer),
    );
    expect(theirs.runs.map((r) => r.record)).not.toContain(id);
    expect(await rule(kit("runs", range, other))).toMatch(/rostering|forbidden/);

    const runId = (await runRow(id))?.id as string;
    await kit("correct", { run: runId, text: "Checked by hand" }, manager);
    expect(await rule(kit("correct", { run: runId, text: "No" }, rosterer))).toBe("not_found");
  });

  it("changing which checklist a visit carries is its overseers', not a rosterer's", async () => {
    const person = await account(unique("Tech Tc"));
    const manager = await account(unique("Manager Mc"), ["kit:manage"]);
    const rosterer = await account(unique("Rosterer Rc"), ["rostering:manage"]);
    const id = await visit(await template(), person.id, 3 * HOUR);
    const next = await template();
    for (const who of [rosterer, person]) {
      expect(
        await rule(
          run("record.update", { object: VISIT, id, values: { checklist: next } }, asUser(who)),
        ),
      ).toBe("checklist_oversees");
    }
    await run("record.update", { object: VISIT, id, values: { checklist: next } }, asUser(manager));
  });
});

describe("ending, binning and an assistant's change of a started visit are its overseers' (P2)", () => {
  it("cancelling a started visit: its person and a rosterer are refused; a kit:manage holder's cancel closes the run cancelled", async () => {
    const person = await account(unique("Tech Tx"));
    const manager = await account(unique("Manager Mx"), ["kit:manage"]);
    const rosterer = await account(unique("Rosterer Rx"), ["rostering:manage"]);
    const id = await visit(await template(), person.id, -(2 * HOUR + 55 * MINUTE));
    await cron();
    expect((await runRow(id))?.state).toBe("open");
    for (const who of [person, rosterer]) {
      expect(
        await rule(
          run("record.update", { object: VISIT, id, values: { state: "cancelled" } }, asUser(who)),
        ),
      ).toBe("checklist_oversees");
    }
    expect(await stateOf(id)).toBe("due");
    await run(
      "record.update",
      { object: VISIT, id, values: { state: "cancelled" } },
      asUser(manager),
    );
    expect(await stateOf(id)).toBe("cancelled");
    await cron(new Date(Date.now() + 10 * MINUTE));
    expect((await runRow(id))?.state).toBe("cancelled");
  });

  it("putting a started visit in the Trash: its person and a rosterer are refused; a kit:manage holder may", async () => {
    const person = await account(unique("Tech Tt"));
    const manager = await account(unique("Manager Mt"), ["kit:manage"]);
    const rosterer = await account(unique("Rosterer Rt"), ["rostering:manage"]);
    const id = await visit(await template(), person.id, -(2 * HOUR + 55 * MINUTE));
    await cron();
    expect((await runRow(id))?.state).toBe("open");
    for (const who of [person, rosterer]) {
      expect(await rule(run("record.delete", { object: VISIT, id }, asUser(who)))).toBe(
        "checklist_oversees",
      );
    }
    await run("record.delete", { object: VISIT, id }, asUser(manager));
    await cron(new Date(Date.now() + 10 * MINUTE));
    expect((await runRow(id))?.state).toBe("cancelled");
  });

  it("an assistant's change of which checklist a visit carries waits; a rosterer's approval is refused, a kit:manage holder's applies it", async () => {
    const person = await account(unique("Tech Ta"));
    const manager = await account(unique("Manager Ma"), ["kit:manage"]);
    const rosterer = await account(unique("Rosterer Ra"), ["rostering:manage"]);
    const id = await visit(await template(), person.id, 3 * HOUR);
    const next = await template();
    const asked = await refusal(
      run("record.update", { object: VISIT, id, values: { checklist: next } }, asAi(admin)),
    );
    expect(asked.code).toBe("pending_approval");
    const actionId = (asked.details as { actionId: string }).actionId;
    expect(await rule(run("approval.approve", { actionIds: [actionId] }, asUser(rosterer)))).toBe(
      "checklist_oversees",
    );
    await run("approval.approve", { actionIds: [actionId] }, asUser(manager));
    const after = await run<{ values: { checklist: string } }>(
      "record.get",
      { object: VISIT, id },
      staff(),
    );
    expect(after.values.checklist).toBe(next);
  });
});

describe("a move that needs its checklist done (P3)", () => {
  it("done is refused while the run is not done, by the tool, the record page and a board alike; the assignee marks it done once it is", async () => {
    const person = await account(unique("Tech Td"));
    const id = await visit(await template(), person.id, -10 * MINUTE);
    // Before any run is made, and with the run open and half ticked.
    expect(await rule(kit("finish", { id }, person))).toBe("checklist_not_done");
    await kit("tick", { object: VISIT, id, step: 0, state: "done" }, person);
    expect(await rule(kit("finish", { id }, person))).toBe("checklist_not_done");
    expect(
      await rule(
        run("record.update", { object: VISIT, id, values: { state: "done" } }, asUser(person)),
      ),
    ).toBe("checklist_not_done");
    expect(
      await rule(run("record.update", { object: VISIT, id, values: { state: "done" } }, staff())),
    ).toBe("checklist_not_done");
    expect(await stateOf(id)).toBe("due");
    await kit("tick", { object: VISIT, id, step: 1, state: "done" }, person);
    await kit("done", { object: VISIT, id }, person);
    await kit("finish", { id }, person);
    expect(await stateOf(id)).toBe("done");
  });

  it("a visit carrying no checklist moves to done as before", async () => {
    const person = await account(unique("Tech Tn"));
    const id = await visit(null, person.id, -10 * MINUTE);
    await run("record.update", { object: VISIT, id, values: { state: "done" } }, asUser(person));
    expect(await stateOf(id)).toBe("done");
  });
});

describe("a missed run (P2, P3)", () => {
  it("moves its visit to missed in the cron's batch and tells the overseers once, not a rosterer", async () => {
    const name = unique("Missed check ");
    const person = await account(unique("Tech Tm"));
    const manager = await account(unique("Manager Mm"), ["kit:manage"]);
    const rosterer = await account(unique("Rosterer Rm"), ["rostering:manage"]);
    const id = await visit(await template(name), person.id, -(2 * HOUR + 55 * MINUTE));
    await cron();
    expect((await runRow(id))?.state).toBe("open");
    await cron(new Date(Date.now() + 6 * MINUTE));
    expect((await runRow(id))?.state).toBe("missed");
    expect(await stateOf(id)).toBe("missed");
    const told = async () =>
      (
        await rawSql.all<{ user_id: string }>(
          "SELECT user_id FROM core_notifications WHERE title LIKE ?",
          `%${name}%`,
        )
      ).map((r) => r.user_id);
    expect(await told()).toContain(manager.id);
    expect(await told()).toContain(admin.id);
    expect(await told()).not.toContain(rosterer.id);
    const count = (await told()).length;
    await cron(new Date(Date.now() + 8 * MINUTE));
    expect((await told()).length).toBe(count);
  });
});
