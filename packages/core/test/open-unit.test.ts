// The pipeline in an open unit (ADR 2601): several operations through one transaction. Every check
// stays the operation's own; here is what waits for the unit's end, and what outlives its undoing.
import { openUnit } from "@composable-os/db/open-unit";
import { beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, invoke, invokeByName, newId } from "../src/index.ts";
import { auditRows, context, createUser, db, refusal, timeline, unique } from "./helpers.ts";

let admin: ActingUser;
let note: string;
const open = () =>
  openUnit(db, 5_000, (what, error) => {
    throw new Error(what, { cause: error });
  });

beforeAll(async () => {
  admin = await createUser("admin");
  const person = await invoke("person.create", { displayName: unique("Member") }, context(admin));
  const made = await invoke(
    "activity.log",
    {
      type: "note",
      kindId: "nkd_note",
      level: "carers",
      body: "kept from most",
      links: [{ object: "person", id: person.id }],
    },
    context(admin),
  );
  note = made.id;
});

describe("operations in an open unit", () => {
  it("tell others once the unit is kept, and never when it is undone", async () => {
    const told: string[] = [];
    const inUnit = async (title: string, keep: boolean) => {
      const unit = await open();
      const ctx = {
        ...context(admin),
        db: unit.db,
        onCommitted: () => {
          told.push(title);
        },
      };
      const { id } = await invoke("task.create", { title }, ctx);
      expect(await invoke("task.get", { id }, ctx)).toMatchObject({ title });
      expect(told).not.toContain(title);
      await (keep ? unit.keep() : unit.undo("changed its mind"));
      return id;
    };
    const kept = await inUnit("kept", true);
    const undone = await inUnit("undone", false);
    expect(told).toEqual(["kept"]);
    expect(await invoke("task.get", { id: kept }, context(admin))).toMatchObject({ title: "kept" });
    expect(await refusal(invoke("task.get", { id: undone }, context(admin)))).toMatchObject({
      code: "not_found",
    });
    expect(await timeline("task", undone)).toEqual([]);
  });

  it("keep the record of a kept-back note read, though the unit is undone", async () => {
    const before = (await auditRows("activity.get", admin.id)).length;
    const unit = await open();
    const read = await invoke("activity.get", { id: note }, { ...context(admin), db: unit.db });
    expect(read).toMatchObject({ body: "kept from most" });
    await unit.undo("changed its mind");
    expect(await auditRows("activity.get", admin.id)).toHaveLength(before + 1);
  });

  it("are the listed ones only, whoever asks, and the refusal is recorded", async () => {
    const unit = await open();
    const ctx = { ...context(admin), db: unit.db };
    for (const [name, input] of [
      ["query.sql", { sql: "SELECT 1 AS one" }],
      ["person.create", { displayName: "Not in a unit" }],
      ["policy.set", { preset: "autonomous" }],
    ] as const) {
      expect(await refusal(invokeByName(name, input, ctx))).toMatchObject({
        code: expect.stringMatching(/forbidden|unknown_operation/),
      });
    }
    await unit.undo("done");
    expect((await auditRows("person.create", admin.id)).at(-1)).toMatchObject({
      outcome: "forbidden",
    });
  });

  it("are never a customer's", async () => {
    const unit = await open();
    const asked = invokeByName("record.list", { object: "person" }, {
      principal: { kind: "customer", userId: newId("user"), personId: newId("person") },
      origin: { surface: "client" },
      db: unit.db,
    } as never);
    expect(await refusal(asked)).toMatchObject({ details: { rule: "not_in_a_unit" } });
    await unit.undo("done");
  });
});
