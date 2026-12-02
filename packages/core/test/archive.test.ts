// Archive (spec 86 Part G): the reconciler adds a host-kept `archivedAt` to every library and sold
// object's table (no core migration); record.archive and record.unarchive set it; an archived
// record is left out of pickers (record.list, unless asked for) and of what customers and the
// public read through the visibility seam, and kept where it was used: a customer still reads it
// through their own record that points to it.
import type { Kysely } from "kysely";
import { beforeAll, describe, expect, it } from "vitest";
import { getObject } from "../src/fields/index.ts";
import {
  type ActingUser,
  type CustomerPrincipal,
  invoke,
  type Principal,
  refreshSchemaRegistry,
  visibleSource,
} from "../src/index.ts";
import { call, outside } from "./customer-fixtures.ts";
import { columns, extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, refusal, unique } from "./helpers.ts";

const id = extId("arch");
let member: ActingUser;

beforeAll(async () => {
  member = await createUser("member");
  await reconcile(
    manifest(id, {
      objects: {
        exercise: {
          role: "library",
          label: "Exercise",
          plural: "Exercises",
          titleField: "name",
          fields: { name: { type: "text", label: "Name", required: true } },
          public: { read: ["name"] },
        },
        room: {
          role: "setup",
          label: "Room",
          plural: "Rooms",
          titleField: "name",
          fields: { name: { type: "text", label: "Name", required: true } },
        },
      },
    } as never),
  );
  await refreshSchemaRegistry(db.query);
});

const names = async (archived?: "hide" | "include" | "only") => {
  const page = await invoke(
    "record.list",
    { object: `${id}.exercise`, limit: 200, ...(archived ? { archived } : {}) },
    context(member),
  );
  return page.items.map((item) => item.title);
};

const publicNames = async () => {
  const principal: Principal = { kind: "public" };
  const source = visibleSource({ principal }, await object());
  // biome-ignore lint/suspicious/noExplicitAny: an x_* view is not in CoreDatabase.
  const rows = await (db.query as Kysely<any>).selectFrom(source).selectAll().execute();
  return rows.map((row) => (row as Record<string, unknown>).name);
};

async function object() {
  const found = getObject(`${id}.exercise`);
  if (!found) throw new Error("no exercise object");
  return found;
}

describe("archive (spec 86 Part G)", () => {
  it("adds archivedAt to a library or sold object's table, and not to a set-up one", async () => {
    expect(await columns(`x_${id}_exercise`)).toContain("archived_at");
    expect(await columns(`x_${id}_room`)).not.toContain("archived_at");
    const info = await invoke("schema.objects", { object: `${id}.exercise` }, context(member));
    expect(info.objects[0]?.role).toBe("library");
    expect(info.objects[0]?.fields.find((f) => f.name === "archivedAt")).toMatchObject({
      type: "datetime",
      readOnly: true,
    });
  });

  it("archives and brings back a record, recorded as a change, and never by record.update", async () => {
    const squat = await invoke(
      "record.create",
      { object: `${id}.exercise`, values: { name: unique("Squat") } },
      context(member),
    );
    const archived = await invoke(
      "record.archive",
      { object: `${id}.exercise`, id: squat.id },
      context(member),
    );
    expect(archived.values.archivedAt).toEqual(expect.any(String));
    // Archiving twice changes nothing.
    const again = await invoke(
      "record.archive",
      { object: `${id}.exercise`, id: squat.id },
      context(member),
    );
    expect(again.values.archivedAt).toBe(archived.values.archivedAt);
    const back = await invoke(
      "record.unarchive",
      { object: `${id}.exercise`, id: squat.id },
      context(member),
    );
    expect(back.values.archivedAt).toBeNull();
    const refused = await refusal(
      invoke(
        "record.update",
        {
          object: `${id}.exercise`,
          id: squat.id,
          values: { archivedAt: new Date().toISOString() },
        },
        context(member),
      ),
    );
    expect(refused.message).toContain("cannot be written");
  });

  it("refuses to archive a set-up object's record", async () => {
    const room = await invoke(
      "record.create",
      { object: `${id}.room`, values: { name: unique("Studio") } },
      context(member),
    );
    const refused = await refusal(
      invoke("record.archive", { object: `${id}.room`, id: room.id }, context(member)),
    );
    expect(refused.message).toContain("only a library's or a sold object's records are");
  });

  it("leaves an archived record out of pickers unless asked for", async () => {
    const kept = unique("Lunge");
    const gone = unique("Burpee");
    await invoke(
      "record.create",
      { object: `${id}.exercise`, values: { name: kept } },
      context(member),
    );
    const burpee = await invoke(
      "record.create",
      { object: `${id}.exercise`, values: { name: gone } },
      context(member),
    );
    await invoke("record.archive", { object: `${id}.exercise`, id: burpee.id }, context(member));
    expect(await names()).toContain(kept);
    expect(await names()).not.toContain(gone);
    expect(await names("include")).toEqual(expect.arrayContaining([kept, gone]));
    expect(await names("only")).toContain(gone);
    expect(await names("only")).not.toContain(kept);
  });

  it("hides an archived record from the public, and shows it again when brought back", async () => {
    const name = unique("Plank");
    const plank = await invoke(
      "record.create",
      { object: `${id}.exercise`, values: { name } },
      context(member),
    );
    expect(await publicNames()).toContain(name);
    await invoke("record.archive", { object: `${id}.exercise`, id: plank.id }, context(member));
    expect(await publicNames()).not.toContain(name);
    await invoke("record.unarchive", { object: `${id}.exercise`, id: plank.id }, context(member));
    expect(await publicNames()).toContain(name);
  });
});

describe("archive and a signed-in customer (spec 86 Part G)", () => {
  const EXT = extId("archc");
  const PLAN = `${EXT}.plan`;
  const PASS = `${EXT}.pass`;
  let a: CustomerPrincipal;
  let b: CustomerPrincipal;
  let held: string;
  let unheld: string;
  let pass: string;

  async function customer(label: string): Promise<CustomerPrincipal> {
    const person = await invoke(
      "person.create",
      { givenName: label, familyName: unique("Customer") },
      context(member),
    );
    return { kind: "customer", customerId: `cus_${unique(label)}`, personId: person.id };
  }
  const listed = async (object: string, who: CustomerPrincipal) => {
    const outcome = await call("fixture.myList", { object, limit: 50 }, outside(who));
    if (!outcome.ok) throw new Error(JSON.stringify(outcome));
    return (outcome.value as { items: { id: string; values: Record<string, unknown> }[] }).items;
  };

  beforeAll(async () => {
    await reconcile(
      manifest(EXT, {
        objects: {
          // Sold: every signed-in customer reads the plans on offer, and a holder their own.
          plan: {
            role: "sold",
            label: "Plan",
            plural: "Plans",
            titleField: "name",
            fields: { name: { type: "text", label: "Name", required: true } },
            signedIn: { read: ["name"] },
            customerVia: { from: PASS, field: "plan", read: ["name"] },
          },
          // A customer's own record pointing at a plan.
          pass: {
            role: "log",
            label: "Pass",
            plural: "Passes",
            titleField: "code",
            fields: {
              code: { type: "text", label: "Code", required: true },
              holder: { type: "relation", label: "Holder", to: "person" },
              plan: { type: "relation", label: "Plan", to: PLAN },
            },
            customer: { field: "holder", read: ["code", "plan"], write: [] },
          },
        },
      } as never),
    );
    a = await customer("A");
    b = await customer("B");
    held = (
      await invoke(
        "record.create",
        { object: PLAN, values: { name: "Ten visits" } },
        context(member),
      )
    ).id;
    unheld = (
      await invoke("record.create", { object: PLAN, values: { name: "Day pass" } }, context(member))
    ).id;
    pass = (
      await invoke(
        "record.create",
        { object: PASS, values: { code: unique("pass"), holder: a.personId, plan: held } },
        context(member),
      )
    ).id;
  });

  it("hides an archived record from customers, who still read it through their own record", async () => {
    const ids = async (who: CustomerPrincipal) => (await listed(PLAN, who)).map((p) => p.id);
    expect(await ids(a)).toEqual(expect.arrayContaining([held, unheld]));
    expect(await ids(b)).toEqual(expect.arrayContaining([held, unheld]));

    for (const id of [held, unheld]) {
      await invoke("record.archive", { object: PLAN, id }, context(member));
    }
    // Neither is on offer any more: B, who holds neither, reads neither.
    expect(await ids(b)).not.toContain(held);
    expect(await ids(b)).not.toContain(unheld);
    // A still reads the plan their pass is for, and not the other.
    const seen = await listed(PLAN, a);
    expect(seen.map((p) => p.id)).toContain(held);
    expect(seen.map((p) => p.id)).not.toContain(unheld);
    expect(seen.find((p) => p.id === held)?.values).toMatchObject({ name: "Ten visits" });
    // And their own pass, pointing at it, is kept.
    const passes = await listed(PASS, a);
    expect(passes.find((p) => p.id === pass)?.values).toMatchObject({ plan: held });

    // Brought back, it is on offer again.
    await invoke("record.unarchive", { object: PLAN, id: unheld }, context(member));
    expect(await ids(b)).toContain(unheld);
  });
});
