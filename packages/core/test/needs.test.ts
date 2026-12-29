// Stage 157 (ADRs 2170 and 2171): a level or a skill before booking, on a fixture class, plan and
// levels pack. What a class needs is asked of whoever books, staff, a customer, a parent for a child
// and the waitlist's step; a level or higher, a range, a skill until it runs out, all or any, for
// everyone or under an age. The real packs are in apps/runner/test/bookings-needs.test.ts. Every
// clock is injected.
import { NEEDS, needsField, validateManifest } from "@composable-os/sdk";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  type ActingUser,
  type CustomerPrincipal,
  invoke,
  invokeByName,
  type OutsideInvocationContext,
  runWaitlistDue,
} from "../src/index.ts";
import { rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, refusal, unique } from "./helpers.ts";

const lv = extId("lv");
const bk = extId("bk");
const [SET, LEVEL, SKILL, STANDING, DONE] = ["set", "level", "skill", "standing", "done"].map(
  (name) => `${lv}.${name}`,
) as [string, string, string, string, string];
const KLASS = `${bk}.klass`;
const BOOKING = `${bk}.booking`;

const options = (...values: string[]) => values.map((value) => ({ value, label: value }));
const record = (id: string, as: string) => ({
  label: as,
  plural: `${as}s`,
  titleField: "name",
  fields: {
    name: { type: "text", label: "Name" },
    person: { type: "relation", label: "Person", to: "person" },
    set: { type: "relation", label: "Set", to: `${id}.set` },
    [as]: { type: "relation", label: "What", to: `${id}.${as}` },
    runsOut: { type: "date", label: "Runs out" },
    state: { type: "select", label: "State", options: options("given", "undone") },
  },
  states: {
    field: "state",
    initial: "given",
    moves: [{ from: "given", to: "undone", by: ["staff"], final: true }],
  },
  customer: {
    field: "person",
    read: ["name", "person", "set", as, "runsOut", "state"],
    write: [],
    guardians: { when: { via: "set", field: "parentsSee", in: ["yes"] } },
  },
});

const levels = (id: string) =>
  manifest(id, {
    objects: {
      set: {
        label: "Set",
        plural: "Sets",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name", required: true },
          parentsSee: {
            type: "select",
            label: "Parents see it",
            default: "yes",
            options: options("yes", "no"),
          },
        },
      },
      level: {
        label: "Level",
        plural: "Levels",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name", required: true },
          set: { type: "relation", label: "Set", to: `${id}.set` },
          order: { type: "number", label: "Order" },
        },
        needed: {
          by: `${id}.standing`,
          as: "level",
          person: "person",
          states: ["given"],
          in: "set",
          order: "order",
        },
      },
      skill: {
        label: "Skill",
        plural: "Skills",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name", required: true },
          set: { type: "relation", label: "Set", to: `${id}.set` },
        },
        needed: {
          by: `${id}.done`,
          as: "skill",
          person: "person",
          states: ["given"],
          in: "set",
          until: "runsOut",
        },
      },
      standing: record(id, "level"),
      done: record(id, "skill"),
    },
  } as never);

const classes = (id: string) =>
  manifest(id, {
    objects: {
      klass: {
        label: "Class",
        plural: "Classes",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name", required: true },
          startsAt: { type: "datetime", label: "Starts at" },
          places: { type: "number", label: "Places" },
          ...needsField(),
        },
        needs: NEEDS,
        capacity: { places: "places" },
        public: { read: ["name"] },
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
            options: options("booked", "waiting", "left", "cancelled"),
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
        customer: {
          field: "person",
          read: ["name", "klass", "person", "state"],
          write: ["klass"],
          guardians: { write: true },
        },
        agesOf: {
          person: "person",
          of: "klass",
          on: "klass.startsAt",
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
  } as never);

let admin: ActingUser;
const NOW = "2026-03-05T00:00:00.000Z";
const at = (now: string, over: Record<string, unknown> = {}) =>
  context(admin, { clock: () => new Date(now), ...over });
const staff = (name: string, input: unknown, now = NOW) =>
  invoke(name as never, input as never, at(now)) as Promise<Record<string, unknown>>;
const make = async (object: string, values: Record<string, unknown>) =>
  (await staff("record.create", { object, values })).id as string;

const belts: Record<string, string> = {};
let set: string;
let induction: string;
let intro: string;

beforeAll(async () => {
  admin = await createUser("admin");
  await reconcile(levels(lv));
  const booked = classes(bk);
  await reconcile(booked);
  // The pack as a shipped one, its tool open to customers.
  const book = { description: "Book", risk: "write", audiences: ["customer"] };
  await rawSql.run(
    "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', '1.0.0', 'c1', ?, ?, ?, ?)",
    bk,
    JSON.stringify({ ...booked, tools: { book } }),
    admin.id,
    NOW,
    NOW,
  );
}, 60_000);

beforeEach(async () => {
  set = await make(SET, { name: "Belts" });
  for (const [order, name] of ["White", "Yellow", "Orange", "Green"].entries()) {
    belts[name] = await make(LEVEL, { name: `${name} belt`, set, order });
  }
  const skills = await make(SET, { name: "Skills" });
  induction = await make(SKILL, { name: "Induction", set: skills });
  intro = await make(SKILL, { name: "Reformer Intro", set: skills });
});

async function person(givenName: string, birthDate?: string): Promise<string> {
  const { id } = await staff("person.create", { givenName, displayName: unique(givenName) });
  if (birthDate) await staff("person.birthDate.set", { personId: id, birthDate });
  return id as string;
}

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
    /** As the runner calls for a customer who opened one of the pack's tools. */
    asTool: (name: string, input: unknown) =>
      invokeByName(name, input, {
        ...ctx,
        tool: { extension: bk, tool: "book" },
      } as OutsideInvocationContext),
  };
}

const at_ = (who: string, belt: string) =>
  make(STANDING, { name: belt, person: who, set, level: belts[belt] });
const has = (who: string, skill: string, runsOut?: string) =>
  make(DONE, { name: "Done", person: who, skill, ...(runsOut ? { runsOut } : {}) });
const level = (from: string, upTo?: string) => ({
  of: LEVEL,
  id: belts[from],
  ...(upTo ? { upTo: belts[upTo] } : {}),
});
const skill = (id: string) => ({ of: SKILL, id });
const klass = (items: object[], over: Record<string, unknown> = {}, name = "Reformer") =>
  make(KLASS, {
    name,
    places: 9,
    startsAt: "2026-03-10T08:00:00.000Z",
    needs: { match: "all", items, ...over },
  });
const book = (k: string, who: string, state = "booked", now = NOW) =>
  staff("record.create", { object: BOOKING, values: { klass: k, person: who, state } }, now);

describe("a level or higher", () => {
  it("refuses someone below it, says where they are, and lets them in once they are there", async () => {
    const leo = await person("Leo");
    const k = await klass([level("Green")], {}, "Sparring");
    expect((await refusal(book(k, leo))).message).toBe("Sparring needs Green belt first.");
    await at_(leo, "White");
    await at_(leo, "Yellow");
    const e = await refusal(book(k, leo));
    expect(e.code).toBe("invalid_input");
    expect(e.message).toBe("Sparring needs Green belt first. Leo is at Yellow belt.");
    expect(e.details).toMatchObject({
      rule: "needs",
      personId: leo,
      name: "Leo",
      self: false,
      title: "Sparring",
      words: "Needs Green belt",
      from: [],
    });
    const ai = invoke(
      "record.create",
      { object: BOOKING, values: { klass: k, person: leo } } as never,
      at(NOW, { actor: "assistant" }),
    );
    expect((await refusal(ai)).details).toMatchObject({ rule: "needs" });
    const given = await at_(leo, "Green");
    const held = await book(k, leo);
    // Taken back, the booking they hold stays; they are not booked again.
    await staff("record.update", { object: STANDING, id: given, values: { state: "undone" } });
    expect((await staff("record.get", { object: BOOKING, id: held.id })).values).toMatchObject({
      state: "booked",
    });
    await staff("record.update", { object: BOOKING, id: held.id, values: { name: "Kept" } });
    expect((await refusal(book(k, leo))).details).toMatchObject({ rule: "needs" });
  });

  it("holds a highest level too", async () => {
    const [ava, leo, mia] = [await person("Ava"), await person("Leo"), await person("Mia")];
    const k = await klass([level("White", "Orange")], {}, "Juniors");
    await at_(ava, "Orange");
    await at_(leo, "Green");
    await book(k, ava);
    expect((await refusal(book(k, leo))).message).toBe(
      "Juniors is for White belt to Orange belt. Leo is at Green belt.",
    );
    expect((await refusal(book(k, mia))).message).toBe("Juniors is for White belt to Orange belt.");
  });
});

describe("a skill", () => {
  it("counts until the day it runs out", async () => {
    const leo = await person("Leo");
    const k = await klass([skill(intro)]);
    expect((await refusal(book(k, leo))).message).toBe("Reformer needs Reformer Intro first.");
    await has(leo, intro, "2026-03-06");
    await book(k, leo);
    const later = await klass([skill(intro)]);
    const e = await refusal(book(later, leo, "booked", "2026-03-06T00:00:00.000Z"));
    expect(e.message).toBe(
      "Reformer needs Reformer Intro first. Leo's Reformer Intro has run out.",
    );
  });

  it("asks for all of them, or any one", async () => {
    const leo = await person("Leo");
    await has(leo, intro);
    const items = [skill(intro), skill(induction)];
    expect((await refusal(book(await klass(items), leo))).message).toBe(
      "Reformer needs Induction first.",
    );
    await book(await klass(items, { match: "any" }), leo);
    const ava = await person("Ava");
    expect((await refusal(book(await klass(items, { match: "any" }), ava))).message).toBe(
      "Reformer needs Reformer Intro or Induction first.",
    );
  });

  it("can be for people under an age, on the day of the class", async () => {
    const k = await klass([skill(induction)], { under: 17 }, "Open gym");
    const teen = await person("Zoe", "2010-01-01");
    expect((await refusal(book(k, teen))).message).toBe(
      "Under 17, Open gym needs Induction first.",
    );
    await book(k, await person("Sam", "1996-01-01"));
    // 17 on the day of the class.
    await book(k, await person("Kit", "2009-03-10"));
    const unknown = await person("Mia");
    const e = await refusal(book(k, unknown));
    expect(e.details).toMatchObject({
      rule: "birth_date_needed",
      words: "Under 17 needs Induction",
    });
    // Someone who has it is never asked their age.
    await has(unknown, induction);
    await book(k, unknown);
  });
});

describe("who asks", () => {
  it("tells a customer as themselves, a parent about a child, and hides a level parents may not see", async () => {
    const priya = await member("Priya");
    const leo = await person("Leo");
    await staff("person.link.add", { guardianId: priya.personId, dependantId: leo });
    const k = await klass([level("Green")], {}, "Sparring");
    await at_(priya.personId, "Yellow");
    await at_(leo, "Yellow");
    const own = (forPersonId?: string) =>
      priya.asTool("my.create", {
        object: BOOKING,
        values: { klass: k },
        ...(forPersonId ? { forPersonId } : {}),
      });
    expect((await refusal(own())).message).toBe(
      "Sparring needs Green belt first. You are at Yellow belt. Ask us how to get it.",
    );
    expect((await refusal(own(leo))).message).toBe(
      "Sparring needs Green belt first. Leo is at Yellow belt. Ask us how to get it.",
    );
    await staff("record.update", { object: SET, id: set, values: { parentsSee: "no" } });
    expect((await refusal(own(leo))).message).toBe(
      "Sparring needs Green belt first. Ask us how to get it.",
    );
    // Hidden or not, it decides the booking.
    await at_(leo, "Green");
    await own(leo);
  });

  it("is asked of the waitlist: joining it, and again when a place comes", async () => {
    const k = await klass([skill(intro)]);
    await staff("record.update", { object: KLASS, id: k, values: { places: 1 } });
    const [first, second, third] = [await person("Sam"), await person("Kit"), await person("Ana")];
    await has(first, intro);
    const tick = await has(second, intro);
    await has(third, intro);
    const held = await book(k, first);
    expect((await refusal(book(k, await person("Zoe"), "waiting"))).details).toMatchObject({
      rule: "needs",
    });
    const waiting = await book(k, second, "waiting");
    const next = await book(k, third, "waiting");
    await staff("record.update", { object: DONE, id: tick, values: { state: "undone" } });
    await staff("record.update", { object: BOOKING, id: held.id, values: { state: "cancelled" } });
    await runWaitlistDue(db, { clock: () => new Date(NOW) });
    const state = async (id: unknown) =>
      (await staff("record.get", { object: BOOKING, id })).values as Record<string, unknown>;
    expect(await state(waiting.id)).toMatchObject({ state: "waiting", passedOverReason: "needs" });
    expect(await state(next.id)).toMatchObject({ state: "booked" });
  });
});

describe("the operations", () => {
  it("lists what can be needed, levels in order", async () => {
    const { lists } = (await staff("needs.choices", {})) as { lists: Record<string, unknown>[] };
    expect(lists.find((list) => list.id === set)).toEqual({
      of: LEVEL,
      label: "Level",
      id: set,
      title: "Belts",
      ordered: true,
      items: ["White", "Yellow", "Orange", "Green"].map((b) => ({
        id: belts[b],
        title: `${b} belt`,
      })),
    });
  });

  it("says who has it, to staff, to a customer about their own, and only the words to a visitor", async () => {
    const [needy, free] = [
      await klass([skill(intro)]),
      await make(KLASS, { name: "Yoga", places: 9 }),
    ];
    const priya = await member("Priya");
    const leo = await person("Leo");
    await has(leo, intro);
    const input = { object: KLASS, ids: [needy, free], personIds: [priya.personId, leo] };
    const { items } = (await staff("needs.check", input)) as { items: { people: unknown }[] };
    expect(items).toMatchObject([
      {
        id: needy,
        words: "Needs Reformer Intro",
        people: [
          { personId: priya.personId, met: false },
          { personId: leo, met: true, message: null },
        ],
      },
      { id: free, words: null, people: [{ met: true }, { met: true }] },
    ]);
    expect((await refusal(priya.call("needs.check", input))).code).toBe("not_found");
    const visitor = (personIds: string[]) =>
      invoke(
        "needs.check",
        { ...input, personIds } as never,
        {
          principal: { kind: "public" },
          db,
          origin: { surface: "client" },
          clock: () => new Date(NOW),
        } as OutsideInvocationContext,
      ) as Promise<Record<string, unknown>>;
    expect((await visitor([])).items).toMatchObject([
      { words: "Needs Reformer Intro", people: [] },
      { words: null },
    ]);
    expect((await refusal(visitor([leo]))).code).toBe("invalid_input");
  });
});

describe("what may be asked for", () => {
  it("is a record that is here, in one list, the right way round; and it stays out of the Trash", async () => {
    const other = await make(SET, { name: "Swim" });
    const swim = await make(LEVEL, { name: "Level 1", set: other, order: 9 });
    const said = async (items: object[]) => (await refusal(klass(items))).message;
    expect(await said([skill("nobody")])).toContain("not here any more");
    expect(await said([{ of: BOOKING, id: "x" }])).toContain("not here any more");
    expect(await said([level("Green", "White")])).toBe("White belt is below Green belt.");
    expect(await said([{ ...level("White"), upTo: swim }])).toContain("same list");
    expect(await said([skill(intro), skill(intro)])).toBe("Reformer Intro is there twice.");
    const k = await klass([level("White", "Orange"), skill(intro)]);
    for (const [object, id] of [
      [SKILL, intro],
      [LEVEL, belts.Orange],
    ]) {
      const e = await refusal(staff("record.delete", { object, id }));
      expect(e.details).toMatchObject({ reason: "in_use", usedBy: [{ id: k }] });
    }
    expect((await refusal(staff("record.delete", { object: SET, id: set }))).details).toMatchObject(
      {
        reason: "in_use",
        usedBy: [{ id: k }],
      },
    );
    await staff("record.update", { object: KLASS, id: k, values: { needs: null } });
    await staff("record.delete", { object: SKILL, id: intro });
  });

  it("is changed by a person, never by an AI alone", async () => {
    const k = await klass([skill(intro)]);
    const ai = invoke(
      "record.update",
      { object: KLASS, id: k, values: { needs: null } } as never,
      at(NOW, { actor: "assistant" }),
    );
    expect((await refusal(ai)).code).toMatch(/approval|forbidden/);
  });
});

/** A gym with its gradings and its events: another pack's event can need this one's invitation. */
const gradings = (id: string) =>
  manifest(id, {
    objects: {
      grading: {
        label: "Grading",
        plural: "Gradings",
        titleField: "name",
        fields: { name: { type: "text", label: "Name", required: true } },
        needed: {
          by: `${id}.invitation`,
          as: "grading",
          person: "person",
          states: ["given"],
          called: "an invitation",
        },
      },
      invitation: {
        label: "Invitation",
        plural: "Invitations",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name" },
          person: { type: "relation", label: "Person", to: "person" },
          grading: { type: "relation", label: "Grading", to: `${id}.grading` },
          state: { type: "select", label: "State", options: options("given", "undone") },
        },
        states: {
          field: "state",
          initial: "given",
          moves: [{ from: "given", to: "undone", by: ["staff"], final: true }],
        },
      },
    },
  } as never);
/** An event, and its places by type: `via` asks what the event needs of whoever takes one. */
const events = (id: string) =>
  manifest(id, {
    objects: {
      event: {
        label: "Event",
        plural: "Events",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name", required: true },
          note: { type: "text", label: "Note" },
          ...needsField(),
        },
        needs: NEEDS,
      },
      kind: {
        label: "Kind",
        plural: "Kinds",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name", required: true },
          event: { type: "relation", label: "Event", to: `${id}.event` },
          ...needsField(),
        },
        needs: { ...NEEDS, via: "event" },
      },
      place: {
        label: "Place",
        plural: "Places",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name" },
          kind: { type: "relation", label: "Kind", to: `${id}.kind` },
          person: { type: "relation", label: "Person", to: "person" },
          state: { type: "select", label: "State", options: options("booked", "off") },
        },
        states: {
          field: "state",
          initial: "booked",
          moves: [{ from: "booked", to: "off", by: ["staff"], final: true }],
        },
        agesOf: { person: "person", of: "kind", enter: ["booked"] },
      },
    },
  } as never);

describe("what an event needs (stage 175, ADR 2350)", () => {
  const gr = extId("gr");
  const ev = extId("ev");
  const [GRADING, INVITATION] = [`${gr}.grading`, `${gr}.invitation`];
  const [EVENT, KIND, PLACE] = [`${ev}.event`, `${ev}.kind`, `${ev}.place`];
  let grading: string;
  beforeAll(async () => {
    await reconcile(gradings(gr));
    await reconcile(events(ev));
  }, 60_000);
  beforeEach(async () => {
    grading = await make(GRADING, { name: "Autumn" });
  });
  const invited = () => ({ of: GRADING, id: grading });
  const needsOf = async (id: string) =>
    ((await staff("record.get", { object: EVENT, id })).values as { needs: unknown }).needs;

  it("is asked of whoever takes a place of any kind, beside what the kind needs", async () => {
    const event = await make(EVENT, { name: "Grading day", needs: { items: [invited()] } });
    const open = await make(KIND, { name: "Grading", event });
    const strict = await make(KIND, {
      name: "Black belts",
      event,
      needs: { items: [skill(intro)] },
    });
    const free = await make(KIND, { name: "Fun day", event: await make(EVENT, { name: "Fun" }) });
    const leo = await person("Leo");
    const take = (kind: string) =>
      staff("record.create", { object: PLACE, values: { kind, person: leo } });
    await take(free);
    expect((await refusal(take(open))).message).toBe("Grading day needs an invitation first.");
    const check = async () =>
      (
        (await staff("needs.check", { object: KIND, ids: [open, strict], personIds: [leo] })) as {
          items: { words: string; needs: unknown[]; people: { met: boolean }[] }[];
        }
      ).items;
    expect(await check()).toMatchObject([
      {
        words: "Needs an invitation",
        needs: [{ of: GRADING, id: grading }],
        people: [{ met: false }],
      },
      { words: "Needs Reformer Intro. Needs an invitation", people: [{ met: false }] },
    ]);
    const given = await make(INVITATION, { name: "Leo", person: leo, grading });
    await take(open);
    expect((await refusal(take(strict))).message).toContain("Reformer Intro");
    await has(leo, intro);
    expect((await check()).map((one) => one.people[0]?.met)).toEqual([true, true]);
    await staff("record.update", { object: INVITATION, id: given, values: { state: "undone" } });
    expect((await refusal(take(strict))).message).toContain("an invitation");
    // An invitation is the grading's to ask for: nobody picks it from the list of what is needed.
    const { lists } = (await staff("needs.choices", {})) as { lists: { of: string }[] };
    expect(lists.some((list) => list.of === GRADING)).toBe(false);
  });

  /** The grading's own tool, as a person pressed it, or somebody else did. */
  const byTool = (over: Record<string, unknown> = {}, more: Record<string, unknown> = {}) =>
    at(NOW, {
      actor: "extension",
      extension: {
        id: gr,
        permissions: { read: [EVENT], write: [EVENT], operations: [], modules: ["ops"] },
        tool: {
          name: "setGrading",
          humanOnly: false,
          personApproves: true,
          permission: `${gr}:setup`,
          calledBy: { account: admin.id, actor: "human" },
          ...over,
        },
      },
      ...more,
    });
  const write = (id: string, values: object, ctx = byTool()) =>
    invoke("record.update", { object: EVENT, id, values } as never, ctx);

  it("a person's tool of the grading's pack asks for its invitation, and takes only that back", async () => {
    const other = skill(induction);
    const event = await make(EVENT, { name: "Day", needs: { match: "all", items: [other] } });
    await write(event, { needs: { match: "all", items: [other, invited()] } });
    expect(await needsOf(event)).toMatchObject({ items: [other, invited()] });
    await write(event, { needs: { match: "all", items: [other] } });
    const plain = await make(EVENT, { name: "Plain", needs: { items: [invited()] } });
    await write(plain, { needs: null });
    expect(await needsOf(plain)).toBeNull();
    const waits = async (values: object, ctx = byTool()) =>
      expect((await refusal(write(event, values, ctx))).code).toMatch(/approval/);
    // Anything else it needs is the business's own, and so is every other field.
    await waits({ needs: null });
    await waits({ needs: { match: "any", items: [other, invited()] } });
    await waits({ needs: { match: "all", under: 18, items: [other, invited()] } });
    await waits({ needs: { match: "all", items: [other, invited()] }, note: "Moved" });
    // Beside "any of these" its own is one more way in: a person adds none there, but takes it off.
    const any = { match: "any", under: 18, items: [other, skill(intro)] };
    const loose = await make(EVENT, { name: "Loose", needs: any });
    const beside = { ...any, items: [...any.items, invited()] };
    expect((await refusal(write(loose, { needs: beside }))).code).toMatch(/approval/);
    await staff("record.update", { object: EVENT, id: loose, values: { needs: beside } });
    expect((await refusal(write(loose, { needs: { ...any, under: 12 } }))).code).toMatch(
      /approval/,
    );
    await write(loose, { needs: any });
    expect(await needsOf(loose)).toMatchObject(any);
    // Not in a run an AI started, wrote or approved nobody's behalf.
    const asked = { needs: { match: "all", items: [other, invited()] } };
    await waits(asked, byTool({ calledBy: { account: admin.id, actor: "assistant" } }));
    await waits(asked, byTool({}, { markStanding: "ai" }));
    await waits(asked, byTool({ personApproves: false }));
    await waits(asked, byTool({ permission: null }));
    expect(await needsOf(event)).toMatchObject({ items: [other] });
  });

  it("a tool leaves who is asked for the rest as the business set it", async () => {
    const [one, two] = [skill(induction), skill(intro)];
    const kept = async (needs: Record<string, unknown>, tries: Record<string, unknown>[]) => {
      const event = await make(EVENT, { name: "Day", needs });
      const before = await needsOf(event);
      for (const change of tries) {
        const refused = await refusal(write(event, { needs: { ...needs, ...change } }));
        expect(refused.code, JSON.stringify(change)).toMatch(/approval/);
      }
      expect(await needsOf(event)).toEqual(before);
      return event;
    };
    const items = [one, invited()];
    // Asked of everybody, of people under an age, or of people new since a day.
    await kept({ match: "all", items }, [{ since: "2026-09-01" }, { under: 18 }]);
    await kept({ match: "all", under: 18, items }, [{ under: undefined }, { under: 12 }]);
    const since = await kept({ match: "all", since: "2026-09-01", items }, [
      { since: undefined },
      { since: "2026-10-01" },
      { since: "2026-08-01" },
    ]);
    // Any one of them, or all.
    const both = [one, two, invited()];
    await kept({ match: "any", items: both }, [
      { match: "all" },
      { match: "all", items: [one, two] },
    ]);
    await kept({ match: "all", items: both }, [
      { match: "any" },
      { match: "any", items: [one, two] },
    ]);
    await kept({ match: "any", items }, [{ match: "all" }]);
    // Its own item comes off, with the rest and who is asked as they were.
    await write(since, { needs: { match: "all", since: "2026-09-01", items: [one] } });
    expect(await needsOf(since)).toMatchObject({ since: "2026-09-01", items: [one] });
    // With nothing else needed, its item is asked of nobody fewer.
    const own = await make(EVENT, { name: "Own", needs: { items: [invited()] } });
    for (const fewer of [{ under: 18 }, { since: "2026-09-01" }]) {
      const refused = await refusal(write(own, { needs: { ...fewer, items: [invited()] } }));
      expect(refused.code).toMatch(/approval/);
    }
  });

  it("names a mistake in `via`", () => {
    const paths = (via: string, change?: (objects: Record<string, { needs?: object }>) => void) => {
      const broken = events("badvia");
      const objects = broken.objects as Record<string, { needs?: object }>;
      objects.kind = { ...objects.kind, needs: { field: "needs", via } };
      change?.(objects);
      return validateManifest(broken).issues.map((issue) => issue.path);
    };
    expect(paths("event")).toEqual([]);
    expect(paths("name")).toContain("objects.kind.needs.via");
    expect(paths("event", ({ event }) => delete event?.needs)).toContain("objects.kind.needs.via");
  });
});

describe("the declarations", () => {
  it("pass the contract, and their mistakes are named", () => {
    expect(validateManifest(levels("okneeds")).issues).toEqual([]);
    expect(validateManifest(classes("okclass")).issues).toEqual([]);
    const broken = levels("badneeds");
    const objects = broken.objects as Record<string, Record<string, unknown>>;
    (objects.level as Record<string, unknown>).needed = {
      by: "badneeds.standing",
      as: "person",
      person: "level",
      states: ["nowhere"],
      order: "name",
      until: "name",
      from: ["name"],
    };
    (objects.set as Record<string, unknown>).needs = { field: "name" };
    const paths = validateManifest(broken)
      .issues.map((i) => i.path)
      .join("\n");
    for (const path of ["as", "person", "states.0", "order", "until", "from.0"]) {
      expect(paths).toContain(`objects.level.needed.${path}`);
    }
    expect(paths).toContain("objects.set.needs.field");
  });
});
