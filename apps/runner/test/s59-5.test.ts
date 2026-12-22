// Stage 59 step 5 (ADR 0862; spec docs/stages/59-equipment.md, K2 and acceptance criteria 8, 9,
// 13 and 17): the member's fault report, the members' Out of order list and a member's own
// reports, in the real host with the Equipment pack installed as shipped, its tools run in the
// sandbox, real Postgres. A signed-in member calls the pack's one customer tool (reportFaultAsMember,
// over my.create) and reads with my.list; nothing is opened to the public.

import {
  type ActingUser,
  type CustomerPrincipal,
  type ExtensionHost,
  type InvocationContext,
  invokeByName,
  type OutsideInvocationContext,
  refreshSchemaRegistry,
} from "@composable-os/core";
import { jsonColumn } from "@composable-os/db";
import { beforeAll, describe, expect, it } from "vitest";
import { meterDatabase, rawSql } from "./database.ts";
import { createAdmin, db, host, newCustomer, unique } from "./helpers.ts";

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

/** The extension host of a deployment whose product lists Equipment. */
const shippedHost: ExtensionHost = {
  ...host,
  shipped: async () => [
    ...(await host.shipped()).filter((s) => s.id !== "equipment"),
    { id: "equipment", version: "0.2.0" },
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

/** packages/core/open-operations.json: every operation open to customers or the public. */
const openOperations = JSON.parse(
  Object.values(
    import.meta.glob<string>("../../../packages/core/open-operations.json", {
      query: "?raw",
      import: "default",
      eager: true,
    }),
  )[0] ?? "{}",
) as { operations: { name: string; audiences: string[]; risk: string }[] };

const ITEM = "equipment.item";
const FAULT = "equipment.fault";
const MEMBER_TOOL = "x.equipment.reportFaultAsMember";

let admin: ActingUser;
let manager: ActingUser;
let floor: ActingUser;
let ann: CustomerPrincipal;
let bob: CustomerPrincipal;
let supplier: string;

const staff = (user: ActingUser): InvocationContext => ({
  actor: "human",
  user,
  origin: { surface: "ui" },
  db,
  extensionHost: shippedHost,
});
const outside = (principal: CustomerPrincipal | { kind: "public" }): OutsideInvocationContext => ({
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

/** What a call was refused with: its code, the inner code of a tool's refusal, and its text. */
async function refusal(call: Promise<unknown>) {
  try {
    await call;
  } catch (error) {
    const e = error as { code?: string; message?: string; details?: Record<string, unknown> };
    return {
      code: e.code,
      inner: (e.details?.code as string | undefined) ?? null,
      text: JSON.stringify({ code: e.code, message: e.message, details: e.details }),
    };
  }
  throw new Error("expected a refusal");
}
const notFound = (r: { code?: string; inner: string | null }) =>
  r.code === "not_found" || r.inner === "not_found";

async function staffAccount(name: string, permissions: string[]) {
  const id = `usr_${unique("q")}`;
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_user (id, name, email, email_verified, created_at, updated_at, role) VALUES (?, ?, ?, TRUE, ?, ?, 'member')",
    id,
    name,
    `${unique("q")}@example.com`,
    now,
    now,
  );
  const user = { id, email: "", name, role: "member" } as ActingUser;
  if (permissions.length) await run("user.setPermissions", { id, permissions }, staff(admin));
  return user;
}

type Rec = { id: string; values: Record<string, unknown> };
type Page = { items: Rec[]; nextCursor: string | null };

/** An item added by the admin, in service; listed for members unless said otherwise. */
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
          tag: unique("EQ-"),
          make: "Techno",
          model: "Run 700",
          serial: unique("SN"),
          cost: 4200.5,
          supplier,
          keeper: manager.id,
          notes: "Staff note: belt slips in the cold",
          warrantyUntil: "2099-01-01",
          listForMembers: "listed",
          ...extra,
        },
      },
      staff(admin),
    )
  ).id;
}

/**
 * The member tool's input, in its own words for the item: the spec names the report's fields
 * `item`, `description` and `severity`; the pack's staff report tools name the item `itemId`.
 */
let itemKey: "itemId" | "item" = "itemId";
const report = (
  principal: CustomerPrincipal | { kind: "public" },
  itemId: string,
  description: string,
  severity = "safety_risk",
  extra: Record<string, unknown> = {},
) =>
  run<Record<string, unknown>>(
    MEMBER_TOOL,
    { [itemKey]: itemId, description, severity, ...extra },
    outside(principal),
  );

/** The faults on an item, as stored. */
async function faultsOn(itemId: string) {
  const results = await rawSql.all<{
    id: string;
    item: string;
    description: string;
    severity: string;
    state: string;
    reporter: string | null;
  }>(
    "SELECT id, item, description, severity, state, reporter FROM x_equipment_fault WHERE item = ? ORDER BY created_at, id",
    itemId,
  );
  return results;
}

beforeAll(async () => {
  admin = await createAdmin();
  await run("extension.install", { id: "equipment", shipped: true }, staff(admin));
  await refreshSchemaRegistry(db.query);
  // Where items are: Location's options, added as an admin adds one from the field's picker.
  for (const label of ["Cardio floor", "Upstairs"]) {
    await run("fieldOptions.add", { object: ITEM, field: "location", label }, staff(admin));
  }
  manager = await staffAccount("Mo Manager", ["equipment:manage"]);
  floor = await staffAccount("Flo Floor", ["equipment:report"]);
  supplier = (
    await run<{ id: string }>("organisation.create", { name: unique("Gym Supply ") }, staff(admin))
  ).id;
  const a = await newCustomer(staff(admin), "ann", { givenName: "Annwyl" });
  ann = a.principal;
  bob = (await newCustomer(staff(admin), "bob")).principal;
  const row = await rawSql.first<{ manifest: string }>(
    "SELECT manifest FROM core_extensions WHERE id = ?",
    "equipment",
  );
  const tool = jsonColumn(row?.manifest ?? "{}").tools?.reportFaultAsMember;
  const keys = Object.keys(tool?.inputSchema?.properties ?? {});
  if (!keys.includes("itemId") && keys.includes("item")) itemKey = "item";
}, 180_000);

describe("a member reports a fault (AC 8, decision 3)", () => {
  it("a signed-in member reports a safety risk on a listed item: the fault is theirs, and the item stays in service", async () => {
    const bike = await newItem("Spin bike 7");
    await report(ann, bike, "The pedal crank wobbles when I stand up");
    const [fault, ...more] = await faultsOn(bike);
    expect(more).toEqual([]);
    expect(fault).toMatchObject({
      item: bike,
      description: "The pedal crank wobbles when I stand up",
      severity: "safety_risk",
      state: "reported",
      reporter: ann.personId,
    });
    const item = await run<Rec>("record.get", { object: ITEM, id: bike }, staff(admin));
    expect(item.values.state).toBe("in_service");
    expect(item.values.outSince ?? null).toBeNull();
    expect(item.values.outReason ?? null).toBeNull();
  });

  it("the member sees it in their own reports with its state, and the state follows the manager's triage", async () => {
    const rower = await newItem("Rower 2");
    await report(ann, rower, "Seat sticks halfway along the rail", "not_working");
    const faultId = (await faultsOn(rower))[0]?.id as string;
    const mine = await run<Page>("my.list", { object: FAULT, limit: 200 }, outside(ann));
    const found = mine.items.find((f) => f.id === faultId);
    expect(found?.values).toMatchObject({
      item: rower,
      description: "Seat sticks halfway along the rail",
      severity: "not_working",
      state: "reported",
    });
    // Only what the fault lets its reporter read: never who on staff, the report key or why closed.
    for (const key of Object.keys(found?.values ?? {})) {
      expect(["item", "description", "severity", "state", "createdAt"]).toContain(key);
    }
    await run("x.equipment.triage", { faultId, action: "acknowledge" }, staff(manager));
    const again = await run<Rec>("my.get", { object: FAULT, id: faultId }, outside(ann));
    expect(again.values.state).toBe("acknowledged");
  });

  it("a member cannot read another member's report, by list or by id", async () => {
    const press = await newItem("Leg press 1");
    await report(ann, press, "Safety pin will not lock in");
    const faultId = (await faultsOn(press))[0]?.id as string;
    const theirs = await run<Page>("my.list", { object: FAULT, limit: 200 }, outside(bob));
    expect(theirs.items.map((f) => f.id)).not.toContain(faultId);
    expect(
      notFound(await refusal(run("my.get", { object: FAULT, id: faultId }, outside(bob)))),
    ).toBe(true);
  });

  it("a member cannot set the reporter: a report naming someone else is refused or recorded as the caller's", async () => {
    const cable = await newItem("Cable column 3");
    try {
      await report(bob, cable, "Cable is fraying near the pulley", "safety_risk", {
        reporter: ann.personId,
      });
    } catch {
      // Refused outright: nothing is recorded.
      expect(await faultsOn(cable)).toEqual([]);
      return;
    }
    const faults = await faultsOn(cable);
    expect(faults).toHaveLength(1);
    expect(faults[0]?.reporter).toBe(bob.personId);
    const annSees = await run<Page>("my.list", { object: FAULT, limit: 200 }, outside(ann));
    expect(annSees.items.map((f) => f.id)).not.toContain(faults[0]?.id);
  });

  it("a report on an item not listed for members is refused as not found, and nothing is recorded", async () => {
    const sauna = await newItem("Sauna heater", { listForMembers: "not_listed" });
    expect(notFound(await refusal(report(ann, sauna, "Heater smells of burning")))).toBe(true);
    expect(await faultsOn(sauna)).toEqual([]);
  });

  it("a report on a retired item is refused (retiring unlists it), and nothing is recorded", async () => {
    const old = await newItem("Old treadmill");
    await run("x.equipment.retire", { itemId: old, reason: "Replaced" }, staff(manager));
    await refusal(report(ann, old, "Belt is torn right across"));
    expect(await faultsOn(old)).toEqual([]);
  });

  it("wrong input is refused and nothing is recorded: no words, or a severity that is not one", async () => {
    const mat = await newItem("Stretch mat stack");
    await refusal(report(ann, mat, ""));
    await refusal(report(ann, mat, "Torn mats on the stack", "catastrophic"));
    expect(await faultsOn(mat)).toEqual([]);
  });

  it("a visitor who is not signed in cannot report a fault", async () => {
    const bench = await newItem("Flat bench 4");
    await refusal(report({ kind: "public" }, bench, "Padding is split"));
    expect(await faultsOn(bench)).toEqual([]);
  });
});

describe("Out of order: what members read of the items (AC 9, decision 5)", () => {
  it("a listed item out of service is in the members' list with its name, location and since; nothing else of it", async () => {
    const listed = await newItem("Treadmill 9", { location: "upstairs" });
    const hidden = await newItem("Treadmill 10", { listForMembers: "not_listed" });
    const working = await newItem("Treadmill 11");
    for (const id of [listed, hidden]) {
      await run("x.equipment.takeOut", { itemId: id, reason: "Motor cuts out" }, staff(floor));
    }
    const page = await run<Page>(
      "my.list",
      {
        object: ITEM,
        filter: { and: [{ field: "state", op: "eq", value: "out_of_service" }] },
        limit: 200,
      },
      outside(ann),
    );
    const ids = page.items.map((i) => i.id);
    expect(ids).toContain(listed);
    expect(ids).not.toContain(hidden);
    expect(ids).not.toContain(working);
    const row = page.items.find((i) => i.id === listed);
    expect(row?.values).toMatchObject({
      name: "Treadmill 9",
      location: "upstairs",
      state: "out_of_service",
    });
    expect(row?.values.outSince).toBeTruthy();
    for (const key of Object.keys(row?.values ?? {})) {
      expect(["name", "category", "location", "state", "outSince"]).toContain(key);
    }
    const answer = JSON.stringify(page);
    for (const secret of ["4200", "Staff note", "Motor cuts out", "Techno", supplier, manager.id]) {
      expect(answer).not.toContain(secret);
    }
    expect(notFound(await refusal(run("my.get", { object: ITEM, id: hidden }, outside(ann))))).toBe(
      true,
    );
  });

  it("members read through my.list only: the staff tools stay closed to them, and the pack opens one customer write and nothing to the public", async () => {
    await refusal(run("x.equipment.register", {}, outside(ann)));
    const open = openOperations.operations.filter((o) => o.name.startsWith("x.equipment."));
    expect(open.map((o) => o.name)).toEqual([MEMBER_TOOL]);
    expect(open[0]?.audiences).toContain("customer");
    expect(open[0]?.audiences).not.toContain("public");
    expect(open[0]?.risk).toBe("write");
  });

  it("the members' out-of-order read takes as many statements at 500 listed items as at 20 (AC 17)", async () => {
    const category = "test_gear";
    const batch = (n: number, from: number) =>
      Array.from({ length: n }, (_, i) => ({
        name: `Listed tester ${from + i}`,
        category,
        tag: unique("LT-"),
        listForMembers: "listed",
      }));
    // Counted on a handle of its own (as today.test.ts's today.get): the file's handle also
    // carries what the faults reported above start in the background (their automation's runs,
    // queued), which may still be running beside the read.
    const read = async () => {
      const meter = meterDatabase();
      const outcome = await run(
        "my.list",
        {
          object: ITEM,
          filter: { and: [{ field: "state", op: "eq", value: "out_of_service" }] },
          limit: 50,
        },
        { ...outside(bob), db: meter.db },
      ).then(
        () => "ok",
        (e: { code?: string }) => String(e.code),
      );
      return { queries: meter.statements, outcome };
    };
    await run("record.createMany", { object: ITEM, records: batch(20, 0) }, staff(admin));
    const small = await read();
    for (let i = 20; i < 500; i += 48) {
      await run("record.createMany", { object: ITEM, records: batch(48, i) }, staff(admin));
    }
    const large = await read();
    expect(small.queries).toBeGreaterThan(0);
    expect(small.outcome).toBe("ok");
    expect(large.outcome).toBe("ok");
    expect(large.queries).toBe(small.queries);
  });
});

describe("erasing a member who reported a fault (AC 13)", () => {
  it("clears the reporter and their name and address in its words; the fault stays", async () => {
    const erased = await newCustomer(staff(admin), "erin", { givenName: "Eirlys" });
    const dumbbells = await newItem("Dumbbell rack");
    await report(
      erased.principal,
      dumbbells,
      `Eirlys here (${erased.email}): the top rail of the rack is loose`,
    );
    const faultId = (await faultsOn(dumbbells))[0]?.id as string;
    await run("person.erase", { id: erased.principal.personId }, staff(admin));
    const [kept] = await faultsOn(dumbbells);
    expect(kept?.id).toBe(faultId);
    expect(kept?.reporter ?? null).toBeNull();
    expect(kept?.description).not.toContain("Eirlys");
    expect(kept?.description).not.toContain(erased.email);
    expect(kept?.description).toContain("top rail of the rack is loose");
    // Ann's reports are untouched by someone else's erase.
    const annStill = await run<Page>("my.list", { object: FAULT, limit: 200 }, outside(ann));
    expect(annStill.items.length).toBeGreaterThan(0);
  });
});
