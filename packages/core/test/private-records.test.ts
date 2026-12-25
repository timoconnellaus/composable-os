// Records only their customer and the staff who look after them now read (ADR 2030), against a
// real Postgres: a gym's sessions, some of them a member's own. Every reader is asked: the
// record operations, search, SQL, counts, the audit log, a member's shared reads, and a write
// that would point at one.
import { validateManifest } from "@composable-os/sdk";
import { beforeAll, describe, expect, it } from "vitest";
import type { ObjectDefinition } from "../src/fields/types.ts";
import { type ActingUser, type CustomerPrincipal, getObject, invoke } from "../src/index.ts";
import { orgReader, visibleSource } from "../src/visibility/index.ts";
import { call, outside } from "./customer-fixtures.ts";
import { rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, unique } from "./helpers.ts";

const EXT = extId("gym");
const CARE = `${EXT}.care`;
const SLOT = `${EXT}.slot`;
const MOVE = `${EXT}.move`;
const WORD = unique("Zercher");

let admin: ActingUser;
let coach: ActingUser;
let other: ActingUser;
let a: CustomerPrincipal;
let b: CustomerPrincipal;
let care: string;
let own: string;
let plain: string;
let ownMove: string;
let bankMove: string;

const items = (outcome: Awaited<ReturnType<typeof call>>) => {
  if (!outcome.ok) throw new Error(JSON.stringify(outcome.error));
  return (outcome.value as { items: { id: string }[] }).items.map((i) => i.id);
};
const mine = (object: string, who: CustomerPrincipal) =>
  call("my.list", { object }, outside(who)).then(items);
const listed = async (object: string, who: ActingUser) =>
  (await invoke("record.list", { object }, context(who))).items.map((i) => i.id);
const refused = async (work: Promise<unknown>) => {
  try {
    await work;
  } catch (error) {
    return (error as { code?: string }).code;
  }
  return "allowed";
};
async function made(object: string, values: Record<string, unknown>, who: CustomerPrincipal) {
  const out = await call("fixture.myCreate", { object, values }, outside(who));
  if (!out.ok) throw new Error(JSON.stringify(out.error));
  return (out.value as { id: string }).id;
}
const create = async (object: string, values: Record<string, unknown>) =>
  (await invoke("record.create", { object, values }, context(admin))).id;
async function customer(label: string): Promise<CustomerPrincipal> {
  const person = await invoke(
    "person.create",
    { givenName: label, familyName: unique("Member") },
    context(admin),
  );
  return { kind: "customer", customerId: `cus_${unique(label)}`, personId: person.id };
}

const source = {
  type: "select" as const,
  label: "Source",
  options: [
    { value: "own", label: "Own" },
    { value: "import", label: "Import" },
  ],
};
const definition = manifest(EXT, {
  objects: {
    care: {
      label: "Care",
      plural: "Care",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name", required: true },
        person: { type: "relation", label: "Person", to: "person" },
        coach: { type: "user", label: "Coach", personApproves: true },
        state: {
          type: "select",
          label: "State",
          options: [
            { value: "active", label: "Active" },
            { value: "ended", label: "Ended" },
          ],
        },
      },
      states: {
        field: "state",
        initial: "active",
        moves: [
          { from: ["active"], to: "ended", by: ["staff"] },
          { from: ["ended"], to: "active", by: ["staff"] },
        ],
      },
      team: { person: "person", staff: ["coach"], live: ["active"] },
    },
    move: {
      label: "Move",
      plural: "Moves",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name", required: true },
        owner: { type: "relation", label: "Owner", to: "person" },
        source,
      },
      customer: {
        field: "owner",
        read: ["name", "source"],
        write: ["name", "source"],
        createOnly: ["source"],
        private: { field: "source", in: ["own"] },
      },
      signedIn: { read: ["name", "source"] },
    },
    kept: {
      label: "Kept",
      plural: "Kept",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name", required: true },
        person: { type: "relation", label: "Person", to: "person", required: true },
      },
      customer: { field: "person", read: ["name"], write: ["name"], private: "alone" },
    },
    aim: {
      label: "Aim",
      plural: "Aims",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name", required: true },
        person: { type: "relation", label: "Person", to: "person", required: true },
      },
      unique: [{ fields: ["person"] }],
      customer: { field: "person", read: ["name"], write: ["name"], private: "alone" },
    },
    slot: {
      label: "Slot",
      plural: "Slots",
      titleField: "label",
      fields: {
        label: { type: "text", label: "Label", required: true },
        person: { type: "relation", label: "Person", to: "person" },
        move: { type: "relation", label: "Move", to: `${EXT}.move` },
        source,
      },
      customer: {
        field: "person",
        read: ["label", "source", "move"],
        write: ["label", "source", "move"],
        createOnly: ["source"],
        private: { field: "source", in: ["own"] },
      },
    },
  },
} as never);

beforeAll(async () => {
  admin = await createUser("admin");
  coach = await createUser("member");
  other = await createUser("member");
  expect(validateManifest(definition).issues).toEqual([]);
  await reconcile(definition);
  a = await customer("Ana");
  b = await customer("Bea");
  care = await create(CARE, { name: "Ana's care", person: a.personId, coach: coach.id });
  plain = await create(SLOT, { label: "From a program", person: a.personId });
  bankMove = await create(MOVE, { name: "Back squat" });
  ownMove = await made(MOVE, { name: `${WORD} carry`, source: "own" }, a);
  own = await made(SLOT, { label: `${WORD} day`, source: "own", move: ownMove }, a);
});

describe("who reads a private record", () => {
  it("its customer, beside their other records, and no other customer", async () => {
    expect((await mine(SLOT, a)).sort()).toEqual([own, plain].sort());
    expect(await mine(SLOT, b)).toEqual([]);
    expect(await call("my.get", { object: SLOT, id: own }, outside(b))).toMatchObject({
      ok: false,
      error: { code: "not_found" },
    });
  });

  it("a record nobody owns stays shared with everyone, and a private one is not shared", async () => {
    expect((await mine(MOVE, a)).sort()).toEqual([bankMove, ownMove].sort());
    expect(await mine(MOVE, b)).toEqual([bankMove]);
    expect(await listed(MOVE, other)).toEqual([bankMove]);
  });

  it("the coach who looks after them now, and no other staff, an admin included", async () => {
    expect((await listed(SLOT, coach)).sort()).toEqual([own, plain].sort());
    for (const user of [other, admin]) {
      expect(await listed(SLOT, user)).toEqual([plain]);
      expect(await refused(invoke("record.get", { object: SLOT, id: own }, context(user)))).toBe(
        "not_found",
      );
    }
    // Nor the org's own reader: a digest, a scheduled job, an automation.
    const slot = getObject(SLOT) as ObjectDefinition;
    const rows = await db.query
      .selectFrom(visibleSource(orgReader(db.query), slot, "s"))
      .select("id")
      .execute();
    expect(rows.map((r) => String(r.id))).toEqual([plain]);
  });

  it("only its customer when it is theirs alone: not their coach", async () => {
    const kept = await made(`${EXT}.kept`, { name: `${WORD} to do again` }, a);
    expect(await mine(`${EXT}.kept`, a)).toEqual([kept]);
    expect(await mine(`${EXT}.kept`, b)).toEqual([]);
    for (const user of [coach, other, admin]) expect(await listed(`${EXT}.kept`, user)).toEqual([]);
  });

  it("stops with the coaching, at the next read", async () => {
    await invoke(
      "record.update",
      { object: CARE, id: care, values: { state: "ended" } },
      context(admin),
    );
    expect(await listed(SLOT, coach)).toEqual([plain]);
    await invoke(
      "record.update",
      { object: CARE, id: care, values: { state: "active" } },
      context(admin),
    );
    expect(await listed(SLOT, coach)).toContain(own);
  });

  it("nobody through search, SQL or its view's name", async () => {
    for (const user of [admin, other, coach]) {
      const found = await invoke("search.global", { query: WORD }, context(user));
      expect(JSON.stringify(found)).not.toContain(own);
      const view = `rec_x_${EXT}_slot`;
      const rows = await invoke("query.sql", { sql: `SELECT id FROM ${view}` }, context(user));
      expect(JSON.stringify(rows)).not.toContain(own);
      expect(
        await refused(
          invoke("query.sql", { sql: `SELECT id FROM own_x_${EXT}_slot` }, context(user)),
        ),
      ).not.toBe("allowed");
    }
  });

  it("nobody through the audit log or its history, which keep none of its words", async () => {
    const log = await invoke("audit.list", { limit: 200 }, context(admin));
    expect(JSON.stringify(log)).not.toContain(own);
    expect(JSON.stringify(log)).not.toContain(WORD);
    for (const user of [admin, coach]) {
      const history = await invoke(
        "audit.listForRecord",
        { object: SLOT, recordId: own },
        context(user),
      );
      expect(history.items).toEqual([]);
    }
    const kept = await rawSql.all<{ n: number }>(
      `SELECT count(*) AS n FROM core_audit WHERE CAST(input AS text) LIKE '%${WORD}%'`,
    );
    expect(Number(kept[0]?.n)).toBe(0);
  });

  it("only a person: no assistant, MCP client or automation working for that coach", async () => {
    for (const actor of ["assistant", "mcp", "automation"] as const) {
      const as = context(coach, { actor });
      const seen = (await invoke("record.list", { object: SLOT }, as)).items.map((i) => i.id);
      expect(seen, actor).toEqual([plain]);
      expect(await refused(invoke("record.get", { object: SLOT, id: own }, as)), actor).toBe(
        "not_found",
      );
    }
  });
});

describe("who writes one", () => {
  it("its customer changes it, and it stays private", async () => {
    const out = await call(
      "fixture.myUpdate",
      { object: SLOT, id: own, values: { label: `${WORD} evening` } },
      outside(a),
    );
    expect(out).toMatchObject({ ok: true });
    const open = await call(
      "fixture.myUpdate",
      { object: SLOT, id: own, values: { source: "import" } },
      outside(a),
    );
    expect(open.ok).toBe(false);
    const docs = await rawSql.all<{ n: number }>(
      `SELECT count(*) AS n FROM core_search_docs WHERE record_id = '${own}'`,
    );
    expect(Number(docs[0]?.n)).toBe(0);
  });

  it("no staff: not the coach who reads it, nor one made or turned private by staff", async () => {
    const values = { label: "Mine now" };
    expect(
      await refused(invoke("record.update", { object: SLOT, id: own, values }, context(coach))),
    ).toBe("forbidden");
    expect(await refused(invoke("record.delete", { object: SLOT, id: own }, context(coach)))).toBe(
      "forbidden",
    );
    expect(await refused(create(SLOT, { label: "x", person: a.personId, source: "own" }))).toBe(
      "forbidden",
    );
    expect(
      await refused(
        invoke(
          "record.update",
          { object: SLOT, id: plain, values: { source: "own" } },
          context(admin),
        ),
      ),
    ).toBe("forbidden");
  });

  it("nothing of anyone else's points at one", async () => {
    const values = { label: "x", person: b.personId, move: ownMove };
    expect(await refused(invoke("record.create", { object: SLOT, values }, context(coach)))).toBe(
      "invalid_input",
    );
    const theirs = await call(
      "fixture.myCreate",
      { object: SLOT, values: { label: "x", source: "own", move: ownMove } },
      outside(b),
    );
    expect(theirs).toMatchObject({ ok: false, error: { code: "not_found" } });
  });
});

describe("merging two people", () => {
  it("keeps the survivor's where only one may be, and moves the rest", async () => {
    const [keep, dup, bare] = [await customer("Kit"), await customer("Dee"), await customer("Bo")];
    const kept = await made(`${EXT}.aim`, { name: "Three a week" }, keep);
    await made(`${EXT}.aim`, { name: "Two a week" }, dup);
    const day = await made(SLOT, { label: "Dee's day", source: "own" }, dup);
    const merge = (survivorId: string, mergedId: string) =>
      invoke("person.merge", { survivorId, mergedId }, context(admin));
    await merge(keep.personId, dup.personId);
    expect(await mine(`${EXT}.aim`, keep)).toEqual([kept]);
    expect(await mine(SLOT, keep)).toEqual([day]);
    const rows = await rawSql.all<{ id: string }>(
      `SELECT id FROM x_${EXT}_aim WHERE person = ? AND deleted_at IS NOT NULL`,
      keep.personId,
    );
    expect(rows).toHaveLength(1);
    // A survivor with none takes the duplicate's.
    await merge(bare.personId, keep.personId);
    expect(await mine(`${EXT}.aim`, bare)).toEqual([kept]);
  });
});

describe("erasing the person", () => {
  it("deletes their private records, whether or not the relation is required", async () => {
    await invoke("person.erase", { id: a.personId, confirm: true } as never, context(admin));
    for (const [table, id] of [
      ["slot", own],
      ["move", ownMove],
    ]) {
      const left = await rawSql.all(`SELECT id FROM x_${EXT}_${table} WHERE id = '${id}'`);
      expect(left).toEqual([]);
    }
    const bank = await rawSql.all(`SELECT id FROM x_${EXT}_move WHERE id = '${bankMove}'`);
    expect(bank).toHaveLength(1);
  });
});

describe("the contract", () => {
  const withSlot = (change: (slot: Record<string, unknown>) => void) => {
    const copy = structuredClone(definition) as unknown as {
      objects: Record<string, Record<string, unknown>>;
    };
    change(copy.objects.slot as Record<string, unknown>);
    return validateManifest(copy as never).issues.map((i) => i.path);
  };
  it("refuses a rule that could leak or change", () => {
    const at = "objects.slot.customer.private";
    expect(
      withSlot((s) => {
        (s.customer as Record<string, unknown>).createOnly = [];
      }),
    ).toContain(`${at}.field`);
    expect(
      withSlot((s) => {
        (s.customer as Record<string, unknown>).guardians = { write: true };
      }),
    ).toContain(at);
    expect(
      withSlot((s) => {
        (s.customer as Record<string, unknown>).private = { field: "label", in: ["x"] };
      }),
    ).toContain(`${at}.field`);
    expect(
      withSlot((s) => {
        (s.customer as Record<string, unknown>).private = { field: "source", in: ["gone"] };
      }),
    ).toContain(`${at}.in.0`);
    // Removing only what is private means nothing where nothing is.
    expect(
      withSlot((s) => {
        const customer = s.customer as Record<string, unknown>;
        customer.private = undefined;
        customer.delete = "private";
      }),
    ).toContain("objects.slot.customer.delete");
  });
});
