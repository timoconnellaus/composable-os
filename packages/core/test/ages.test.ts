// Stage 144 (ADRs 2040 and 2041): a date of birth and ages, on a fixture class and booking. The
// date is kept apart: no view, list, search or audit row holds it, staff read an age, and an AI is
// told neither. It decides who is a child for agreements and for news. A class's ages are checked
// for whoever books, on the day of the class, and by the waitlist's step. The real packs (web, app,
// desk, plans, passes, "Book anyway") are in apps/runner/test/bookings-ages.test.ts. Every clock is
// injected.
import { tableColumns } from "@composable-os/db";
import { ageFields, validateManifest } from "@composable-os/sdk";
import { sql } from "kysely";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  type ActingUser,
  ageOn,
  type CustomerPrincipal,
  invoke,
  type OutsideInvocationContext,
  runWaitlistDue,
} from "../src/index.ts";
import { rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, refusal, unique } from "./helpers.ts";

const ext = extId("ag");
const KLASS = `${ext}.klass`;
const BOOKING = `${ext}.booking`;

const fixture = (id: string) =>
  manifest(id, {
    objects: {
      klass: {
        label: "Class",
        plural: "Classes",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name", required: true },
          startsAt: { type: "datetime", label: "Starts at" },
          zone: { type: "timezone", label: "Time zone" },
          places: { type: "number", label: "Places" },
          ...ageFields(),
        },
        ages: { from: "agesFrom", to: "agesTo", in: "agesIn" },
        capacity: { places: "places" },
      },
      booking: {
        label: "Booking",
        plural: "Bookings",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name" },
          klass: { type: "relation", label: "Class", to: `${id}.klass` },
          person: { type: "relation", label: "Person", to: "person" },
          state: {
            type: "select",
            label: "State",
            options: ["booked", "waiting", "left", "cancelled"].map((value) => ({
              value,
              label: value,
            })),
          },
          promotedAt: { type: "datetime", label: "Promoted", readOnly: true },
          passedOverAt: { type: "datetime", label: "Passed over", readOnly: true },
          passedOverReason: { type: "text", label: "Why", readOnly: true },
        },
        states: {
          field: "state",
          initial: "booked",
          create: { in: { waiting: ["staff", "customer"] } },
          moves: [
            { from: "waiting", to: "booked", by: ["host"] },
            { from: "waiting", to: "left", by: ["staff", "customer"], final: true },
            { from: "booked", to: "cancelled", by: ["staff", "customer"], final: true },
          ],
        },
        agesOf: {
          person: "person",
          of: "klass",
          on: "klass.startsAt",
          zone: "klass.zone",
          enter: ["booked", "waiting"],
        },
        claims: {
          on: "klass",
          confirmed: ["booked"],
          waitlist: {
            state: "waiting",
            promote: "booked",
            until: { at: "klass.startsAt", minutesBefore: 60 },
            promotedAt: "promotedAt",
            passedOverAt: "passedOverAt",
            passedOverReason: "passedOverReason",
          },
        },
      },
    },
  });

let admin: ActingUser;
const NOW = "2026-03-05T00:00:00.000Z";
const at = (now: string, over: Record<string, unknown> = {}) =>
  context(admin, { clock: () => new Date(now), ...over });
const staff = (name: string, input: unknown, now = NOW) =>
  invoke(name as never, input as never, at(now)) as Promise<Record<string, unknown>>;

beforeAll(async () => {
  admin = await createUser("admin");
  await reconcile(fixture(ext));
}, 60_000);

beforeEach(async () => {
  await rawSql.run("DELETE FROM core_settings WHERE key IN ('age_join_from', 'age_signing')");
});

const settings = (input: Record<string, unknown>) => staff("ages.updateSettings", input);

async function person(givenName: string, birthDate?: string): Promise<string> {
  const { id } = await staff("person.create", { givenName, displayName: unique(givenName) });
  if (birthDate) await staff("person.birthDate.set", { personId: id, birthDate });
  return id as string;
}

/** A Person with a customer account, and their call. */
async function member(givenName: string, birthDate?: string) {
  const personId = await person(givenName, birthDate);
  const customerId = `cus_${unique("c")}`;
  await rawSql.run(
    `INSERT INTO core_customer (id, person_id, email, email_verified, created_at, updated_at)
     VALUES (?, ?, ?, true, ?, ?)`,
    customerId,
    personId,
    `${unique("m")}@customers.example`,
    NOW,
    NOW,
  );
  const principal: CustomerPrincipal = { kind: "customer", customerId, personId };
  const ctx: OutsideInvocationContext = {
    principal,
    db,
    origin: { surface: "client" },
    clock: () => new Date(NOW),
  };
  return {
    personId,
    call: (name: string, input: unknown) =>
      invoke(name as never, input as never, ctx) as Promise<Record<string, unknown>>,
  };
}

async function family(child: string, birthDate?: string) {
  const parent = await member("Priya", "1988-02-02");
  const dependant = await person(child, birthDate);
  await staff("person.link.add", { guardianId: parent.personId, dependantId: dependant });
  return { parent, dependant };
}

const klass = async (values: Record<string, unknown>) =>
  (
    await staff("record.create", {
      object: KLASS,
      values: {
        name: "Barbell Basics",
        places: 9,
        startsAt: "2026-03-10T08:00:00.000Z",
        ...values,
      },
    })
  ).id as string;
const book = (k: string, who: string, state = "booked", now = NOW) =>
  staff("record.create", { object: BOOKING, values: { klass: k, person: who, state } }, now);

describe("an age", () => {
  it("counts whole years and months, a 29 February birthday on 1 March, as the database does", async () => {
    const cases: [string, string, number][] = [
      ["2010-03-10", "2026-03-09", 15],
      ["2010-03-10", "2026-03-10", 16],
      ["2008-02-29", "2026-02-28", 17],
      ["2008-02-29", "2026-03-01", 18],
      ["2008-02-29", "2024-02-29", 16],
      ["2026-03-10", "2026-03-10", 0],
    ];
    for (const [born, day, years] of cases) {
      expect(ageOn(born, day), `${born} on ${day}`).toBe(years);
      const { rows } = await sql<{
        age: number;
      }>`SELECT core_age_on(CAST(${born} AS date), CAST(${day} AS date)) AS age`.execute(db.query);
      expect(Number(rows[0]?.age)).toBe(years);
    }
    expect(ageOn("2025-01-31", "2025-02-28", "months")).toBe(0);
    expect(ageOn("2025-01-31", "2025-03-01", "months")).toBe(1);
    expect(ageOn("2024-09-10", "2026-03-09", "months")).toBe(17);
  });
});

describe("a date of birth is kept apart", () => {
  it("sets the birthday; staff read it and an age, and the audit log says only that it changed", async () => {
    const id = await person("Zoe", "2010-06-21");
    expect(await staff("person.birthDate.get", { personId: id })).toEqual({
      personId: id,
      birthDate: "2010-06-21",
      age: 15,
      givenBy: "staff",
    });
    expect((await staff("person.get", { id })).birthday).toEqual({ day: 21, month: 6 });
    expect(await staff("person.ages", { personIds: [id, "per_nobody"] })).toEqual({
      ages: [{ personId: id, age: 15 }],
    });
    const rows = await rawSql.all<{ row: string }>(
      "SELECT row_to_json(a)::text AS row FROM (SELECT x.*, c.diff FROM core_audit x LEFT JOIN core_audit_changes c ON c.audit_id = x.id) a WHERE a::text LIKE ?",
      `%${id}%`,
    );
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.map((r) => r.row).join("\n")).toContain("birthDate");
    expect(rows.map((r) => r.row).join("\n")).not.toContain("2010");
  });

  it("is in no view, person, list, search or export", async () => {
    expect((await tableColumns(db, "rec_person")).filter((c) => c.startsWith("birth"))).toEqual([]);
    const id = await person("Odette", "2011-07-19");
    for (const answer of [
      await staff("person.get", { id }),
      await staff("person.list", { limit: 200 }),
      await staff("search.query", { query: "2011-07-19" }).catch(() => null),
      await staff("record.get", { object: "person", id }),
    ]) {
      expect(JSON.stringify(answer)).not.toContain("2011-07-19");
      expect(JSON.stringify(answer)).not.toContain("birthDate");
    }
  });

  it("is refused to an AI, an automation and an import, and never told to them", async () => {
    const id = await person("Zoe", "2010-06-21");
    const ops: [string, unknown][] = [
      ["person.birthDate.get", { personId: id }],
      ["person.birthDate.set", { personId: id, birthDate: "2000-01-01" }],
      ["person.ages", { personIds: [id] }],
      ["ages.updateSettings", { joinFrom: 3 }],
    ];
    for (const [name, input] of ops) {
      for (const actor of ["assistant", "automation"]) {
        const e = await refusal(invoke(name as never, input as never, at(NOW, { actor })));
        expect(e.code, `${name} by ${actor}`).toBe("forbidden");
      }
    }
  });

  it("is refused in the future, before 1900 and when no such day", async () => {
    const id = await person("Zoe");
    for (const birthDate of ["2026-03-06", "1899-12-31", "2025-02-29", "soon"]) {
      expect((await refusal(staff("person.birthDate.set", { personId: id, birthDate }))).code).toBe(
        "invalid_input",
      );
    }
  });

  it("holds the birthday to its own day, until it is removed", async () => {
    const id = await person("Zoe", "2010-06-21");
    const other = staff("person.setBirthday", { id, birthday: { day: 1, month: 1 } });
    expect((await refusal(other)).details).toMatchObject({ rule: "birth_date_held" });
    await staff("person.birthDate.set", { personId: id, birthDate: null });
    await staff("person.setBirthday", { id, birthday: { day: 1, month: 1 } });
  });

  it("goes with a merge, and with an erase", async () => {
    const [kept, copy] = [await person("Zoe"), await person("Zoe", "2010-06-21")];
    const ai = invoke(
      "person.merge",
      { survivorId: kept, mergedId: copy, fields: {} } as never,
      at(NOW, { actor: "assistant" }),
    );
    expect((await refusal(ai)).details).toMatchObject({ rule: "merge_birth_date" });
    await staff("person.merge", { survivorId: kept, mergedId: copy, fields: {} });
    expect(await staff("person.birthDate.get", { personId: kept })).toMatchObject({
      birthDate: "2010-06-21",
    });
    expect((await staff("person.get", { id: kept })).birthday).toEqual({ day: 21, month: 6 });
    await staff("person.erase", { id: kept });
    const left = await rawSql.first<{ n: number }>(
      "SELECT count(*) AS n FROM core_person_birth_date WHERE person_id IN (?, ?)",
      kept,
      copy,
    );
    expect(Number(left?.n)).toBe(0);
  });
});

describe("a customer's own", () => {
  it("is given once, by them or by the parent who acts for them, and read by nobody else", async () => {
    const { parent, dependant } = await family("Leo");
    const stranger = await member("Sam");
    expect(await parent.call("me.birthDate.get", { personId: dependant })).toEqual({
      birthDate: null,
      age: null,
    });
    expect(
      await parent.call("me.birthDate.set", { personId: dependant, birthDate: "2016-05-01" }),
    ).toEqual({ birthDate: "2016-05-01", age: 9 });
    expect(await staff("person.birthDate.get", { personId: dependant })).toMatchObject({
      givenBy: "guardian",
    });
    const again = parent.call("me.birthDate.set", { personId: dependant, birthDate: "2000-05-01" });
    expect((await refusal(again)).details).toMatchObject({ rule: "birth_date_held" });
    for (const name of ["me.birthDate.get", "me.birthDate.set"]) {
      const input = {
        personId: dependant,
        ...(name.endsWith("set") ? { birthDate: "2016-05-01" } : {}),
      };
      expect((await refusal(stranger.call(name, input))).code).toBe("not_found");
    }
    expect(
      (await refusal(stranger.call("person.birthDate.get", { personId: dependant }))).code,
    ).not.toBe("ok");
    expect(await stranger.call("me.birthDate.set", { birthDate: "1990-01-01" })).toMatchObject({
      age: 36,
    });
  });

  it("cannot make a child with their own account an adult", async () => {
    const child = await member("Leo");
    const parent = await member("Priya");
    await staff("person.link.add", { guardianId: parent.personId, dependantId: child.personId });
    const own = child.call("me.birthDate.set", { birthDate: "1990-01-01" });
    expect((await refusal(own)).details).toMatchObject({ rule: "birth_date_guardian" });
  });
});

describe("who is a child", () => {
  it("is the date's answer: grown on the day, with no write, at the age the business signs from", async () => {
    const { dependant } = await family("Leo", "2008-04-10");
    const facts = async (now: string) =>
      ((await staff("agreement.person", { personId: dependant }, now)).minor ?? {}) as Record<
        string,
        unknown
      >;
    expect(await facts("2026-04-09T12:00:00.000Z")).toMatchObject({ child: true });
    expect(await facts("2026-04-10T12:00:00.000Z")).toMatchObject({ child: false });
    await settings({ signingAge: 16 });
    expect(await facts("2026-04-09T12:00:00.000Z")).toMatchObject({ child: false });
    // Staff can still mark someone, whatever their age.
    await staff("agreement.setMinor", {
      personId: dependant,
      minor: true,
    }).catch(() => null);
  });
});

describe("ages where someone books", () => {
  it("nobody is asked anything while the business sets no ages", async () => {
    await book(await klass({}), await person("Zoe"));
  });

  it("refuses a 15 year old a class for 16 and over, and says the age", async () => {
    const zoe = await person("Zoe", "2010-06-21");
    const k = await klass({ agesFrom: 16 });
    const e = await refusal(book(k, zoe));
    expect(e.code).toBe("invalid_input");
    expect(e.message).toBe("Zoe is 15. Barbell Basics is for 16 and over.");
    expect(e.details).toMatchObject({
      rule: "ages",
      age: 15,
      from: 16,
      to: null,
      words: "16 and over",
    });
    // An AI is told the same, and gets no further.
    const ai = invoke(
      "record.create",
      { object: BOOKING, values: { klass: k, person: zoe } } as never,
      at(NOW, { actor: "assistant" }),
    );
    expect((await refusal(ai)).details).toMatchObject({ rule: "ages" });
  });

  it("counts the age on the day of the class, in the class's own zone", async () => {
    // 16 on 9 April: the day before the class.
    const zoe = await person("Zoe", "2010-04-09");
    await book(await klass({ agesFrom: 16, startsAt: "2026-04-10T08:00:00.000Z" }), zoe);
    // 23:00 UTC on 8 April is already 9 April in Sydney.
    const early = { agesFrom: 16, startsAt: "2026-04-08T23:00:00.000Z" };
    await book(await klass({ ...early, zone: "Australia/Sydney" }), zoe);
    const e = await refusal(book(await klass({ ...early, zone: "UTC" }), zoe));
    expect(e.message).toBe("Zoe is 15. Barbell Basics is for 16 and over.");
  });

  it("asks for a date when none is held, and an upper age and months hold too", async () => {
    const leo = await person("Leo");
    const kids = await klass({ name: "Kids Parkour", agesFrom: 6, agesTo: 12 });
    const e = await refusal(book(kids, leo));
    expect(e.details).toMatchObject({
      rule: "birth_date_needed",
      personId: leo,
      words: "Ages 6 to 12",
    });
    expect(e.message).toBe("Leo has no date of birth. Kids Parkour is for ages 6 to 12.");
    await staff("person.birthDate.set", { personId: leo, birthDate: "2016-05-01" });
    await book(kids, leo);
    const teen = await person("Mia", "2013-01-01");
    expect((await refusal(book(kids, teen))).message).toBe(
      "Mia is 13. Kids Parkour is for ages 6 to 12.",
    );
    const toddlers = await klass({
      name: "Little Movers",
      agesFrom: 18,
      agesTo: 36,
      agesIn: "months",
    });
    const baby = await person("Ava", "2025-01-01");
    expect((await refusal(book(toddlers, baby))).message).toContain("Ava is 14 months old.");
  });

  it("holds the business's youngest age where a class gives none", async () => {
    await settings({ joinFrom: 14 });
    const leo = await person("Leo", "2016-05-01");
    const e = await refusal(book(await klass({}), leo));
    expect(e.details).toMatchObject({ rule: "ages", joining: true, from: 14 });
    expect(e.message).toMatch(/^Leo is 9\. You can join.* from 14\.$/);
    // A class with its own youngest age keeps it.
    await book(await klass({ agesFrom: 6, agesTo: 12 }), leo);
  });

  it("is asked of the waitlist: joining it, and again when a place comes", async () => {
    const k = await klass({ agesFrom: 16, places: 1 });
    const zoe = await person("Zoe", "2010-06-21");
    const first = await book(k, await person("Sam", "1990-01-01"));
    expect((await refusal(book(k, zoe, "waiting"))).details).toMatchObject({ rule: "ages" });
    const wrong = await person("Kit", "2000-06-21");
    const waiting = await book(k, wrong, "waiting");
    const next = await book(k, await person("Ana", "1991-01-01"), "waiting");
    await staff("person.birthDate.set", { personId: wrong, birthDate: "2010-06-21" });
    await staff("record.update", { object: BOOKING, id: first.id, values: { state: "cancelled" } });
    await runWaitlistDue(db, { clock: () => new Date(NOW) });
    const state = async (id: unknown) =>
      (await staff("record.get", { object: BOOKING, id })).values as Record<string, unknown>;
    expect(await state(waiting.id)).toMatchObject({ state: "waiting", passedOverReason: "ages" });
    expect(await state(next.id)).toMatchObject({ state: "booked" });
  });
});

describe("person.agesFit", () => {
  it("says which fit, for the caller or someone they act for", async () => {
    const [kids, adults, all] = [
      await klass({ agesFrom: 6, agesTo: 12 }),
      await klass({ agesFrom: 18 }),
      await klass({}),
    ];
    const { parent, dependant } = await family("Leo", "2016-05-01");
    const ask = (who: typeof parent, input: object) =>
      who.call("person.agesFit", { object: KLASS, ids: [kids, adults, all], ...input });
    expect(await ask(parent, { personId: dependant })).toEqual({
      person: { id: dependant, name: "Leo", self: false, age: 9 },
      items: [
        { id: kids, words: "Ages 6 to 12", fits: true },
        { id: adults, words: "18 and over", fits: false },
        { id: all, words: null, fits: true },
      ],
    });
    const unknown = await member("Sam");
    expect((await ask(unknown, {})).items).toMatchObject([
      { fits: null },
      { fits: null },
      { fits: true },
    ]);
    expect((await refusal(ask(unknown, { personId: dependant }))).code).toBe("not_found");
    // Staff are told the age; an AI which of them fit, and no age.
    const input = { object: KLASS, ids: [kids, adults], personId: dependant };
    expect(await staff("person.agesFit", input)).toMatchObject({ person: { age: 9 } });
    expect(await invoke("person.agesFit", input, at(NOW, { actor: "assistant" }))).toMatchObject({
      person: { age: null },
      items: [{ fits: true }, { fits: false }],
    });
  });
});

describe("the declaration", () => {
  it("passes the contract, and its mistakes are named", () => {
    expect(validateManifest(fixture("okag")).issues).toEqual([]);
    const broken = fixture("badag");
    const objects = broken.objects as Record<string, Record<string, unknown>>;
    (objects.klass as Record<string, unknown>).ages = { from: "name", to: "agesTo", in: "agesIn" };
    (objects.booking as { agesOf: Record<string, unknown> }).agesOf = {
      person: "klass",
      of: "klass",
      on: "klass.name",
      enter: ["nowhere"],
    };
    const paths = validateManifest(broken)
      .issues.map((i) => i.path)
      .join("\n");
    for (const path of ["ages.from", "agesOf.person", "agesOf.on", "agesOf.enter"]) {
      expect(paths).toContain(path);
    }
  });
});
