// Stage 59 step 4 (ADRs 0860 to 0862): Equipment's service plans, maintenance and inspections in
// the real host, the pack's tools run in the sandbox, with real Postgres.
//
// What it shows: a plan "every 3 months on the 1st at 09:00" makes its maintenance ahead, each
// once, due a week after it starts (AC 2); a maintenance is finished only through the pack's
// tools, by its person or a manager, never a record write; an inspection is refused until its
// checklist is done, by the tool and a record write alike, and its run is read by its person and
// the managers only (AC 3, 4).
import {
  type ActingUser,
  type ExtensionHost,
  type InvocationContext,
  refreshSchemaRegistry,
} from "@composable-os/core";
import { beforeAll, describe, expect, it } from "vitest";
import { rawSql } from "./database.ts";
import { createAdmin, db, host, refusal, run, unique } from "./helpers.ts";
import { packFiles } from "./pack-files.ts";

const files: Record<string, Record<string, string>> = { equipment: packFiles("equipment") };

const shippedHost: ExtensionHost = {
  ...host,
  shipped: async () => [
    ...(await host.shipped()).filter((s) => s.id !== "equipment"),
    { id: "equipment", version: "0.3.0" },
  ],
  commitShipped: (id) =>
    files[id]
      ? host.commit({
          id,
          files: files[id] as Record<string, string>,
          message: `Shipped ${id}`,
          author: { name: "Composable OS", email: "release@composableos.dev" },
        })
      : host.commitShipped(id),
};

const ITEM = "equipment.item";
const PLAN = "equipment.plan";
const MAINTENANCE = "equipment.maintenance";
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

let admin: ActingUser;
let manager: ActingUser;
let tech: ActingUser;
let other: ActingUser;
let itemId: string;

const staff = (user: ActingUser, extra: Partial<InvocationContext> = {}): InvocationContext => ({
  actor: "human",
  user,
  origin: { surface: "ui" },
  db,
  extensionHost: shippedHost,
  ...extra,
});

const rule = async (promise: Promise<unknown>) => {
  const e = await refusal(promise);
  const details = (e.details ?? {}) as Record<string, unknown>;
  const inner = (details.details ?? {}) as Record<string, unknown>;
  return String(
    details.rule ?? inner.rule ?? details.reason ?? inner.reason ?? details.code ?? e.code,
  );
};

async function account(name: string, permissions: string[]): Promise<ActingUser> {
  const id = `usr_${unique("s")}`;
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_user (id, name, email, email_verified, created_at, updated_at, role) VALUES (?, ?, ?, TRUE, ?, ?, 'member')",
    id,
    name,
    `${unique("s")}@example.com`,
    now,
    now,
  );
  const user = { id, email: "", name, role: "member" } as ActingUser;
  await run("user.setPermissions", { id, permissions }, staff(admin));
  return user;
}

type Rec = { id: string; values: Record<string, unknown> };
const stateOf = async (id: string) =>
  (await run<Rec>("record.get", { object: MAINTENANCE, id }, staff(admin))).values.state;

/** A maintenance made by hand, starting `inMs` from now with an hour to do it in. */
async function maintenance(who: string, inMs: number, checklist?: string) {
  const startsAt = new Date(Date.now() + inMs).toISOString();
  return (
    await run<Rec>(
      "record.create",
      {
        object: MAINTENANCE,
        values: {
          title: unique("Safety check "),
          item: itemId,
          kind: checklist ? "inspection" : "service",
          assignee: who,
          startsAt,
          dueBy: new Date(Date.parse(startsAt) + HOUR).toISOString(),
          ...(checklist ? { checklist } : {}),
        },
      },
      staff(admin),
    )
  ).id;
}

beforeAll(async () => {
  admin = await createAdmin();
  await run("extension.install", { id: "equipment", shipped: true }, staff(admin));
  await refreshSchemaRegistry(db.query);
  manager = await account("Mo Manager", ["equipment:manage", "equipment:work"]);
  tech = await account("Tech Sam", ["equipment:work"]);
  other = await account("Tech Lee", ["equipment:work"]);
  itemId = (
    await run<Rec>(
      "record.create",
      { object: ITEM, values: { name: unique("Treadmill "), category: "cardio" } },
      staff(admin),
    )
  ).id;
}, 180_000);

describe("a service plan (AC 2)", () => {
  it("every 3 months on the 1st at 09:00 makes its maintenance a year ahead, each once, due a week later", async () => {
    const now = Date.parse("2027-02-10T00:00:00Z");
    const at = { clock: () => new Date(now) };
    const plan = (
      await run<Rec>(
        "record.create",
        {
          object: PLAN,
          values: {
            title: "Quarterly service",
            item: itemId,
            kind: "service",
            unit: "month",
            every: 3,
            day: 1,
            time: "09:00",
            firstDate: "2027-03-01",
            timezone: "Australia/Sydney",
            windowDays: 7,
            assignee: tech.id,
          },
        },
        staff(admin, at),
      )
    ).id;
    const generate = async () => {
      for (let i = 0; i < 6; i++) {
        const out = await run<{ more: boolean }>(
          "recurring.generate",
          { object: PLAN, id: plan },
          staff(admin, { actor: "automation", ...at }),
        );
        if (!out.more) break;
      }
    };
    const made = async () =>
      (
        await run<{ items: Rec[] }>(
          "record.list",
          {
            object: MAINTENANCE,
            filter: { field: "plan", op: "eq", value: plan },
            sort: { field: "startsAt", direction: "asc" },
            limit: 100,
          },
          staff(admin),
        )
      ).items;
    await generate();
    const first = await made();
    // 09:00 in Sydney: 22:00 UTC the day before in summer time, 23:00 in winter.
    expect(first.map((m) => String(m.values.startsAt))).toEqual([
      "2027-02-28T22:00:00.000Z",
      "2027-05-31T23:00:00.000Z",
      "2027-08-31T23:00:00.000Z",
      "2027-11-30T22:00:00.000Z",
    ]);
    expect(String(first[0]?.values.dueBy)).toBe("2027-03-07T22:00:00.000Z");
    expect(first[0]?.values).toMatchObject({
      item: itemId,
      kind: "service",
      assignee: tech.id,
      state: "due",
      title: "Quarterly service",
    });
    // Again: nothing twice.
    await generate();
    expect(await made()).toHaveLength(4);
  });
});

describe("finishing a maintenance", () => {
  it("is its person's or a manager's through the tools, never a record write", async () => {
    const id = await maintenance(tech.id, -10 * MINUTE);
    for (const who of [admin, tech]) {
      const e = await refusal(
        run(
          "record.update",
          { object: MAINTENANCE, id, values: { state: "done", outcome: "passed" } },
          staff(who),
        ),
      );
      expect(e.code).not.toBeUndefined();
    }
    expect(await stateOf(id)).toBe("due");
    expect(
      await rule(
        run(
          "x.equipment.finishMaintenance",
          { maintenanceId: id, outcome: "passed" },
          staff(other),
        ),
      ),
    ).toBe("not_assignee");
    await run(
      "x.equipment.finishMaintenance",
      { maintenanceId: id, outcome: "passed", cost: 120, reference: "INV-1" },
      staff(tech),
    );
    const after = await run<Rec>("record.get", { object: MAINTENANCE, id }, staff(admin));
    expect(after.values).toMatchObject({ state: "done", outcome: "passed", reference: "INV-1" });

    // What it cost shows against its item, in one read every staff member may make.
    const cost = await run<{ items: { itemId: string; maintenanceCost: number }[]; total: number }>(
      "x.equipment.costs",
      { itemId, from: "2020-01-01", to: "2099-12-31" },
      staff(admin),
    );
    expect(cost.items).toEqual([
      expect.objectContaining({ itemId, maintenanceDone: 1, maintenanceCost: 120 }),
    ]);
    expect(cost.total).toBe(120);

    const second = await maintenance(tech.id, -10 * MINUTE);
    await run(
      "x.equipment.finishMaintenanceFor",
      { maintenanceId: second, outcome: "failed" },
      staff(manager),
    );
    expect(await stateOf(second)).toBe("done");
    const third = await maintenance(tech.id, -10 * MINUTE);
    await run(
      "x.equipment.closeMaintenance",
      { maintenanceId: third, as: "cancelled", why: "Not needed" },
      staff(manager),
    );
    expect(await stateOf(third)).toBe("cancelled");
  });

  it("lists a person's own due maintenance", async () => {
    const id = await maintenance(other.id, HOUR);
    // Any holder of equipment:work reads one maintenance, not only its person: its outcome, date
    // and cost are every staff member's (decisions 7 and 8). How its checklist went is not.
    const read = await run<{ id: string }>(
      "x.equipment.maintenance",
      { maintenanceId: id },
      staff(tech),
    );
    expect(read.id).toBe(id);
    const mine = await run<{ items: { id: string }[] }>(
      "x.equipment.myMaintenance",
      {},
      staff(other),
    );
    expect(mine.items.map((m) => m.id)).toContain(id);
    const theirs = await run<{ items: { id: string }[] }>(
      "x.equipment.myMaintenance",
      {},
      staff(tech),
    );
    expect(theirs.items.map((m) => m.id)).not.toContain(id);
  });
});

describe("an inspection (AC 3, 4)", () => {
  it("is not finished until its checklist is done; its run is its person's and the managers'", async () => {
    const template = (
      await run<{ id: string }>(
        "checklist.save",
        {
          name: unique("Treadmill safety check "),
          steps: [{ text: "Belt tension" }, { text: "Emergency stop" }],
        },
        staff(admin),
      )
    ).id;
    const id = await maintenance(tech.id, -10 * MINUTE, template);
    const finish = (who: ActingUser, tool = "finishMaintenance") =>
      run(`x.equipment.${tool}`, { maintenanceId: id, outcome: "passed" }, staff(who));
    expect(await rule(finish(tech))).toBe("checklist_not_done");
    expect(await rule(finish(manager, "finishMaintenanceFor"))).toBe("checklist_not_done");
    await run("x.equipment.tick", { maintenanceId: id, step: 0, state: "done" }, staff(tech));
    expect(await rule(finish(tech))).toBe("checklist_not_done");
    // Read by its person and a manager; another staff member is answered not found.
    await run("x.equipment.inspection", { maintenanceId: id }, staff(tech));
    await run("x.equipment.inspection", { maintenanceId: id }, staff(manager));
    expect(await rule(run("x.equipment.inspection", { maintenanceId: id }, staff(other)))).toBe(
      "not_found",
    );
    await run("x.equipment.tick", { maintenanceId: id, step: 1, state: "done" }, staff(tech));
    await run("x.equipment.inspectionDone", { maintenanceId: id }, staff(tech));
    await finish(tech);
    expect(await stateOf(id)).toBe("done");
  });
});
