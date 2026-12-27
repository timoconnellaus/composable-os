// Stage 184 (ADRs 2440 to 2442): what people did counted towards something, and who sees whose. The
// extension with the challenge and the one with the classes never name each other: the host counts,
// each time it is asked, and decides who is on a board.
import { type ExtensionManifest, validateManifest } from "@composable-os/sdk";
import { beforeAll, describe, expect, it } from "vitest";
import {
  type ActingUser,
  type CustomerPrincipal,
  invoke,
  MAIN_LOCATION_ID,
  photoLinks,
} from "../src/index.ts";
import { isShownTo } from "../src/visibility/shown.ts";
import { bandOf, ownTallies, readBoard, staffTallies } from "../src/visibility/tally.ts";
import { clubObjects, clubSettings } from "./circle-fixtures.ts";
import { call, outside } from "./customer-fixtures.ts";
import { db, rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, refusal, unique } from "./helpers.ts";

const CLUB = extId("fun");
const HALL = extId("hall");
const CHALLENGE = `${CLUB}.challenge`;
const ENTRY = `${CLUB}.entry`;
const LOG = `${CLUB}.log`;
const PROFILE = `${CLUB}.profile`;
const KLASS = `${HALL}.klass`;
const BOOKING = `${HALL}.booking`;
const SORT = `${HALL}.sort`;
const SESSION = `${HALL}.session`;
const TEST = `${HALL}.test`;
const RESULT = `${HALL}.result`;

const text = (label: string) => ({ type: "text" as const, label });
const number = (label: string) => ({ type: "number" as const, label });
const to = (object: string, many = false) => ({
  type: "relation" as const,
  label: object,
  to: object,
  ...(many ? { many } : {}),
});
const select = (label: string, values: string[], initial?: string) => ({
  type: "select" as const,
  label,
  options: values.map((value) => ({ value, label: value })),
  ...(initial ? { default: initial } : {}),
});

const hall = manifest(HALL, {
  objects: {
    sort: {
      label: "Sort",
      plural: "Sorts",
      titleField: "name",
      fields: { name: text("Name") },
    },
    klass: {
      label: "Class",
      plural: "Classes",
      titleField: "name",
      fields: { name: text("Name"), at: { type: "datetime", label: "At" }, sort: to(SORT) },
    },
    booking: {
      label: "Booking",
      plural: "Bookings",
      titleField: "name",
      fields: {
        name: text("Name"),
        klass: to(KLASS),
        sort: to(SORT),
        person: to("person"),
        state: select("State", ["booked", "came"], "booked"),
      },
      customer: { field: "person", read: ["name", "klass", "state"], write: [] },
      counted: {
        as: "class",
        when: { field: "state", in: ["came"] },
        at: "klass.at",
        once: "klass",
        kind: "sort",
        title: "sort.name",
      },
    },
    session: {
      label: "Session",
      plural: "Sessions",
      titleField: "name",
      fields: {
        name: text("Name"),
        person: to("person"),
        date: { type: "date", label: "Date" },
        source: select("Source", ["coach", "own"], "coach"),
      },
      customer: {
        field: "person",
        read: ["name", "date"],
        write: [],
        private: { field: "source", in: ["own"] },
      },
      counted: { as: "workout", at: "date", title: "name" },
    },
    test: {
      label: "Test",
      plural: "Tests",
      titleField: "name",
      fields: { name: text("Name"), better: select("Better", ["higher", "lower"], "higher") },
    },
    result: {
      label: "Result",
      plural: "Results",
      titleField: "name",
      fields: {
        name: text("Name"),
        person: to("person"),
        test: to(TEST),
        value: number("Value"),
        date: { type: "date", label: "Date" },
      },
      customer: { field: "person", read: ["name", "value"], write: [] },
      counted: {
        as: "result",
        at: "date",
        kind: "test",
        amount: "value",
        better: "test.better",
      },
    },
  },
} as Partial<ExtensionManifest>);

function funManifest(id = CLUB): ExtensionManifest {
  const objects = clubObjects(id);
  const profile = objects.profile;
  if (!profile) throw new Error("The club has a profile");
  profile.fields.onBoards = { type: "boolean", label: "On boards" };
  profile.customer = {
    field: "person",
    read: ["pausedUntil", "onBoards"],
    write: ["onBoards"],
  };
  profile.circle = { role: "pause", until: "pausedUntil", shows: { boards: "onBoards" } };
  return manifest(id, {
    requires: [HALL],
    settings: clubSettings,
    objects: {
      ...objects,
      challenge: {
        label: "Challenge",
        plural: "Challenges",
        titleField: "name",
        fields: {
          name: text("Name"),
          counts: select("Counts", ["classes", "visits", "workouts", "number", "test"]),
          sorts: to(SORT, true),
          test: to(TEST),
          from: { type: "date", label: "From" },
          until: { type: "date", label: "Until" },
          target: number("Target"),
          board: { type: "boolean", label: "Board" },
          shows: select("Shows", ["places", "bands"], "places"),
          state: select("State", ["draft", "on"], "on"),
          secret: text("Staff note"),
        },
        signedIn: { read: ["name"], when: { field: "state", in: ["on"] } },
      },
      entry: {
        label: "Entry",
        plural: "Entries",
        titleField: "name",
        fields: {
          name: text("Name"),
          challenge: to(`${id}.challenge`),
          person: to("person"),
          state: select("State", ["in", "left"], "in"),
        },
        customer: { field: "person", read: ["challenge", "state"], write: ["challenge"] },
        tally: {
          of: "challenge",
          in: { field: "state", in: ["in"] },
          from: "from",
          until: "until",
          by: "counts",
          ways: {
            classes: { counted: "class", among: "sorts" },
            visits: { visits: true },
            workouts: { counted: "workout" },
            number: { added: true },
            test: { counted: "result", among: "test", must: true },
          },
          target: "target",
          added: { object: "log", of: "challenge", amount: "amount", date: "date" },
          board: { on: "board", bands: { field: "shows", in: ["bands"] } },
        },
      },
      log: {
        label: "Log",
        plural: "Logs",
        titleField: "name",
        fields: {
          name: text("Name"),
          challenge: to(`${id}.challenge`),
          person: to("person"),
          amount: number("Amount"),
          date: { type: "date", label: "Date" },
        },
        customer: { field: "person", read: ["amount", "date"], write: [] },
      },
    },
  } as Partial<ExtensionManifest>);
}

let admin: ActingUser;
const staff = (name: string, input: unknown) =>
  invoke(name as "record.create", input as never, context(admin)) as Promise<{ id: string }>;
const make = async (object: string, values: Record<string, unknown>) =>
  (await staff("record.create", { object, values: { name: "x", ...values } })).id;
const change = (object: string, id: string, values: Record<string, unknown>) =>
  staff("record.update", { object, id, values });

const profiles = new Map<string, string>();
async function member(givenName: string, familyName: string, { yes = true, born = "" } = {}) {
  const person = await staff("person.create", { givenName, familyName });
  if (born) await staff("person.birthDate.set", { personId: person.id, birthDate: born });
  const who: CustomerPrincipal = {
    kind: "customer",
    customerId: `cus_${unique("m")}`,
    personId: person.id,
  };
  profiles.set(
    who.personId,
    (await staff("record.create", { object: PROFILE, values: { person: who.personId } })).id,
  );
  if (yes) expect(await say(who, true)).toMatchObject({ ok: true });
  return who;
}
const say = (who: CustomerPrincipal, onBoards: boolean) =>
  call(
    "fixture.myUpdate",
    { object: PROFILE, id: profiles.get(who.personId), values: { onBoards } },
    outside(who),
  );

const challenge = (values: Record<string, unknown> = {}) =>
  make(CHALLENGE, {
    counts: "classes",
    from: "2026-03-01",
    until: "2026-03-31",
    target: 30,
    board: true,
    ...values,
  });
const enter = (of: string, ...people: CustomerPrincipal[]) =>
  Promise.all(people.map((who) => make(ENTRY, { challenge: of, person: who.personId })));
const klass = (at: string, sort = yoga) => make(KLASS, { at, sort });
/** `who` came to `on`: their booking's id. */
const came = async (who: CustomerPrincipal, on: string, sort = yoga) =>
  make(BOOKING, { klass: on, sort, person: who.personId, state: "came" });
const comes = async (who: CustomerPrincipal, times: number) => {
  for (let i = 0; i < times; i += 1) {
    await came(who, await klass(`2026-03-${String(i + 2).padStart(2, "0")}T08:00:00.000Z`));
  }
};

const reader = (principal: CustomerPrincipal) => ({ db: db.query, principal });
const own = async (who: CustomerPrincipal, of: string, last = 0) =>
  (await ownTallies(reader(who), ENTRY, [of], last))[0];
const board = (who: CustomerPrincipal, of: string) => readBoard(reader(who), ENTRY, of);
const everybody = async (of: string) =>
  (
    await staffTallies(
      { db: db.query, principal: { kind: "staff", user: admin } as never },
      ENTRY,
      of,
    )
  ).people;

let yoga: string;
let boxing: string;
let priya: CustomerPrincipal;
let tom: CustomerPrincipal;

beforeAll(async () => {
  admin = await createUser("admin");
  // Ten hours ahead all of March: midnight here is 13:00 or 14:00 UTC the day before.
  await staff("settings.update", { timezone: "Australia/Brisbane" });
  const now = new Date().toISOString();
  for (const [id, m] of [
    [HALL, hall],
    [CLUB, funManifest()],
  ] as const) {
    expect(validateManifest(m, { knownObjects: [SORT, TEST] }).issues).toEqual([]);
    await reconcile(m);
    await rawSql.run(
      "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', '1.0.0', 'c1', ?, ?, ?, ?)",
      id,
      JSON.stringify(m),
      admin.id,
      now,
      now,
    );
  }
  yoga = await make(SORT, { name: "Yoga" });
  boxing = await make(SORT, { name: "Boxing" });
  priya = await member("Priya", "Nair");
  tom = await member("Tom", "Ferreira");
});

describe("the count", () => {
  it("is right the moment a class is ticked late or unticked", async () => {
    const [who, of] = [await member("Ana", "Bell"), await challenge()];
    await enter(of, who);
    const booking = await make(BOOKING, {
      klass: await klass("2026-03-04T08:00:00.000Z"),
      sort: yoga,
      person: who.personId,
    });
    expect((await own(who, of))?.value).toBe(0);
    await change(BOOKING, booking, { state: "came" });
    expect(await own(who, of, 3)).toMatchObject({
      in: true,
      people: 1,
      value: 1,
      has: true,
      last: [{ title: "Yoga", amount: 1 }],
    });
    await change(BOOKING, booking, { state: "booked" });
    expect(await own(who, of, 3)).toMatchObject({ value: 0, has: false, last: [] });
  });

  it("has one class once in a challenge, and in two challenges", async () => {
    const who = await member("Bea", "Cole");
    const [one, two] = [await challenge(), await challenge({ sorts: [yoga] })];
    await enter(one, who);
    await enter(two, who);
    const on = await klass("2026-03-10T08:00:00.000Z");
    // Two bookings of one class: given up and taken again, both ticked.
    await came(who, on);
    await came(who, on);
    expect([(await own(who, one))?.value, (await own(who, two))?.value]).toEqual([1, 1]);
  });

  it("runs from midnight to midnight where the business is", async () => {
    const [who, of] = [await member("Cal", "Dunn"), await challenge()];
    // 1 March starts at 14:00 on 28 February in UTC, and 31 March ends at 14:00 on the 31st.
    for (const at of [
      "2026-02-28T13:59:59.000Z",
      "2026-02-28T14:00:00.000Z",
      "2026-03-31T13:59:59.000Z",
      "2026-03-31T14:00:00.000Z",
    ]) {
      await came(who, await klass(at));
    }
    expect(await own(who, of)).toMatchObject({ value: 2, ends: "2026-03-31T14:00:00.000Z" });
  });

  it("is told before they join, and takes only the kinds the challenge names", async () => {
    const [who, of] = [await member("Dee", "East"), await challenge({ sorts: [boxing] })];
    await came(who, await klass("2026-03-05T08:00:00.000Z"));
    await came(who, await klass("2026-03-06T08:00:00.000Z", boxing), boxing);
    expect(await own(who, of)).toMatchObject({ in: false, people: 0, value: 1 });
  });

  it("counts visits, workouts nobody else reads, and a number people put in", async () => {
    const who = await member("Eve", "Finch");
    const visits = await challenge({ counts: "visits" });
    for (const [i, at] of ["2026-03-05T08:00:00Z", "2026-03-05T18:00:00Z"].entries()) {
      await rawSql.run(
        "INSERT INTO core_visit (id, person_id, location_id, at, how, created_at) VALUES (?, ?, ?, ?, 'tablet', ?)",
        `vis_${unique(String(i))}`,
        who.personId,
        MAIN_LOCATION_ID,
        at,
        at,
      );
    }
    expect((await own(who, visits))?.value).toBe(2);

    const workouts = await challenge({ counts: "workouts" });
    await enter(workouts, who, priya);
    await make(SESSION, { name: "Coach's", person: who.personId, date: "2026-03-31" });
    const kept = await make(SESSION, { name: "Coach's", person: who.personId, date: "2026-03-02" });
    await rawSql.run(
      `UPDATE x_${SESSION.replace(".", "_")} SET source = 'own', name = 'My secret run' WHERE id = ?`,
      kept,
    );
    expect(await own(who, workouts, 5)).toMatchObject({
      value: 2,
      last: [{ title: "Coach's", at: "2026-03-31" }, { title: "My secret run" }],
    });
    const [shown, all] = [await board(priya, workouts), await everybody(workouts)];
    expect(shown?.rows).toMatchObject([{ name: "Eve F", value: 2 }]);
    expect(JSON.stringify([shown, all])).not.toContain("secret run");

    const number = await challenge({ counts: "number" });
    for (const [amount, date] of [
      [5.25, "2026-03-02"],
      [3, "2026-03-31"],
      [9, "2026-04-01"],
    ]) {
      await make(LOG, { challenge: number, person: who.personId, amount, date });
    }
    expect((await own(who, number))?.value).toBe(8.25);
  });

  it("takes staff's correction, and never goes under nothing", async () => {
    const [who, of] = [await member("Fay", "Gale"), await challenge()];
    await came(who, await klass("2026-03-05T08:00:00.000Z"));
    const fix = await make(LOG, {
      challenge: of,
      person: who.personId,
      amount: 2,
      date: "2026-03-05",
    });
    expect((await own(who, of))?.value).toBe(3);
    await change(LOG, fix, { amount: -4 });
    expect((await own(who, of))?.value).toBe(0);
  });

  it("keeps the best result of the one test it names, whichever way is better", async () => {
    const who = await member("Gil", "Hart");
    const run = await make(TEST, { name: "5 km", better: "lower" });
    const pull = await make(TEST, { name: "Pull-ups" });
    for (const [test, value] of [
      [run, 1500],
      [run, 1440],
      [pull, 9],
      [pull, 12],
    ]) {
      await make(RESULT, { person: who.personId, test, value, date: "2026-03-09" });
    }
    const of = (values: Record<string, unknown>) =>
      challenge({ counts: "test", target: null, ...values });
    expect((await own(who, await of({ test: run })))?.value).toBe(1440);
    expect((await own(who, await of({ test: pull })))?.value).toBe(12);
    // Naming none is no test, never every test's results together.
    expect(await own(who, await of({}))).toMatchObject({ value: 0, has: false });
  });

  it("is of nothing for a challenge the caller may not read", async () => {
    const draft = await challenge({ state: "draft" });
    await enter(draft, tom);
    expect(await own(tom, draft)).toBeUndefined();
    expect(await board(tom, draft)).toBeNull();
  });
});

describe("the board", () => {
  it("has who said yes, by short name, equal ones on one place, and never whose", async () => {
    const of = await challenge();
    const people = [
      await member("Hal", "Ingram"),
      await member("Ivy", "James"),
      await member("Jo", "Kerr"),
    ] as const;
    const quiet = await member("Kit", "Lowe", { yes: false });
    const idle = await member("Lou", "Marsh");
    await enter(of, ...people, quiet, idle);
    await comes(people[0], 2);
    await comes(people[1], 3);
    await comes(people[2], 2);
    await comes(quiet, 4);
    const seen = await board(people[0], of);
    expect(seen).toMatchObject({ count: 3, you: true });
    expect(seen?.rows.map((r) => [r.place, r.name, r.value, r.you])).toEqual([
      [1, "Ivy J", 3, false],
      [2, "Hal I", 2, true],
      [2, "Jo K", 2, false],
    ]);
    const said = JSON.stringify(seen);
    for (const secret of ["Kit", "Lou", "Ingram", people[1].personId]) {
      expect(said).not.toContain(secret);
    }
    // Someone who is on nobody's board still sees it, and is told they are not on it.
    expect(await board(quiet, of)).toMatchObject({ count: 3, you: false });
    // Staff see everybody, and the last time each did something.
    expect((await everybody(of)).find((p) => p.person === quiet.personId)).toMatchObject({
      value: 4,
      shoutOut: null,
    });
  });

  it("is told to nobody who is not in it, has left, or while it is off", async () => {
    const of = await challenge();
    const [who] = await enter(of, tom);
    await comes(tom, 1);
    expect(await board(priya, of)).toBeNull();
    expect(await board(tom, of)).toMatchObject({ count: 1 });
    await change(CHALLENGE, of, { board: false });
    expect(await board(tom, of)).toBeNull();
    await change(CHALLENGE, of, { board: true });
    await change(ENTRY, who as string, { state: "left" });
    expect(await board(tom, of)).toBeNull();
  });

  it("takes someone off at once, their picture with them", async () => {
    const [of, nia] = [await challenge(), await member("Nia", "Park")];
    await enter(of, nia, priya);
    await comes(nia, 2);
    const face = `mfl_${unique("face")}`;
    const now = new Date().toISOString();
    await rawSql.run(
      "INSERT INTO core_member_file (id, use, person_id, customer_id, type, key, bytes, width, height, small_key, small_bytes, attached_at, created_at) VALUES (?, 'profile', ?, ?, 'image/jpeg', ?, 10, 5, 5, ?, 5, ?, ?)",
      face,
      nia.personId,
      nia.customerId,
      `photos/${face}`,
      `photos/${face}-s`,
      now,
      now,
    );
    const links = photoLinks({ secret: "a-test-secret-that-is-long-enough", client: "" });
    const opens = async (who: CustomerPrincipal) => {
      const answer = await call(
        "photo.open",
        { ids: [face] },
        outside(who, { photoLinks: links } as never),
      );
      return answer.ok && (answer.value as { items: unknown[] }).items.length === 1;
    };
    expect((await board(priya, of))?.rows).toMatchObject([{ name: "Nia P", picture: face }]);
    expect(await opens(priya)).toBe(true);
    // Someone who is not in it has no way to her picture.
    expect(await opens(tom)).toBe(false);

    expect(await say(nia, false)).toMatchObject({ ok: true });
    expect(await board(priya, of)).toMatchObject({ count: 0, rows: [] });
    expect(await opens(priya)).toBe(false);
    // Nor by any read a customer or their AI has: the record of who is in it is each one's own.
    for (const object of [ENTRY, PROFILE, LOG]) {
      const listed = await call("my.list", { object }, outside(priya));
      expect(JSON.stringify(listed)).not.toContain(nia.personId);
    }
  });

  it("never has a child on it, whatever they or anybody chose, and shows them nobody", async () => {
    const of = await challenge();
    const leo = await member("Leo", "Nair", { yes: false, born: "2016-05-01" });
    expect(await say(leo, true)).toMatchObject({ ok: false });
    // As if the yes were older than the date of birth.
    await rawSql.run(
      `UPDATE x_${PROFILE.replace(".", "_")} SET on_boards = true WHERE person = ?`,
      leo.personId,
    );
    await enter(of, leo, priya);
    await comes(leo, 5);
    await comes(priya, 1);
    expect((await board(priya, of))?.rows.map((r) => r.name)).toEqual(["Priya N"]);
    expect(await board(leo, of)).toBeNull();
    expect(await isShownTo(reader(priya), leo.personId)).toBe(false);
  });

  it("in bands tells nobody's number or place, by name so the order says nothing", async () => {
    const of = await challenge({ target: 4, shows: "bands" });
    const people = [await member("Zoe", "Abel"), await member("Abe", "Zahn")] as const;
    const slow = await member("Mia", "Orr");
    await enter(of, ...people, slow);
    await comes(people[0], 3);
    await comes(people[1], 2);
    await comes(slow, 1);
    const rows = (await board(slow, of))?.rows;
    expect(rows?.map((r) => [r.name, r.band, r.value, r.place])).toEqual([
      ["Abe Z", 2, null, null],
      ["Zoe A", 2, null, null],
      ["Mia O", 0, null, null],
    ]);
    expect([3, 4, 9].map((n) => bandOf(n, 4))).toEqual([2, 4, 4]);
    expect([0.5, 1, 7, 34, 120].map((n) => bandOf(n, null))).toEqual([0, 1, 5, 20, 100]);
  });
});

describe("the declaration", () => {
  const issues = (alter: (m: ExtensionManifest) => void) => {
    const m = structuredClone(funManifest(extId("bad")));
    alter(m);
    return validateManifest(m, { knownObjects: [SORT, TEST] }).issues.map((i) => i.message);
  };
  it("counts only what it says, and boards only those who are asked", () => {
    const tally = (m: ExtensionManifest) =>
      m.objects?.entry?.tally as NonNullable<
        NonNullable<ExtensionManifest["objects"]>[string]["tally"]
      >;
    expect(
      issues((m) => {
        tally(m).from = "name";
        tally(m).ways = { visits: { visits: true }, naps: { visits: true } };
      }),
    ).toEqual([
      '"name" must be a date field of challenge',
      'ways says nothing about "classes", which counts may hold',
      'ways says nothing about "workouts", which counts may hold',
      'ways says nothing about "number", which counts may hold',
      'ways says nothing about "test", which counts may hold',
      '"naps" is not one of counts',
    ]);
    expect(
      issues((m) => {
        const circle = m.objects?.profile?.circle;
        if (circle?.role === "pause") circle.shows = { classLists: "onBoards" };
      }),
    ).toEqual(["A board shows only who said yes: the circle needs shows.boards"]);
  });
  it("is told only to a tool: no customer, staff member or AI asks the host itself", async () => {
    const of = await challenge();
    const ask = { object: ENTRY, of };
    expect(await call("tally.board", ask, outside(tom))).toMatchObject({ ok: false });
    expect(await refusal(staff("tally.list", ask))).toBeTruthy();
  });

  it("is told to the extension whose object it is, and to no other", async () => {
    const of = await challenge();
    for (const one of [hall, funManifest()]) {
      const shipped = {
        ...one,
        permissions: { operations: ["tally.mine", "tally.board"], modules: ["ops"] },
        tools: { look: { description: "Look", risk: "read", audiences: ["customer"] } },
      };
      await rawSql.run(
        "UPDATE core_extensions SET source = 'shipped', manifest = ? WHERE id = ?",
        JSON.stringify(shipped),
        one.id,
      );
    }
    const from = (extension: string) => outside(tom, { tool: { extension, tool: "look" } });
    const mine = { object: ENTRY, of: [of], last: 0 };
    expect(await call("tally.mine", mine, from(CLUB))).toMatchObject({ ok: true });
    const refused = { ok: false, error: { message: expect.stringContaining("its own object") } };
    expect(await call("tally.mine", mine, from(HALL))).toMatchObject(refused);
    const board = { object: ENTRY, of };
    expect(await call("tally.board", board, from(CLUB))).toMatchObject({ ok: true });
    expect(await call("tally.board", board, from(HALL))).toMatchObject(refused);
  });
});
