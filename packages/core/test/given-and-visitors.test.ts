// Stage 154's host rules, on a fixture class, class type and booking:
//
// 1. Conditions that bind visitors only, on a setting and on the record pointed to (ADR 2140): a
//    timetable for members only, and a class type kept off the website. Held at the seam, so every
//    read has them: a list, a get and what `capacity.get` says of the places.
// 2. How many places are left as the business chose to say it (`capacity.showSetting`, ADR 2140).
// 3. A value given to whoever holds a place, between two moments (`gives`, ADR 2141): the online
//    link. Nobody else is answered it by any operation, and nobody is told it exists by its value.
// 4. A record that holds no place (`claims.unless`, ADR 2142): joining online.
import { validateManifest } from "@composable-os/sdk";
import { beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, type CustomerPrincipal, invoke } from "../src/index.ts";
import { call, outside, PUBLIC } from "./customer-fixtures.ts";
import { rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, refusal as refused, unique } from "./helpers.ts";

const EXT = extId("gv");
const TYPE = `${EXT}.type`;
const KLASS = `${EXT}.klass`;
const BOOKING = `${EXT}.booking`;
const LINK = "https://video.example/room-only-for-the-booked";
const TYPE_LINK = "https://video.example/room-of-the-type";

const options = (...values: string[]) => values.map((value) => ({ value, label: value }));
const online = {
  type: "select" as const,
  label: "Where",
  options: options("in_person", "also", "only"),
};

function fixture(id: string) {
  return {
    ...manifest(id, {
      objects: {
        type: {
          label: "Class type",
          plural: "Class types",
          titleField: "name",
          fields: {
            name: { type: "text", label: "Name", required: true },
            offWebsite: { type: "boolean", label: "Off the website" },
            online,
            link: { type: "url", format: "web", label: "Link" },
          },
          public: {
            read: ["name"],
            when: [{ field: "offWebsite", is: false, visitorsOnly: true }],
          },
        },
        klass: {
          label: "Class",
          plural: "Classes",
          titleField: "name",
          fields: {
            name: { type: "text", label: "Name", required: true },
            type: { type: "relation", label: "Class type", to: `${id}.type` },
            startsAt: { type: "datetime", label: "Starts at" },
            endsAt: { type: "datetime", label: "Ends at" },
            places: { type: "number", label: "Places" },
            online,
            link: { type: "url", format: "web", label: "Link" },
          },
          public: {
            read: ["name", "type", "startsAt", "endsAt", "online"],
            when: [
              { via: "type", field: "offWebsite", is: false, visitorsOnly: true },
              { setting: "timetableFor", in: ["everyone"], visitorsOnly: true },
            ],
          },
          capacity: { places: "places", show: "exact", showSetting: "placesLeft", lowAt: 3 },
        },
        booking: {
          label: "Booking",
          plural: "Bookings",
          titleField: "name",
          fields: {
            name: { type: "text", label: "Name" },
            klass: { type: "relation", label: "Class", to: `${id}.klass`, required: true },
            person: { type: "relation", label: "Person", to: "person", required: true },
            joinsOnline: { type: "boolean", label: "Joins online" },
            state: { type: "select", label: "State", options: options("booked", "cancelled") },
          },
          states: {
            field: "state",
            initial: "booked",
            moves: [{ from: "booked", to: "cancelled", by: ["staff", "customer"], final: true }],
          },
          customer: {
            field: "person",
            read: ["klass", "joinsOnline", "state"],
            write: ["klass", "joinsOnline", "state"],
            createOnly: ["klass", "joinsOnline"],
          },
          claims: {
            on: "klass",
            confirmed: ["booked"],
            unless: {
              field: "joinsOnline",
              allowed: { first: ["klass.online", "klass.type.online"], in: ["also"] },
            },
          },
          gives: {
            link: {
              value: ["klass.link", "klass.type.link"],
              live: ["booked"],
              when: { first: ["klass.online", "klass.type.online"], in: ["also", "only"] },
              opens: { at: "klass.startsAt", minutesBefore: { setting: "opensMinutes" } },
              closes: "klass.endsAt",
            },
          },
        },
      },
    } as never),
    settings: {
      timetableFor: {
        type: "select",
        label: "The timetable is for",
        options: options("everyone", "members"),
        default: "everyone",
      },
      placesLeft: {
        type: "select",
        label: "Places left",
        options: options("exact", "low", "availability"),
        default: "exact",
      },
      opensMinutes: { type: "number", label: "Opens (minutes before)", default: 15 },
    },
  } as ReturnType<typeof manifest>;
}

let admin: ActingUser;
let mia: CustomerPrincipal;
let leo: CustomerPrincipal;

const at = (now: string) => ({ clock: () => new Date(now) });
const DAY_BEFORE = "2026-03-09T08:00:00.000Z";
const EARLY = "2026-03-10T07:44:59.000Z";
const OPEN = "2026-03-10T07:45:00.000Z";
const LAST = "2026-03-10T08:59:59.000Z";
const OVER = "2026-03-10T09:00:00.000Z";

async function create(object: string, values: Record<string, unknown>) {
  return (await invoke("record.create", { object, values }, context(admin))).id as string;
}

async function member(label: string): Promise<CustomerPrincipal> {
  const person = await invoke(
    "person.create",
    { givenName: label, familyName: unique("Member") },
    context(admin),
  );
  return { kind: "customer", customerId: `cus_${unique(label)}`, personId: person.id };
}

const settings = (value: Record<string, unknown>) =>
  rawSql.run(
    "INSERT INTO core_extension_settings (extension_id, value, updated_at) VALUES (?, ?, ?) ON CONFLICT (extension_id) DO UPDATE SET value = excluded.value",
    EXT,
    JSON.stringify(value),
    DAY_BEFORE,
  );

const klass = (values: Record<string, unknown> = {}) =>
  create(KLASS, {
    name: unique("Spin"),
    startsAt: "2026-03-10T08:00:00.000Z",
    endsAt: "2026-03-10T09:00:00.000Z",
    places: 5,
    ...values,
  });

const book = (who: CustomerPrincipal, values: Record<string, unknown>) =>
  call("fixture.myCreate", { object: BOOKING, values }, outside(who, at(DAY_BEFORE)));

const bookFor = (who: CustomerPrincipal, values: Record<string, unknown>) =>
  create(BOOKING, { person: who.personId, ...values });

const given = (who: CustomerPrincipal, id: string, now: string) =>
  call("my.given", { object: BOOKING, id, key: "link" }, outside(who, at(now)));

const seen = async (who: CustomerPrincipal | typeof PUBLIC, id: string) =>
  (await call("capacity.get", { object: KLASS, id }, outside(who, at(DAY_BEFORE)))).ok;

const code = (outcome: Awaited<ReturnType<typeof call>>) =>
  outcome.ok ? "ok" : (outcome.error as { code?: string }).code;

beforeAll(async () => {
  admin = await createUser("admin");
  const installed = fixture(EXT);
  await reconcile(installed);
  // As the host installs it: the settings' defaults are read from its manifest.
  await rawSql.run(
    "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', '1.0.0', 'c1', ?, ?, ?, ?)",
    EXT,
    JSON.stringify(installed),
    admin.id,
    DAY_BEFORE,
    DAY_BEFORE,
  );
  mia = await member("Mia");
  leo = await member("Leo");
}, 60_000);

describe("the declarations", () => {
  it("pass the contract", () => {
    expect(validateManifest(fixture("okgv")).issues).toEqual([]);
  });

  it("and their mistakes are named", () => {
    const broken = fixture("badgv") as unknown as {
      objects: Record<string, Record<string, Record<string, unknown>>>;
    };
    const {
      klass: k,
      booking,
      type,
    } = broken.objects as Record<string, Record<string, Record<string, unknown>>>;
    // A link anyone may read is no secret.
    const open = k?.public as { read: string[]; when: unknown[] };
    open.read.push("link");
    open.when = [
      { setting: "opensMinutes", in: ["everyone"] },
      { setting: "timetableFor", in: ["nobody"] },
    ];
    (k?.capacity as Record<string, unknown>).showSetting = "timetableFor";
    (booking?.claims as Record<string, unknown>).unless = {
      field: "name",
      allowed: { first: ["klass.online"], in: ["elsewhere"] },
    };
    (type as Record<string, unknown>).signedIn = undefined;
    // Customers open it, so it is a web address and nothing else.
    const fields = (type as Record<string, unknown>).fields as Record<string, { format?: string }>;
    fields.link = { ...fields.link, format: undefined };
    const said = validateManifest(broken as never).issues.map((i) => `${i.path}: ${i.message}`);
    expect(said).toEqual(
      expect.arrayContaining([
        expect.stringContaining("objects.booking.gives.link.value"),
        expect.stringContaining('"klass.type.link" must have format "web"'),
        expect.stringContaining("objects.klass.public.when.0.setting"),
        expect.stringContaining("objects.klass.public.when.1.in"),
        expect.stringContaining("objects.klass.capacity.showSetting"),
        expect.stringContaining("objects.booking.claims.unless"),
      ]),
    );
  });
});

describe("what visitors are kept from (ADR 2140)", () => {
  it("a class of a type kept off the website: members see it, visitors do not", async () => {
    const hidden = await create(TYPE, { name: unique("Hidden"), offWebsite: true });
    const open = await create(TYPE, { name: unique("Open") });
    const a = await klass({ type: hidden });
    const b = await klass({ type: open });
    const c = await klass();
    expect([await seen(PUBLIC, a), await seen(PUBLIC, b), await seen(PUBLIC, c)]).toEqual([
      false,
      true,
      true,
    ]);
    expect([await seen(mia, a), await seen(mia, b), await seen(mia, c)]).toEqual([
      true,
      true,
      true,
    ]);
  });

  it("a timetable for members: visitors find nothing of it, members all of it", async () => {
    const a = await klass();
    await settings({ timetableFor: "members" });
    expect(await seen(PUBLIC, a)).toBe(false);
    expect(await seen(mia, a)).toBe(true);
    // Emptied, it is the setting's default again: everyone's.
    await settings({ timetableFor: "" });
    expect(await seen(PUBLIC, a)).toBe(true);
    await settings({});
    expect(await seen(PUBLIC, a)).toBe(true);
  });
});

describe("how many places are left, as the business says it (ADR 2140)", () => {
  it("the number, only when nearly full, or never", async () => {
    const roomy = await klass({ places: 10 });
    const nearly = await klass({ places: 2 });
    const told = async (id: string) => {
      const outcome = await call("capacity.get", { object: KLASS, id }, outside(mia));
      if (!outcome.ok) throw new Error("capacity.get refused");
      const { status, available, places } = outcome.value as Record<string, unknown>;
      return { status, available: available ?? null, places: places ?? null };
    };
    await settings({});
    expect(await told(roomy)).toEqual({ status: "available", available: 10, places: 10 });
    await settings({ placesLeft: "low" });
    expect(await told(roomy)).toMatchObject({ available: null, places: null });
    expect(await told(nearly)).toMatchObject({ status: "low", available: 2, places: null });
    await settings({ placesLeft: "availability" });
    expect(await told(nearly)).toEqual({ status: "available", available: null, places: null });
    await settings({});
  });
});

describe("what someone booked is given (ADR 2141)", () => {
  it("the link from 15 minutes before until the class ends, and both moments always", async () => {
    const k = await klass({ online: "also", link: LINK });
    const mine = await bookFor(mia, { klass: k });
    const moments = { opensAt: OPEN, closesAt: OVER };
    const value = async (now: string) => {
      const outcome = await given(mia, mine, now);
      return outcome.ok ? outcome.value : outcome.error;
    };
    expect(await value(DAY_BEFORE)).toEqual({ value: null, ...moments });
    expect(await value(EARLY)).toEqual({ value: null, ...moments });
    expect(await value(OPEN)).toEqual({ value: LINK, ...moments });
    expect(await value(LAST)).toEqual({ value: LINK, ...moments });
    expect(await value(OVER)).toEqual({ value: null, ...moments });
    // Opened earlier, when the business says so.
    await settings({ opensMinutes: 30 });
    expect(await value(EARLY)).toMatchObject({ value: LINK });
    await settings({});
  });

  it("the class type's link and mode where the class has none of its own", async () => {
    const type = await create(TYPE, { name: unique("Type"), online: "only", link: TYPE_LINK });
    const k = await klass({ type });
    const mine = await bookFor(mia, { klass: k });
    expect(await given(mia, mine, OPEN)).toMatchObject({ ok: true, value: { value: TYPE_LINK } });
    // This one is in the studio, whatever its type is: there is nothing to give.
    const inPerson = await klass({ type, online: "in_person" });
    const other = await bookFor(mia, { klass: inPerson });
    expect(code(await given(mia, other, OPEN))).toBe("not_found");
  });

  it("an address that isn't https gives way to one that is, and is given where there is no other", async () => {
    const http = "http://video.example/theirs";
    const withLink = await create(TYPE, { name: unique("Type"), online: "only", link: TYPE_LINK });
    const without = await create(TYPE, { name: unique("Type"), online: "only" });
    const one = await bookFor(mia, { klass: await klass({ type: withLink, link: http }) });
    expect(await given(mia, one, OPEN)).toMatchObject({ value: { value: TYPE_LINK } });
    const other = await bookFor(mia, { klass: await klass({ type: without, link: http }) });
    expect(await given(mia, other, OPEN)).toMatchObject({ value: { value: http } });
  });

  it("nobody else: another member, a visitor, staff, or once the booking is cancelled", async () => {
    const k = await klass({ online: "only", link: LINK });
    const mine = await bookFor(mia, { klass: k });
    expect(code(await given(leo, mine, OPEN))).toBe("not_found");
    const visitor = await call(
      "my.given",
      { object: BOOKING, id: mine, key: "link" },
      outside(PUBLIC, at(OPEN)),
    );
    expect(visitor.ok).toBe(false);
    expect(code(await given(mia, unique("none"), OPEN))).toBe("not_found");
    await invoke(
      "record.update",
      { object: BOOKING, id: mine, values: { state: "cancelled" } },
      context(admin),
    );
    expect(code(await given(mia, mine, OPEN))).toBe("not_found");
  });

  it("no other operation answers the link to an outsider, booked or not", async () => {
    const k = await klass({ online: "only", link: LINK });
    const mine = await bookFor(mia, { klass: k });
    const when = at(OPEN);
    for (const who of [outside(mia, when), outside(leo, when), outside(PUBLIC, when)]) {
      const answers = [
        await call("capacity.get", { object: KLASS, id: k }, who),
        await call("fixture.myList", { object: KLASS, limit: 50 }, who),
        await call("fixture.myGet", { object: KLASS, id: k }, who),
        await call("fixture.myGet", { object: BOOKING, id: mine }, who),
        await call(
          "fixture.myList",
          { object: KLASS, filter: { field: "link", op: "eq", value: LINK } },
          who,
        ),
        await call("fixture.publicPeek", { object: KLASS }, who),
      ];
      expect(JSON.stringify(answers)).not.toContain(LINK);
    }
    // Everyone is told when it opens.
    const facts = await call("capacity.get", { object: KLASS, id: k }, outside(PUBLIC, when));
    expect(facts).toMatchObject({
      ok: true,
      value: { gives: { link: { opensAt: OPEN, closesAt: OVER } } },
    });
  });
});

describe("a booking that holds no place (ADR 2142)", () => {
  const left = async (k: string) =>
    (await invoke("capacity.get", { object: KLASS, id: k }, context(admin))).available;

  it("is made online while the studio is full, and is given the link", async () => {
    const k = await klass({ places: 1, online: "also", link: LINK });
    await bookFor(leo, { klass: k });
    expect(await left(k)).toBe(0);
    const full = await book(mia, { klass: k });
    expect(full).toMatchObject({ ok: false, error: { details: { rule: "capacity" } } });
    const joined = await book(mia, { klass: k, joinsOnline: true });
    expect(joined.ok).toBe(true);
    expect(await left(k)).toBe(0);
    const id = (joined as { value: { id: string } }).value.id;
    expect(await given(mia, id, OPEN)).toMatchObject({ value: { value: LINK } });
    // Cancelled, it gives back no place it never held.
    await invoke(
      "record.update",
      { object: BOOKING, id, values: { state: "cancelled" } },
      context(admin),
    );
    expect(await left(k)).toBe(0);
  });

  it("is refused for a class that is not also online, and is settled once made", async () => {
    for (const mode of ["in_person", "only", undefined]) {
      const k = await klass(mode ? { online: mode, link: LINK } : {});
      expect(await book(mia, { klass: k, joinsOnline: true })).toMatchObject({
        ok: false,
        error: { details: { rule: "claim_unless" } },
      });
    }
    const k = await klass({ online: "also", link: LINK });
    const id = await bookFor(mia, { klass: k });
    const changed = await refused(
      invoke(
        "record.update",
        { object: BOOKING, id, values: { joinsOnline: true } },
        context(admin),
      ),
    );
    expect(changed.details).toMatchObject({ rule: "claim_unless_kept" });
  });
});
