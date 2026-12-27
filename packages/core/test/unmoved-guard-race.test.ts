// A write judged in a state holds at commit only if the record is still in it (the `unmoved`
// guard, migration 0670). Four rules read the record's state, and then counted its moves for the
// guard: `record.update { while }` (ADR 0865), a change to a field locked in another state (ADR
// 0865), a move to the Trash out of a state anyone may leave (ADR 0863), and a follower's return
// from the Trash onto its parent (ADR 0841). A move that committed between the two reads was
// judged as not made and counted as already made, so the guard held and the write went through.
// Each test commits that move at exactly that point, through a database handle whose count of a
// record's moves waits for it. (The same fault in a booking's create: attendance-platform.test.ts.)
import { beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, invoke } from "../src/index.ts";
import { rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, refusal, unique } from "./helpers.ts";

const ext = extId("unmoved");
const ITEM = `${ext}.item`;
const PARENT = `${ext}.parent`;
const CHILD = `${ext}.child`;

let admin: ActingUser;

beforeAll(async () => {
  admin = await createUser("admin");
  await reconcile(
    manifest(ext, {
      objects: {
        // Open, anyone may change it or put it in the Trash; held, only the host moves it on, its
        // amount is locked and it stays out of the Trash.
        item: {
          label: "Item",
          plural: "Items",
          titleField: "name",
          fields: {
            name: { type: "text", label: "Name", required: true },
            note: { type: "text", label: "Note" },
            amount: { type: "number", label: "Amount", lockedIn: ["held"] },
            state: {
              type: "select",
              label: "State",
              options: [
                { value: "open", label: "Open" },
                { value: "held", label: "Held" },
                { value: "done", label: "Done" },
              ],
            },
          },
          states: {
            field: "state",
            initial: "open",
            moves: [
              { from: "open", to: "held", by: ["staff"] },
              { from: "held", to: "done", by: ["host"], final: true },
            ],
          },
        },
        parent: {
          label: "Parent",
          plural: "Parents",
          titleField: "name",
          fields: {
            name: { type: "text", label: "Name", required: true },
            state: {
              type: "select",
              label: "State",
              options: [
                { value: "scheduled", label: "Scheduled" },
                { value: "cancelled", label: "Cancelled" },
              ],
            },
          },
          states: {
            field: "state",
            initial: "scheduled",
            moves: [{ from: "scheduled", to: "cancelled", by: ["staff"], final: true }],
          },
        },
        child: {
          label: "Child",
          plural: "Children",
          titleField: "name",
          fields: {
            name: { type: "text", label: "Name", required: true },
            parent: { type: "relation", label: "Parent", to: `${ext}.parent` },
            state: {
              type: "select",
              label: "State",
              options: [
                { value: "live", label: "Live" },
                { value: "void", label: "Void" },
              ],
            },
          },
          states: {
            field: "state",
            initial: "live",
            follows: { relation: "parent", when: { cancelled: "void" }, from: ["live"] },
            moves: [{ from: "live", to: "void", by: ["staff", "host"], final: true }],
          },
        },
      },
    } as never),
  );
}, 60_000);

const create = async (object: string, values: Record<string, unknown>) =>
  (await invoke("record.create", { object, values }, context(admin))).id as string;

async function stored(object: string, id: string) {
  const record = await invoke("record.get", { object, id }, context(admin));
  return record as { values: Record<string, unknown> };
}

/**
 * A context whose count of a record's moves waits for `meanwhile` to commit first, once: the
 * other write lands after the rule read the record's state and before its guard is counted.
 */
function racing(meanwhile: () => Promise<unknown>) {
  let ran = false;
  const once = async () => {
    if (ran) return;
    ran = true;
    await meanwhile();
  };
  const waits = <T extends object>(builder: T): T =>
    new Proxy(builder, {
      get(target, property) {
        const value = Reflect.get(target, property, target);
        if (typeof value !== "function") return value;
        return (...args: unknown[]) => {
          if (property === "execute" || property === "executeTakeFirst") {
            return once().then(() => value.apply(target, args));
          }
          const out = value.apply(target, args);
          return out && typeof out === "object" ? waits(out) : out;
        };
      },
    });
  const counted = <T extends object>(inner: T): T =>
    new Proxy(inner, {
      get(target, property) {
        const value = Reflect.get(target, property, target);
        if (typeof value !== "function") return value;
        if (property !== "selectFrom") return value.bind(target);
        return (table: string) => {
          const builder = (value as (name: string) => object).call(target, table);
          return table === "core_transition_history" ? waits(builder) : builder;
        };
      },
    });
  // A handler reads through the handle's `query`.
  const handle = new Proxy(db, {
    get(target, property) {
      const value = Reflect.get(target, property, target);
      if (property === "query") return counted(value as object);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  return { ctx: context(admin, { db: handle }), ran: () => ran };
}

const hold = (id: string) => () =>
  invoke("record.update", { object: ITEM, id, values: { state: "held" } }, context(admin));

describe("a move that commits between a rule's read of the state and its guard's count", () => {
  it("`while`: a write for an open record is not made on one held meanwhile", async () => {
    const id = await create(ITEM, { name: unique("Item") });
    const race = racing(hold(id));
    const out = await refusal(
      invoke(
        "record.update",
        { object: ITEM, id, values: { note: "only while open" }, while: "open" },
        race.ctx,
      ),
    );
    expect(race.ran()).toBe(true);
    expect(out.code).toBe("conflict");
    const after = await stored(ITEM, id);
    expect(after.values).toMatchObject({ state: "held", note: null });
  });

  it("a locked field: a change judged while open is not made on a record held meanwhile", async () => {
    const id = await create(ITEM, { name: unique("Item"), amount: 1 });
    const race = racing(hold(id));
    const out = await refusal(
      invoke("record.update", { object: ITEM, id, values: { amount: 2 } }, race.ctx),
    );
    expect(race.ran()).toBe(true);
    expect(out.code).toBe("conflict");
    const after = await stored(ITEM, id);
    expect(after.values).toMatchObject({ state: "held", amount: 1 });
  });

  it("a write that changes a lockable field and moves the record itself is still made", async () => {
    const id = await create(ITEM, { name: unique("Item"), amount: 1 });
    await invoke(
      "record.update",
      { object: ITEM, id, values: { amount: 2, state: "held" } },
      context(admin),
    );
    const after = await stored(ITEM, id);
    expect(after.values).toMatchObject({ state: "held", amount: 2 });
  });

  it("the Trash: a record held meanwhile stays out of it", async () => {
    const id = await create(ITEM, { name: unique("Item") });
    const race = racing(hold(id));
    const out = await refusal(invoke("record.delete", { object: ITEM, id }, race.ctx));
    expect(race.ran()).toBe(true);
    expect(out.code).toBe("conflict");
    const row = await rawSql.first<{ n: number }>(
      "SELECT count(*) AS n FROM core_audit_changes WHERE record_id = ? AND action = 'deleted'",
      id,
    );
    expect(Number(row?.n)).toBe(0);
    // Still there, and held.
    const after = await invoke("record.get", { object: ITEM, id }, context(admin));
    expect((after.values as Record<string, unknown>).state).toBe("held");
  });

  it("a follower back from the Trash: not live onto a parent cancelled meanwhile", async () => {
    const parent = await create(PARENT, { name: unique("Parent") });
    const child = await create(CHILD, { name: unique("Child"), parent });
    await invoke("record.delete", { object: CHILD, id: child }, context(admin));
    const race = racing(() =>
      invoke(
        "record.update",
        { object: PARENT, id: parent, values: { state: "cancelled" } },
        context(admin),
      ),
    );
    const out = await refusal(invoke("record.restore", { object: CHILD, id: child }, race.ctx));
    expect(race.ran()).toBe(true);
    expect(out.code).toBe("conflict");
    // Still in the Trash: nothing live follows the cancelled parent.
    const live = await invoke(
      "record.list",
      { object: CHILD, filter: { field: "parent", op: "eq", value: parent } },
      context(admin),
    );
    expect(live.items).toEqual([]);
  });
});

describe("`unchangedSince`: a write made from a copy someone read (ADR 0865, amended)", () => {
  type Stamped = { values: Record<string, unknown>; updatedAt: string };
  const read = (id: string) =>
    invoke("record.get", { object: ITEM, id }, context(admin)) as Promise<Stamped>;
  const note = (id: string, text: string, unchangedSince?: string) =>
    invoke(
      "record.update",
      { object: ITEM, id, values: { note: text }, ...(unchangedSince ? { unchangedSince } : {}) },
      context(admin),
    ) as Promise<Stamped>;

  it("is made on the record as it was read, and answers the stamp of the next", async () => {
    const id = await create(ITEM, { name: unique("Item") });
    const first = await note(id, "one", (await read(id)).updatedAt);
    const second = await note(id, "two", first.updatedAt);
    expect(second.values.note).toBe("two");
  });

  it("is refused, writing nothing, once someone else has changed the record", async () => {
    const id = await create(ITEM, { name: unique("Item") });
    const { updatedAt } = await read(id);
    await new Promise((done) => setTimeout(done, 5));
    await note(id, "theirs");
    const out = await refusal(note(id, "mine", updatedAt));
    expect(out).toMatchObject({ code: "conflict", details: { reason: "changed_meanwhile" } });
    expect((await read(id)).values.note).toBe("theirs");
  });

  it("is refused at commit when the other change lands after the read", async () => {
    const id = await create(ITEM, { name: unique("Item") });
    const { updatedAt } = await read(id);
    await new Promise((done) => setTimeout(done, 5));
    const race = racing(() => note(id, "theirs"));
    // `while` holds (the other write leaves the state), and its count is where the race lands.
    const out = await refusal(
      invoke(
        "record.update",
        { object: ITEM, id, values: { note: "mine" }, while: "open", unchangedSince: updatedAt },
        race.ctx,
      ),
    );
    expect(race.ran()).toBe(true);
    expect(out).toMatchObject({ code: "conflict", details: { reason: "changed_meanwhile" } });
    expect((await read(id)).values.note).toBe("theirs");
  });

  it("is refused when the record is put in the Trash meanwhile, and after it is restored", async () => {
    const id = await create(ITEM, { name: unique("Item") });
    const { updatedAt } = await read(id);
    const race = racing(() => invoke("record.delete", { object: ITEM, id }, context(admin)));
    const values = { note: "mine" };
    const out = await refusal(
      invoke(
        "record.update",
        { object: ITEM, id, values, while: "open", unchangedSince: updatedAt },
        race.ctx,
      ),
    );
    expect(race.ran()).toBe(true);
    expect(out.code).toBe("not_found");
    await invoke("record.restore", { object: ITEM, id }, context(admin));
    const later = await refusal(note(id, "mine", updatedAt));
    expect(later).toMatchObject({ code: "conflict", details: { reason: "changed_meanwhile" } });
  });

  it("lets one of two writes made at once through, never both", async () => {
    for (let round = 0; round < 10; round++) {
      const id = await create(ITEM, { name: unique("Item") });
      const { updatedAt } = await read(id);
      await new Promise((done) => setTimeout(done, 5));
      const both = await Promise.allSettled([note(id, "a", updatedAt), note(id, "b", updatedAt)]);
      const made = both.filter((r) => r.status === "fulfilled");
      expect(made).toHaveLength(1);
      expect((await read(id)).values.note).toBe(
        (made[0] as PromiseFulfilledResult<Stamped>).value.values.note,
      );
    }
  });

  it("is for an extension's records: a core record's stamp does not say what changed", async () => {
    const person = await invoke("person.create", { displayName: unique("P") }, context(admin));
    const out = await refusal(
      invoke(
        "record.update",
        {
          object: "person",
          id: (person as { id: string }).id,
          values: {},
          unchangedSince: "2026-01-01T00:00:00.000Z",
        },
        context(admin),
      ),
    );
    expect(out).toMatchObject({ code: "invalid_input", details: { field: "unchangedSince" } });
  });
});
