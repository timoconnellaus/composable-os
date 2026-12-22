// Stage 59 step 5 (ADR 0862, amended): what members see of the Equipment pack and the one thing
// they write, in the real host with real Postgres, the pack's tools run in the sandbox.
//
// What it shows: a signed-in member reports a fault on a listed item through reportFaultAsMember
// (the reviewed customer write): the host sets them as the reporter, the item stays in service, and
// the keeper (or the admins) is told; the member reads it in My reports (my.list) with its state,
// and cannot report on an item not listed, set the reporter, report twice on one item while the
// first is open, or read another member's report; members read the listed items (name, category,
// location, state, since) and so the Out of order list, never cost, supplier, notes, keeper, tag or
// why, and nothing of an unlisted item; who lists an item is a manager's, after it is added; the
// members' read is a bounded number of statements at 500 items.
import {
  type ActingUser,
  type CustomerPrincipal,
  type ExtensionHost,
  type InvocationContext,
  invokeByName,
  type OutsideInvocationContext,
  refreshSchemaRegistry,
} from "@composable-os/core";
import { beforeAll, describe, expect, it } from "vitest";
import { rawSql } from "./database.ts";
import { createAdmin, createMember, db, host, newCustomer, queriesOf, unique } from "./helpers.ts";
import { waitWithJobs } from "./jobs.ts";

const packFiles = (sources: Record<string, string>) =>
  Object.fromEntries(
    Object.entries(sources)
      .map(([path, text]) => [path.split("/").pop() as string, text] as const)
      .filter(([name]) => name !== "vitest.config.ts"),
  );
const files: Record<string, Record<string, string>> = {
  equipment: packFiles(
    import.meta.glob<string>("../../../packs/equipment/*.ts", {
      query: "?raw",
      import: "default",
      eager: true,
    }),
  ),
};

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
const FAULT = "equipment.fault";

let admin: ActingUser;
let member: ActingUser;
let keeper: ActingUser;
let alex: CustomerPrincipal;
let bea: CustomerPrincipal;

const staff = (user: ActingUser, extra: Partial<InvocationContext> = {}): InvocationContext => ({
  actor: "human",
  user,
  origin: { surface: "ui" },
  db,
  extensionHost: shippedHost,
  ...extra,
});
const outside = (principal: CustomerPrincipal): OutsideInvocationContext => ({
  principal,
  db,
  extensionHost: shippedHost,
});

function run<T = Record<string, unknown>>(
  name: string,
  input: unknown,
  ctx: InvocationContext | OutsideInvocationContext,
): Promise<T> {
  return invokeByName(name, input, ctx) as Promise<T>;
}

async function refusal(call: Promise<unknown>) {
  try {
    await call;
  } catch (error) {
    const e = error as { code?: string; message?: string; details?: Record<string, unknown> };
    const inner = (e.details?.details ?? e.details) as Record<string, unknown> | undefined;
    return { code: e.code, message: e.message, inner: e.details?.code, details: inner };
  }
  throw new Error("expected a refusal");
}

async function staffAccount(name: string) {
  const id = `usr_${unique("e")}`;
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_user (id, name, email, email_verified, created_at, updated_at, role) VALUES (?, ?, ?, TRUE, ?, ?, 'member')",
    id,
    name,
    `${unique("e")}@example.com`,
    now,
    now,
  );
  return { id, email: "", name, role: "member" } as ActingUser;
}

type Rec = { id: string; values: Record<string, unknown> };

async function newItem(name: string, extra: Record<string, unknown> = {}) {
  return (
    await run<Rec>(
      "record.create",
      {
        object: ITEM,
        values: {
          name,
          category: "cardio",
          location: "cardio_floor",
          tag: unique("TM"),
          cost: 4200,
          notes: "Belt replaced in March",
          ...extra,
        },
      },
      staff(admin),
    )
  ).id;
}

const report = (who: CustomerPrincipal, input: Record<string, unknown>) =>
  run<{ faultId: string; alreadyReported: boolean; state: string; message: string }>(
    "x.equipment.reportFaultAsMember",
    input,
    outside(who),
  );

const myList = (who: CustomerPrincipal, object: string, filter?: unknown) =>
  run<{ items: Rec[] }>("my.list", { object, ...(filter ? { filter } : {}) }, outside(who));

beforeAll(async () => {
  admin = await createAdmin();
  await run("extension.install", { id: "equipment", shipped: true }, staff(admin));
  await refreshSchemaRegistry(db.query);
  // Where items are: Location's options, added as an admin adds one from the field's picker.
  for (const label of ["Cardio floor", "Studio"]) {
    await run("fieldOptions.add", { object: ITEM, field: "location", label }, staff(admin));
  }
  member = await createMember();
  keeper = await staffAccount("Kit Keeper");
  alex = (await newCustomer(staff(admin), "alex")).principal;
  bea = (await newCustomer(staff(admin), "bea")).principal;
});

describe("a member's report (reportFaultAsMember)", () => {
  it("records it as theirs, leaves the item in service, and they read it in My reports", async () => {
    const bike = await newItem("Spin bike 4", { listForMembers: "listed" });
    const made = await report(alex, {
      itemId: bike,
      description: "The pedal clicks and wobbles",
      severity: "safety_risk",
    });
    expect(made.alreadyReported).toBe(false);
    expect(made.state).toBe("reported");

    const fault = await run<Rec>("record.get", { object: FAULT, id: made.faultId }, staff(admin));
    expect(fault.values.reporter).toBe(alex.personId);
    expect(fault.values.reportedBy).toBeNull();
    expect(fault.values.severity).toBe("safety_risk");
    expect(fault.values.state).toBe("reported");
    const item = await run<Rec>("record.get", { object: ITEM, id: bike }, staff(admin));
    expect(item.values.state).toBe("in_service");

    const mine = await myList(alex, FAULT);
    expect(mine.items.map((f) => f.id)).toEqual([made.faultId]);
    expect(Object.keys(mine.items[0]?.values ?? {}).sort()).toEqual(
      ["createdAt", "description", "item", "severity", "state"].sort(),
    );
    // Another member reads nothing of it.
    expect((await myList(bea, FAULT)).items).toEqual([]);
    expect(
      (await refusal(run("my.get", { object: FAULT, id: made.faultId }, outside(bea)))).code,
    ).toBe("not_found");

    // A triage shows in My reports.
    await run("x.equipment.triage", { faultId: made.faultId, action: "acknowledge" }, staff(admin));
    expect((await myList(alex, FAULT)).items[0]?.values.state).toBe("acknowledged");
  });

  it("makes one open report per member per item; another member's is their own", async () => {
    const rower = await newItem("Rower 2", { listForMembers: "listed" });
    const first = await report(alex, {
      itemId: rower,
      description: "Seat sticks",
      severity: "not_working",
    });
    const again = await report(alex, {
      itemId: rower,
      description: "Seat still sticks",
      severity: "worn",
    });
    expect(again.alreadyReported).toBe(true);
    expect(again.faultId).toBe(first.faultId);
    const other = await report(bea, {
      itemId: rower,
      description: "Seat sticks",
      severity: "worn",
    });
    expect(other.alreadyReported).toBe(false);
    expect(other.faultId).not.toBe(first.faultId);
    // Once staff close it, the member may report again.
    await run(
      "x.equipment.triage",
      { faultId: first.faultId, action: "fixed", why: "Rail cleaned" },
      staff(admin),
    );
    const later = await report(alex, {
      itemId: rower,
      description: "Seat sticks again",
      severity: "not_working",
    });
    expect(later.alreadyReported).toBe(false);
  });

  it("is refused on an item not listed, retired or not there, as not found", async () => {
    const hidden = await newItem("Staff-only drill");
    expect(
      (await refusal(report(alex, { itemId: hidden, description: "Broken", severity: "worn" })))
        .inner ?? "",
    ).toMatch(/not_found/);
    const old = await newItem("Old treadmill", { listForMembers: "listed" });
    await run("x.equipment.retire", { itemId: old, reason: "Worn out" }, staff(admin));
    expect(
      (await refusal(report(alex, { itemId: old, description: "Broken", severity: "worn" })))
        .inner ?? "",
    ).toMatch(/not_found/);
    const faults = await run<{ items: Rec[] }>(
      "record.list",
      { object: FAULT, filter: { field: "item", op: "in", value: [hidden, old] } },
      staff(admin),
    );
    expect(faults.items).toEqual([]);
  });

  it("never lets a member set the reporter, state or anything else", async () => {
    const bench = await newItem("Bench 1", { listForMembers: "listed" });
    // What the tool does not take is dropped: whose it is and its state are the host's.
    const made = await run<{ faultId: string }>(
      "x.equipment.reportFaultAsMember",
      {
        itemId: bench,
        description: "Wobbly",
        severity: "worn",
        reporter: bea.personId,
        state: "fixed",
        reportedBy: admin.id,
        closedWhy: "fine",
      },
      outside(alex),
    );
    const fault = await run<Rec>("record.get", { object: FAULT, id: made.faultId }, staff(admin));
    expect(fault.values.reporter).toBe(alex.personId);
    expect(fault.values.state).toBe("reported");
    expect(fault.values.reportedBy).toBeNull();
    expect(fault.values.closedWhy).toBeNull();
    // A customer never calls my.create or my.update themselves (toolOnly).
    for (const [operation, input] of [
      [
        "my.create",
        {
          object: FAULT,
          values: { item: bench, description: "The seat wobbles", severity: "worn" },
        },
      ],
      ["my.update", { object: FAULT, id: made.faultId, values: { severity: "safety_risk" } }],
    ] as const) {
      // A valid report all the same: what refuses it is that only the tool reaches it.
      const refused = await refusal(run(operation, input, outside(alex)));
      expect(refused.code).toBe("unknown_operation");
      expect(refused.message).toBe(`No operation named "${operation}"`);
    }
    expect((await myList(alex, FAULT)).items.filter((f) => f.values.item === bench)).toHaveLength(
      1,
    );
    // Staff cannot re-point a member's report at another member.
    expect(
      (
        await refusal(
          run(
            "record.update",
            { object: FAULT, id: made.faultId, values: { reporter: bea.personId } },
            staff(admin),
          ),
        )
      ).code,
    ).toBe("invalid_input");
    expect((await myList(bea, FAULT)).items.map((f) => f.id)).not.toContain(made.faultId);
  });

  it("tells the item's keeper, or the admins when it has none", async () => {
    const count = async (user: string, item: string) =>
      (
        await rawSql.first<{ n: number }>(
          "SELECT count(*) AS n FROM core_notifications WHERE user_id = ? AND (title LIKE ? OR title LIKE ?)",
          user,
          `%${item}`,
          `%${item}%`,
        )
      )?.n ?? 0;
    const kept = unique("Cable machine");
    const cable = await newItem(kept, { listForMembers: "listed", keeper: keeper.id });
    await report(alex, { itemId: cable, description: "Cable frayed", severity: "safety_risk" });
    await waitWithJobs(async () => expect(await count(keeper.id, kept)).toBe(1), {
      timeout: 30_000,
      interval: 500,
    });
    // Where it is, by the location's name (the Location field's option), not its value.
    const told = await rawSql.first<{ body: string }>(
      "SELECT body FROM core_notifications WHERE user_id = ? AND title LIKE ?",
      keeper.id,
      `%${kept}%`,
    );
    expect(told?.body).toBe("Safety risk, Cardio floor: Cable frayed");
    const loose = unique("Sauna");
    const sauna = await newItem(loose, { listForMembers: "listed" });
    await report(bea, { itemId: sauna, description: "Too cold", severity: "not_working" });
    await waitWithJobs(async () => expect(await count(admin.id, loose)).toBe(1), {
      timeout: 30_000,
      interval: 500,
    });
  });
});

describe("Out of order: the listed items members read", () => {
  it("shows name, category, location, state and since, and nothing of an unlisted item", async () => {
    const listed = await newItem("Treadmill 7", {
      listForMembers: "listed",
      supplier: null,
      warrantyUntil: "2030-01-01",
    });
    const unlisted = await newItem("Treadmill 8");
    for (const id of [listed, unlisted]) {
      await run("x.equipment.takeOut", { itemId: id, reason: "Belt torn" }, staff(admin));
    }
    const out = await myList(alex, ITEM, { field: "state", op: "eq", value: "out_of_service" });
    const ids = out.items.map((i) => i.id);
    expect(ids).toContain(listed);
    expect(ids).not.toContain(unlisted);
    const row = out.items.find((i) => i.id === listed) as Rec;
    expect(Object.keys(row.values).sort()).toEqual(
      ["category", "location", "name", "outSince", "state"].sort(),
    );
    expect(row.values.name).toBe("Treadmill 7");
    expect(row.values.outSince).toBeTruthy();
    expect((await refusal(run("my.get", { object: ITEM, id: unlisted }, outside(alex)))).code).toBe(
      "not_found",
    );
  });

  it("lets only a manager list or unlist an item once it is added", async () => {
    const id = await newItem("Leg press", { listForMembers: "listed" });
    // Nobody, an admin included, changes it by a record write, in service or out: only setListed
    // and retire do (lockedIn in every state).
    const lockedFor = async (who: ActingUser, state: string) => {
      const refused = await refusal(
        run(
          "record.update",
          { object: ITEM, id, values: { listForMembers: "not_listed" } },
          staff(who),
        ),
      );
      expect(refused.code).toBe("invalid_input");
      expect(refused.details).toMatchObject({
        field: "listForMembers",
        rule: "field_locked",
        state,
      });
    };
    await lockedFor(admin, "in_service");
    await run("x.equipment.takeOut", { itemId: id, reason: "Pin missing" }, staff(member));
    await lockedFor(member, "out_of_service");
    await lockedFor(admin, "out_of_service");
    // A member of staff without equipment:manage cannot list or unlist it.
    const notManager = await refusal(
      run("x.equipment.setListed", { itemId: id, listed: false }, staff(member)),
    );
    expect(notManager.code).toBe("forbidden");
    expect(notManager.details).toMatchObject({ permission: "equipment:manage" });
    expect((await myList(alex, ITEM)).items.map((i) => i.id)).toContain(id);
    const done = await run<{ listForMembers: string }>(
      "x.equipment.setListed",
      { itemId: id, listed: false },
      staff(admin),
    );
    expect(done.listForMembers).toBe("not_listed");
    expect((await refusal(run("my.get", { object: ITEM, id }, outside(alex)))).code).toBe(
      "not_found",
    );
  });

  it("reads the out-of-order list in the same statements at 500 items as at 20 (AC 17)", async () => {
    const category = "studio";
    const batch = (n: number, from: number) =>
      Array.from({ length: n }, (_, i) => ({
        name: `Mat ${from + i}`,
        category,
        location: "studio",
        listForMembers: "listed",
      }));
    const made = async (n: number, from: number) =>
      (
        await run<{ ids: string[] }>(
          "record.createMany",
          { object: ITEM, records: batch(n, from) },
          staff(admin),
        )
      ).ids;
    const takeOut = async (ids: string[]) => {
      for (const itemId of ids) {
        await run("x.equipment.takeOut", { itemId, reason: "Torn" }, staff(admin));
      }
    };
    const read = async () => {
      let rows = -1;
      const counted = await queriesOf(async () => {
        const out = await myList(alex, ITEM, {
          and: [
            { field: "state", op: "eq", value: "out_of_service" },
            { field: "category", op: "eq", value: category },
          ],
        });
        rows = out.items.length;
      });
      return { ...counted, rows };
    };
    // 20 mats, every one out of order: the read returns all 20.
    const first = await made(20, 0);
    await takeOut(first);
    const small = await read();
    expect(small.outcome).toBe("ok");
    expect(small.rows).toBe(20);
    // 500 mats, 70 of them out of order: the read returns a full page (50), in as many statements.
    const rest: string[] = [];
    for (let i = 20; i < 500; i += 50) rest.push(...(await made(50, i)));
    await takeOut(rest.slice(0, 50));
    const large = await read();
    expect(large.outcome).toBe("ok");
    expect(large.rows).toBe(50);
    expect(large.queries).toBe(small.queries);
  }, 300_000);
});
