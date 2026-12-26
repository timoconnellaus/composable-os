// Private records sent to the staff who look after their customer (ADR 2360): a member's weekly
// update, which the coach they sent it to reads and answers, and nobody else does. And the two
// reads a pack's weekly work needs of the host: who is on leave (ADR 2361), and the crisis line of
// the business's country (ADR 2362). Against a real Postgres.
import { validateManifest } from "@composable-os/sdk";
import { beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, type CustomerPrincipal, invoke } from "../src/index.ts";
import { call, outside } from "./customer-fixtures.ts";
import { rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, refusal, unique } from "./helpers.ts";

const EXT = extId("club");
const CARE = `${EXT}.care`;
const NOTE = `${EXT}.note`;
const WORD = unique("Tired");
const ANSWER = unique("Rest");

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
    note: {
      label: "Note",
      plural: "Notes",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name", required: true },
        person: { type: "relation", label: "Person", to: "person", required: true },
        coach: { type: "user", label: "Sent to" },
        also: { type: "user", label: "Also shown to" },
        reply: { type: "text", label: "Reply" },
      },
      customer: {
        field: "person",
        read: ["name", "coach", "also", "reply"],
        write: ["name", "coach", "also"],
        private: true,
        adults: true,
        carers: { named: ["coach", "also"], write: ["reply"] },
      },
    },
  },
} as never);

let admin: ActingUser;
let coach: ActingUser;
let next: ActingUser;
let member: CustomerPrincipal;
let care: string;
let note: string;

const listed = async (who: ActingUser) =>
  (await invoke("record.list", { object: NOTE }, context(who))).items.map((i) => i.id);
const change = (who: ActingUser, values: Record<string, unknown>, over = {}) =>
  invoke("record.update", { object: NOTE, id: note, values }, context(who, over));
const byMember = async (values: Record<string, unknown>) => {
  const out = await call(
    "fixture.myUpdate",
    { object: NOTE, id: note, values },
    outside(member) as never,
  );
  if (!out.ok) throw new Error(JSON.stringify(out.error));
};

/** The pack as a release installs it. */
async function ship() {
  const at = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', '1.0.0', 'c1', ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET source = 'shipped'",
    EXT,
    JSON.stringify(definition),
    admin.id,
    at,
    at,
  );
}

beforeAll(async () => {
  admin = await createUser("admin");
  coach = await createUser("member");
  next = await createUser("member");
  expect(validateManifest(definition).issues).toEqual([]);
  await reconcile(definition);
  const person = await invoke(
    "person.create",
    { givenName: "Ana", familyName: unique("Member") },
    context(admin),
  );
  member = { kind: "customer", customerId: `cus_${unique("ana")}`, personId: person.id };
  const values = { name: "Ana's care", person: person.id, coach: coach.id };
  care = (await invoke("record.create", { object: CARE, values }, context(admin))).id;
  const made = await call(
    "fixture.myCreate",
    { object: NOTE, values: { name: WORD, coach: coach.id } },
    outside(member) as never,
  );
  if (!made.ok) throw new Error(JSON.stringify(made.error));
  note = (made.value as { id: string }).id;
});

describe("a private record sent to a coach", () => {
  it("is read by the coach it names while they look after its customer, and no other staff", async () => {
    expect(await listed(coach)).toEqual([note]);
    expect(await listed(next)).toEqual([]);
    expect(await listed(admin)).toEqual([]);
  });

  it("is answered by that coach, in the fields it names and no others", async () => {
    await change(coach, { reply: ANSWER });
    const mine = await call("my.get", { object: NOTE, id: note }, outside(member) as never);
    expect(mine).toMatchObject({ ok: true, value: { values: { reply: ANSWER } } });
    for (const values of [
      { name: "Changed" },
      { reply: "x", name: "Changed" },
      { also: next.id },
      { person: null },
    ]) {
      expect((await refusal(change(coach, values as never))).code).toBe("forbidden");
    }
    expect(
      (await refusal(invoke("record.delete", { object: NOTE, id: note }, context(coach)))).code,
    ).toBe("forbidden");
    expect((await refusal(change(admin, { reply: "x" }))).code).toBe("not_found");
  });

  it("is not read or answered by an assistant, an MCP client or an automation of theirs", async () => {
    for (const actor of ["assistant", "mcp", "automation"] as const) {
      const as = context(coach, { actor });
      expect((await invoke("record.list", { object: NOTE }, as)).items, actor).toEqual([]);
      expect((await refusal(change(coach, { reply: "x" }, { actor }))).code, actor).toBe(
        "not_found",
      );
    }
  });

  it("keeps neither the member's words nor the reply in the audit log", async () => {
    const like = (column: string) =>
      [ANSWER, WORD].map((word) => `CAST(${column} AS text) LIKE '%${word}%'`).join(" OR ");
    const kept = await rawSql.all<{ n: number }>(
      `SELECT (SELECT count(*) FROM core_audit WHERE ${["input", "result", "error"].map(like).join(" OR ")})
            + (SELECT count(*) FROM core_audit_changes WHERE ${like("diff")}) AS n`,
    );
    expect(Number(kept[0]?.n)).toBe(0);
  });

  it("is not a new coach's until its customer says so, and stops being the last one's", async () => {
    await invoke(
      "record.update",
      { object: CARE, id: care, values: { coach: next.id } },
      context(admin),
    );
    expect(await listed(coach)).toEqual([]);
    expect(await listed(next)).toEqual([]);
    await byMember({ also: next.id });
    expect(await listed(next)).toEqual([note]);
    expect(await listed(coach)).toEqual([]);
  });
});

describe("a private record nobody under 18 makes", () => {
  const permissions = { operations: ["record.adultMayKeep"] };
  const inTool = (who: ActingUser) => ({
    actor: "extension",
    extension: {
      id: EXT,
      permissions,
      tool: {
        operation: `x.${EXT}.ask`,
        risk: "read",
        calledBy: { account: who.id, actor: "human" },
      },
    },
  });
  const asPack = {
    actor: "automation",
    extension: { id: EXT, permissions },
    origin: { surface: "automation", automationId: `${EXT}.weekly` },
  };
  const ask = (who: ActingUser, personId: string, over: Record<string, unknown>) =>
    invoke("record.adultMayKeep", { object: NOTE, personId }, context(who, over as never));

  it("is refused by the host for a child, whoever asks, and says so to the pack first", async () => {
    const child = await invoke(
      "person.create",
      { givenName: "Leo", familyName: unique("Member") },
      context(admin),
    );
    const leo: CustomerPrincipal = {
      kind: "customer",
      customerId: `cus_${unique("leo")}`,
      personId: child.id,
    };
    const values = { name: "Leo's care", person: child.id, coach: coach.id };
    await invoke("record.create", { object: CARE, values }, context(admin));
    const make = () =>
      call(
        "fixture.myCreate",
        { object: NOTE, values: { name: "One", coach: coach.id } },
        outside(leo) as never,
      );
    expect(await make()).toMatchObject({ ok: true });
    expect(await ask(coach, child.id, inTool(coach))).toEqual({ may: true });

    await invoke("agreement.setMinor", { personId: child.id, minor: true }, context(admin));
    expect(await make()).toMatchObject({
      ok: false,
      error: { code: "forbidden", details: { rule: "adults_only" } },
    });
    expect(await ask(coach, child.id, inTool(coach))).toEqual({ may: false });
    // Of nobody they don't look after, and never outside the pack's own tool.
    expect((await refusal(ask(next, child.id, inTool(next)))).code).toBe("not_found");
    expect((await refusal(ask(coach, child.id, {}))).code).toMatch(
      /unknown_operation|forbidden|invalid_input/,
    );
  });

  it("is answered for a shipped pack's own automation, for anyone, and no other's", async () => {
    expect((await refusal(ask(admin, member.personId, asPack))).code).toBe("unknown_operation");
    await ship();
    expect(await ask(admin, member.personId, asPack)).toEqual({ may: true });
    const other = { ...asPack, extension: { ...asPack.extension, id: "nobodys" } };
    expect((await refusal(ask(admin, member.personId, other))).code).toBe("invalid_input");
  });
});

describe("the contract", () => {
  const issues = (carers: unknown, more: Record<string, unknown> = {}) => {
    const copy = structuredClone(definition) as unknown as {
      objects: { note: { customer: Record<string, unknown> } };
    };
    Object.assign(copy.objects.note.customer, { carers }, more);
    return validateManifest(copy as never).issues.map((i) => i.path);
  };
  const at = "objects.note.customer.carers";
  it("refuses a rule that would let staff change whose a record is, or the customer's words", () => {
    expect(issues({ named: ["name"] })).toContain(`${at}.named.0`);
    expect(issues({ write: ["gone"] })).toContain(`${at}.write.0`);
    expect(issues({ write: ["person"] })).toContain(`${at}.write.0`);
    expect(issues({ named: ["coach"], write: ["coach"] })).toContain(`${at}.write.0`);
    expect(issues({ write: ["name"] })).toContain(`${at}.write.0`);
    expect(issues({ write: ["reply"] }, { read: ["name"] })).toContain(`${at}.write.0`);
    expect(issues({ write: ["reply"] }, { private: "alone" })).toContain(at);
    expect(issues({ write: ["reply"] }, { private: undefined })).toContain(at);
    expect(issues(undefined, { private: undefined })).toContain("objects.note.customer.adults");
  });
});

describe("staffing.now", () => {
  const ask = (over: Record<string, unknown>, at?: string) =>
    invoke(
      "staffing.now",
      { accounts: [coach.id, next.id], ...(at ? { at } : {}) },
      context(admin, over as never),
    );
  const asPack = {
    actor: "automation",
    extension: { id: EXT, permissions: { operations: ["staffing.now"] } },
    origin: { surface: "automation", automationId: `${EXT}.weekly` },
  };

  it("tells a shipped pack's automation which accounts are on leave, and nobody else", async () => {
    const at = new Date().toISOString();
    await ship();
    const away = (account: string, kind: string) =>
      rawSql.run(
        "INSERT INTO core_staff_away (id, account_id, kind, note, starts_at, ends_at, zone, set_by, set_at) VALUES (?, ?, ?, 'private words', '2026-07-01T00:00:00.000Z', '2026-07-08T00:00:00.000Z', 'UTC', ?, ?)",
        unique("away"),
        account,
        kind,
        admin.id,
        at,
      );
    await away(coach.id, "leave");
    await away(next.id, "other");
    const told = (onLeave: string[]) => ({
      accounts: [coach, next]
        .map((c) => ({ account: c.id, name: c.name, onLeave: onLeave.includes(c.id) }))
        .sort((a, b) => (a.account < b.account ? -1 : 1)),
    });
    expect(await ask(asPack, "2026-07-03T08:00:00.000Z")).toEqual(told([coach.id]));
    expect(await ask(asPack, "2026-07-08T00:00:00.000Z")).toEqual(told([]));
    for (const over of [
      {},
      { actor: "assistant" },
      { actor: "mcp" },
      { actor: "automation" },
      { ...asPack, extension: { ...asPack.extension, id: "nobodys" } },
    ]) {
      expect((await refusal(ask(over, "2026-07-03T08:00:00.000Z"))).code).toMatch(
        /unknown_operation|forbidden/,
      );
    }
    await rawSql.run("UPDATE core_extensions SET source = 'runtime' WHERE id = ?", EXT);
    expect((await refusal(ask(asPack))).code).toBe("unknown_operation");
  });
});

describe("settings.helpLine", () => {
  it("answers the line of the business's country, to a member as to staff", async () => {
    await invoke("settings.update", { country: "NZ" }, context(admin));
    const line = await invoke("settings.helpLine", {}, context(coach));
    expect(line).toMatchObject({ country: "NZ", phone: "1737", emergency: "111" });
    expect(await invoke("settings.helpLine", {}, { principal: member, db } as never)).toEqual(line);
  });

  it("answers the directory of every country's where it has none", async () => {
    await invoke("settings.update", { country: "FR" }, context(admin));
    expect(await invoke("settings.helpLine", {}, context(coach))).toMatchObject({
      country: null,
      phone: null,
      url: "https://findahelpline.com",
    });
  });
});
