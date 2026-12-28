// Stage 167 (ADRs 2270 to 2272) on the shipped packs: an adult with a child, in the real host and
// sandbox. A child under the age is refused by every way in with no adult, and booked with one; where
// the adult needs a place both are booked or neither, and both go together; one adult brings so many;
// a class on or after the birthday asks nothing. With the weekly bookings, the orders and the words
// that are ticked first. The rule on its own is in packages/core/test/ages-adult.test.ts.
//
// Clocks: a tool's own calls read the real clock, so ages here are counted from today.
import {
  type ActingUser,
  type CustomerPrincipal,
  type InvocationContext,
  type OutsideInvocationContext,
  refreshSchemaRegistry,
  runRepeatsDue,
  runTimedMovesDue,
} from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { beforeAll, describe, expect, it } from "vitest";
import { integrationRuntime } from "../src/integrations/runtime.ts";
import { setPreset } from "./automation-fixture.ts";
import { createAdmin, db, newCustomer, run, unique } from "./helpers.ts";
import { gymHost } from "./pack-files.ts";

const integrations = integrationRuntime(env);
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const BOOKING = "bookings.booking";

let admin: ActingUser;
const staff = (extra: Partial<InvocationContext> = {}): InvocationContext => ({
  actor: "human",
  user: admin,
  origin: { surface: "ui" },
  db,
  integrations,
  extensionHost: gymHost,
  ...extra,
});
const as = (principal: CustomerPrincipal): OutsideInvocationContext => ({
  principal,
  db,
  integrations,
  extensionHost: gymHost,
});
const create = async (object: string, values: Record<string, unknown>) =>
  (await run<{ id: string }>("record.create", { object, values }, staff())).id;
const values = async (object: string, id: string) =>
  (await run<{ values: Record<string, unknown> }>("record.get", { object, id }, staff())).values;

/** The date (UTC) `years` before the day `days` from now. */
function bornFor(years: number, days = 0): string {
  const at = new Date(Date.now() + days * DAY);
  at.setUTCFullYear(at.getUTCFullYear() - years);
  return at.toISOString().slice(0, 10);
}
const setBirth = (personId: string, birthDate: string) =>
  run("person.birthDate.set", { personId, birthDate }, staff());

async function person(givenName: string, birthDate?: string): Promise<string> {
  const { id } = await run<{ id: string }>(
    "person.create",
    { givenName, displayName: `${givenName} ${unique("Nair")}` },
    staff(),
  );
  if (birthDate) await setBirth(id, birthDate);
  return id;
}

/** A member who can sign in, with a pass that pays for classes. */
async function member(label: string, birthDate?: string): Promise<CustomerPrincipal> {
  const { principal } = await newCustomer(staff(), label, { domain: "adults.test" });
  if (birthDate) await setBirth(principal.personId, birthDate);
  await give(principal.personId);
  return principal;
}

let anyPass: string;
const give = (personId: string, passTypeId = anyPass, extra: Record<string, unknown> = {}) =>
  run<{ passId: string }>(
    "x.memberships.givePass",
    { personId, passTypeId, reason: "Integration test", ...extra },
    staff(),
  );

interface Out {
  result: string;
  bookingId?: string;
  reason?: string;
  message?: string;
  adult?: Record<string, unknown> & { children?: { name: string }[] };
  adultToo?: boolean;
  orderId?: string;
  total?: number;
  repeatId?: string;
  dates?: { result: string }[];
}
const bookFor = (input: Record<string, unknown>, ctx = staff()) =>
  run<Out>("x.bookings.bookFor", input, ctx);
const book = (who: CustomerPrincipal, classId: string, extra: Record<string, unknown> = {}) =>
  run<Out>("x.bookings.book", { classId, ...extra }, as(who));

async function klass(classType: string, startsInDays = 1, places = 10): Promise<string> {
  const startsAt = Date.now() + startsInDays * DAY + 2 * HOUR;
  return create("bookings.class", {
    classType,
    startsAt: new Date(startsAt).toISOString(),
    endsAt: new Date(startsAt + HOUR).toISOString(),
    timezone: "UTC",
    places,
  });
}

const failure = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    return error as { code?: string; message: string; details?: Record<string, unknown> };
  }
  throw new Error("expected a refusal");
};

/** The class type a class with this rule is of. */
const typeOf = (more: Record<string, unknown> = {}) =>
  create("bookings.classtype", { name: unique("Kids "), opensDays: 60, ...more });
/** A parent who signs in, and their child, both with a pass. */
async function family(age = 9, days = 0) {
  const parent = await member("priya", bornFor(40));
  await run("person.update", { id: parent.personId, givenName: "Priya" }, staff());
  const child = async (name: string, years: number, inDays = 0) => {
    const id = await person(name, bornFor(years, inDays));
    await give(id);
    await run("person.link.add", { guardianId: parent.personId, dependantId: id }, staff());
    return id;
  };
  return { parent, leo: await child("Leo", age, days), child };
}
const bookingsOn = async (classId: string) => {
  const { items } = await run<{ items: { id: string; values: Record<string, unknown> }[] }>(
    "record.list",
    { object: BOOKING, filter: { field: "class", op: "eq", value: classId }, limit: 50 },
    staff(),
  );
  return items.map(({ id, values: v }) => ({ id, ...v })) as unknown as {
    id: string;
    person: string;
    state: string;
    adult: string | null;
    adultName: string | null;
    withChild: boolean | null;
    holder: string | null;
  }[];
};
const live = async (classId: string) =>
  (await bookingsOn(classId)).filter((b) => ["booked", "waiting", "pending"].includes(b.state));
const settings = (values: Record<string, unknown>) => run("ages.updateSettings", values, staff());

let stays: string;
let place: string;

beforeAll(async () => {
  admin = await createAdmin();
  await setPreset("balanced");
  await refreshSchemaRegistry(db.query);
  for (const id of ["bookings", "memberships"]) {
    await run("extension.install", { id, shipped: true }, staff());
  }
  await refreshSchemaRegistry(db.query);
  await run(
    "order.settings.update",
    { currency: "AUD", returnOrigins: ["https://gym.test"] },
    staff(),
  );
  await run("integration.setVendor", { vendor: "payments", enabled: true }, staff());
  const payments = await run<{ connection: { id: string } }>(
    "connection.create",
    { vendor: "payments", scope: "org" },
    staff(),
  );
  await run(
    "connection.bindResource",
    { id: payments.connection.id, url: "payments://merchant/fake" },
    staff(),
  );
  anyPass = await create("memberships.passtype", {
    title: "Twenty classes",
    price: 50,
    uses: 20,
    validDays: 120,
    status: "on_sale",
  });
  stays = await typeOf({ adultUnder: 13 });
  place = await typeOf({ adultUnder: 13, adultPlace: "place", dropInPrice: 20 });
}, 120_000);

describe("a child under the age an adult must be with them at", () => {
  it("is refused alone by every way in, by name, and is told who can come", async () => {
    const { parent, leo } = await family(12);
    const id = await klass(stays);
    const said = {
      result: "refused",
      reason: "adult_needed",
      message: "Leo is 12. An adult must be with Leo.",
      adult: {
        name: "Leo",
        under: 13,
        most: 2,
        place: false,
        adults: [{ personId: parent.personId, name: "Priya", self: true }],
      },
    };
    expect(await book(parent, id, { forPersonId: leo })).toMatchObject(said);
    expect(await bookFor({ classId: id, personId: leo, paidAtDesk: true })).toMatchObject({
      ...said,
      adult: { name: "Leo", adults: [{ personId: parent.personId, self: false }] },
    });
    const weekly = { classId: id, forPersonId: leo };
    expect(await run<Out>("x.bookings.repeatSet", weekly, as(parent))).toMatchObject(said);
    const priced = await klass(place);
    expect(
      await run<Out>("x.bookings.buy", { classId: priced, forPersonId: leo }, as(parent)),
    ).toMatchObject({ reason: "adult_needed" });
    // Past the pack's tools: the host's own writes, staff's and an assistant's.
    const values_ = { class: id, person: leo };
    const direct = [
      staff(),
      staff({ actor: "assistant", origin: { surface: "assistant" } as never }),
    ];
    for (const ctx of direct) {
      expect(
        (await failure(run("record.create", { object: BOOKING, values: values_ }, ctx))).details,
      ).toMatchObject({ rule: "adult_needed" });
    }
    expect(await bookingsOn(id)).toEqual([]);
  });

  it("is booked with one who stays: one place, and the list says who is with them", async () => {
    const { parent, leo } = await family();
    const id = await klass(stays);
    const booked = await book(parent, id, {
      forPersonId: leo,
      adult: { personId: parent.personId },
    });
    expect(booked).toMatchObject({ result: "booked" });
    expect(await bookingsOn(id)).toMatchObject([
      { person: leo, adult: parent.personId, adultName: "Priya" },
    ]);
    const { bookings } = await run<{ bookings: { adult: unknown }[] }>(
      "x.bookings.classList",
      { classId: id },
      staff(),
    );
    expect(bookings).toMatchObject([{ adult: { personId: parent.personId, name: "Priya" } }]);
    // Somebody not on file, by name.
    const other = await family();
    const named = await book(other.parent, id, {
      forPersonId: other.leo,
      adult: { name: "Grandma Jo" },
    });
    expect(await values(BOOKING, named.bookingId as string)).toMatchObject({
      adult: null,
      adultName: "Grandma Jo",
    });
  });

  it("is not theirs to bring a stranger on file, or another child", async () => {
    const { parent, leo, child } = await family();
    const id = await klass(stays);
    const stranger = await member("stranger", bornFor(50));
    expect(
      await book(parent, id, { forPersonId: leo, adult: { personId: stranger.personId } }),
    ).toMatchObject({ result: "refused", reason: "not_found" });
    const ava = await child("Ava", 15);
    const said = await bookFor({
      classId: id,
      personId: leo,
      paidAtDesk: true,
      adult: { personId: ava },
      anyway: { rules: ["adult_needed", "ages"] },
    });
    expect(said).toMatchObject({ reason: "adult_is_child" });
    // Another adult linked to the child may be named.
    const sam = await member("sam", bornFor(41));
    await run("person.link.add", { guardianId: sam.personId, dependantId: leo }, staff());
    expect(
      await book(parent, id, { forPersonId: leo, adult: { personId: sam.personId } }),
    ).toMatchObject({ result: "booked" });
  });

  it("stops at 13: from a class on the birthday on, nobody is asked", async () => {
    // 13 in five days: the class the day before asks, the one on the day does not.
    const { parent, leo } = await family(13, 5);
    expect(await book(parent, await klass(stays, 3), { forPersonId: leo })).toMatchObject({
      message: "Leo will be 12 that day. An adult must be with Leo.".replace(
        "will be 12 that day",
        "is 12",
      ),
    });
    const after = await klass(stays, 6);
    expect(await book(parent, after, { forPersonId: leo })).toMatchObject({ result: "booked" });
    const [kept] = await bookingsOn(after);
    expect(kept?.adultName ?? null).toBeNull();
  });

  it("counts the children one adult brings to a class, and staff may let one more in", async () => {
    const { parent, leo, child } = await family();
    const [ava, kit] = [await child("Ava", 6), await child("Kit", 7)];
    const id = await klass(stays);
    const adult = { personId: parent.personId };
    await book(parent, id, { forPersonId: leo, adult });
    await book(parent, id, { forPersonId: ava, adult });
    expect(await book(parent, id, { forPersonId: kit, adult })).toMatchObject({
      reason: "adult_full",
      message: "One adult can bring 2. You've booked 2.",
    });
    expect(
      await bookFor({
        classId: id,
        personId: kit,
        paidAtDesk: true,
        adult,
        anyway: { rules: ["adult_full"], reason: "A quiet class" },
      }),
    ).toMatchObject({ result: "booked" });
    // The next class counts from none.
    expect(await book(parent, await klass(stays, 2), { forPersonId: kit, adult })).toMatchObject({
      result: "booked",
    });
  });

  it("follows the business's own setting where a class type has none, and off is off", async () => {
    const { parent, leo } = await family();
    const plain = await typeOf();
    const off = await typeOf({ adultUnder: 0 });
    await settings({ adultUnder: 10, adultMost: 1 });
    try {
      expect(await book(parent, await klass(plain), { forPersonId: leo })).toMatchObject({
        reason: "adult_needed",
        adult: { under: 10, most: 1 },
      });
      expect(await book(parent, await klass(off), { forPersonId: leo })).toMatchObject({
        result: "booked",
      });
    } finally {
      await settings({ adultUnder: null, adultMost: 2 });
    }
    expect(await book(parent, await klass(plain), { forPersonId: leo })).toMatchObject({
      result: "booked",
    });
  });

  it("can have an age of its own, an adult and a signature by age, in one class", async () => {
    const { parent, child } = await family();
    const id = await klass(await typeOf({ agesFrom: 13, adultUnder: 16, adultPlace: "place" }));
    const [twelve, fifteen, sixteen] = [
      await child("Tess", 12),
      await child("Finn", 15),
      await child("Sky", 16),
    ];
    const adult = { personId: parent.personId };
    expect(await book(parent, id, { forPersonId: twelve, adult })).toMatchObject({
      reason: "ages",
    });
    expect(await book(parent, id, { forPersonId: fifteen })).toMatchObject({
      reason: "adult_needed",
    });
    expect(await book(parent, id, { forPersonId: sixteen })).toMatchObject({ result: "booked" });
    expect(await book(parent, id, { forPersonId: fifteen, adult })).toMatchObject({
      result: "booked",
    });
    expect((await live(id)).filter((b) => b.person === parent.personId)).toMatchObject([
      { withChild: true },
    ]);
  });
});

describe("an adult who needs a place", () => {
  it("is booked with the child, each on their own pass, and both go together", async () => {
    const { parent, leo } = await family(12);
    const id = await klass(place);
    const adult = { personId: parent.personId };
    const booked = await book(parent, id, { forPersonId: leo, adult });
    expect(booked).toMatchObject({ result: "booked" });
    const two = await live(id);
    expect(two).toHaveLength(2);
    expect(two.every((b) => b.holder)).toBe(true);
    expect(two.find((b) => b.person === parent.personId)).toMatchObject({ withChild: true });
    // Their own cannot go without the child's, unless both do.
    const own = two.find((b) => b.person === parent.personId)?.id;
    const alone = { bookingId: own, confirm: true };
    expect(await run<Out>("x.bookings.cancel", alone, as(parent))).toMatchObject({
      reason: "adult_has_children",
      message: "Leo is there with you. Cancel Leo too?",
      adult: { children: [{ name: "Leo" }] },
    });
    expect(
      (
        await failure(
          run("record.update", { object: BOOKING, id: own, values: { state: "cancel" } }, staff()),
        )
      ).details,
    ).toMatchObject({ rule: "adult_has_children" });
    expect(await live(id)).toHaveLength(2);
    expect(
      await run<Out>("x.bookings.cancel", { ...alone, withChildren: true }, as(parent)),
    ).toMatchObject({ result: "cancelled" });
    expect(await live(id)).toEqual([]);
    // And the child's takes the adult's with it, told first.
    await book(parent, id, { forPersonId: leo, adult });
    const child = (await live(id)).find((b) => b.person === leo)?.id;
    expect(await run<Out>("x.bookings.cancel", { bookingId: child }, as(parent))).toMatchObject({
      result: "preview",
      adultToo: true,
    });
    await run<Out>("x.bookings.cancel", { bookingId: child, confirm: true }, as(parent));
    expect(await live(id)).toEqual([]);
  });

  it("keeps their place while a child is ticked in, and loses it with the last child's (ADR 2331)", async () => {
    const type = await typeOf({
      adultUnder: 13,
      adultPlace: "place",
      adultMost: 3,
      giveAwayMinutes: 5,
    });
    const { parent, leo, child } = await family(9);
    const ava = await child("Ava", 6);
    const adult = { personId: parent.personId };
    const startsAt = Date.now() + 30 * 60_000;
    const soon = () =>
      create("bookings.class", {
        classType: type,
        startsAt: new Date(startsAt).toISOString(),
        endsAt: new Date(startsAt + HOUR).toISOString(),
        timezone: "UTC",
        places: 10,
      });
    const passed = () =>
      runTimedMovesDue(db, { clock: () => new Date(startsAt - 5 * 60_000 + 1_000) });
    const states = async (id: string) =>
      Object.fromEntries((await bookingsOn(id)).map((b) => [b.person, b.state]));

    // Only Leo is ticked: Ava's place goes, and the parent in the room with Leo keeps theirs.
    const here = await soon();
    for (const one of [leo, ava]) {
      expect(await book(parent, here, { forPersonId: one, adult })).toMatchObject({
        result: "booked",
      });
    }
    const ticked = (await live(here)).find((b) => b.person === leo)?.id;
    await run("x.bookings.markAttended", { bookingId: ticked }, staff());
    // Nobody comes to this one: the last child's place takes the parent's with it.
    const nobody = await soon();
    const both = await family(9);
    const theirs = { personId: both.parent.personId };
    await book(both.parent, nobody, { forPersonId: both.leo, adult: theirs });
    expect(await live(nobody)).toHaveLength(2);
    await passed();
    expect(await states(here)).toEqual({
      [leo]: "attended",
      [ava]: "given_away",
      [parent.personId]: "booked",
    });
    expect(await states(nobody)).toEqual({
      [both.leo]: "given_away",
      [both.parent.personId]: "given_away",
    });
    // Let back in, the child has the parent's place taken again too.
    const lost = (await bookingsOn(nobody)).find((b) => b.person === both.leo)?.id;
    await run("x.bookings.letBackIn", { bookingId: lost }, staff());
    const back = await bookingsOn(nobody);
    expect(back.find((b) => b.id === lost)?.state).not.toBe("given_away");
    expect(
      back.filter((b) => b.person === both.parent.personId && b.state !== "given_away"),
    ).toHaveLength(1);
  });

  it("gets neither place when one is left, and says so", async () => {
    const { parent, leo } = await family();
    const id = await klass(place, 1, 1);
    const both = { forPersonId: leo, adult: { personId: parent.personId } };
    for (const joinWaitlist of [true, false]) {
      expect(await book(parent, id, { ...both, joinWaitlist })).toMatchObject({
        result: "refused",
        reason: "adult_place",
        message: expect.stringContaining("Neither is booked."),
      });
    }
    expect(
      await bookFor({ classId: id, personId: leo, paidAtDesk: true, adult: both.adult }),
    ).toMatchObject({ reason: "adult_place" });
    expect(await bookingsOn(id)).toEqual([]);
  });

  it("gets neither when nothing the adult holds pays for theirs", async () => {
    const { leo } = await family();
    const { principal: sam } = await newCustomer(staff(), "sam", { domain: "adults.test" });
    await setBirth(sam.personId, bornFor(40));
    await run("person.link.add", { guardianId: sam.personId, dependantId: leo }, staff());
    const id = await klass(place);
    expect(
      await book(sam, id, { forPersonId: leo, adult: { personId: sam.personId } }),
    ).toMatchObject({
      reason: "no_use",
      message: expect.stringMatching(/needs a place too, and nothing they hold pays for it/),
    });
    expect(await bookingsOn(id)).toEqual([]);
  });

  it("keeps the adult's place while another child is with them, and uses the one they have", async () => {
    const { parent, leo, child } = await family();
    const ava = await child("Ava", 6);
    const id = await klass(place);
    const adult = { personId: parent.personId };
    await book(parent, id, { forPersonId: leo, adult });
    await book(parent, id, { forPersonId: ava, adult });
    expect(await live(id)).toHaveLength(3);
    const of = async (who: string) => (await live(id)).find((b) => b.person === who)?.id;
    await run("x.bookings.cancel", { bookingId: await of(leo), confirm: true }, as(parent));
    expect((await live(id)).map((b) => b.person).sort()).toEqual([ava, parent.personId].sort());
    // One they booked for themselves is theirs, and stays when the child's goes.
    const second = await klass(place, 2);
    await book(parent, second);
    await book(parent, second, { forPersonId: leo, adult });
    const [mine] = (await live(second)).filter((b) => b.person === leo);
    await run("x.bookings.cancel", { bookingId: mine?.id, confirm: true }, as(parent));
    expect((await live(second)).map((b) => b.person)).toEqual([parent.personId]);
  });

  it("moves with the child to another class, at the desk and by the parent", async () => {
    const { parent, leo } = await family();
    const [first, second, third] = [
      await klass(place),
      await klass(place, 2),
      await klass(place, 3),
    ];
    const adult = { personId: parent.personId };
    const made = await book(parent, first, { forPersonId: leo, adult });
    const moved = await run<Out>(
      "x.bookings.move",
      { bookingId: made.bookingId, toClassId: second },
      staff(),
    );
    expect(moved).toMatchObject({ result: "moved" });
    expect(await live(first)).toEqual([]);
    expect((await live(second)).map((b) => b.person).sort()).toEqual([leo, parent.personId].sort());
    const now = (await live(second)).find((b) => b.person === leo)?.id;
    await run(
      "extensionSettings.update",
      { extension: "bookings", values: { changeAllowed: true } },
      staff(),
    );
    expect(
      await run<Out>("x.bookings.change", { bookingId: now, toClassId: third }, as(parent)),
    ).toMatchObject({ result: "changed" });
    expect(await live(second)).toEqual([]);
    expect(await live(third)).toHaveLength(2);
  });

  it("goes to another adult: their place is booked and the first one's given back", async () => {
    const { parent, leo } = await family();
    const sam = await member("sam", bornFor(41));
    const id = await klass(place);
    const made = await book(parent, id, { forPersonId: leo, adult: { personId: parent.personId } });
    const change = { bookingId: made.bookingId, adult: { personId: sam.personId } };
    expect(await run<Out>("x.bookings.setAdult", change, as(parent))).toMatchObject({
      reason: "not_found",
    });
    const changed = await run<Out>("x.bookings.setAdult", change, staff());
    expect(changed, JSON.stringify(changed)).toMatchObject({
      result: "changed",
      adult: { personId: sam.personId },
    });
    expect((await live(id)).map((b) => b.person).sort()).toEqual([leo, sam.personId].sort());
  });

  it("is one order for two places, when both are paid for on the website", async () => {
    const parent = (await newCustomer(staff(), "buyer", { domain: "adults.test" })).principal;
    await setBirth(parent.personId, bornFor(40));
    const leo = await person("Leo", bornFor(9));
    await run("person.link.add", { guardianId: parent.personId, dependantId: leo }, staff());
    const id = await klass(place);
    const bought = await run<Out>(
      "x.bookings.buy",
      { classId: id, forPersonId: leo, adult: { personId: parent.personId } },
      as(parent),
    );
    expect(bought).toMatchObject({ result: "pending", total: 4000 });
    expect((await live(id)).map((b) => b.state)).toEqual(["pending", "pending"]);
    const one = await run<Out>(
      "x.bookings.buy",
      {
        classId: await klass(place, 1, 1),
        forPersonId: leo,
        adult: { personId: parent.personId },
      },
      as(parent),
    );
    expect(one).toMatchObject({ result: "refused", reason: "adult_place" });
  });
});

/** Leo's other parent, who signs in, and how a class's live places read by who has them. */
async function otherParent(leo: string) {
  const sam = await member("sam", bornFor(41));
  await run("person.update", { id: sam.personId, givenName: "Sam" }, staff());
  await run("person.link.add", { guardianId: sam.personId, dependantId: leo }, staff());
  return sam;
}
const whoIsOn = async (classId: string) => (await live(classId)).map((b) => b.person).sort();

describe("an adult's place, given back by somebody else", () => {
  it("goes with the child's when the other parent cancels, who is told whose first", async () => {
    const { parent, leo } = await family();
    const sam = await otherParent(leo);
    const id = await klass(place);
    const made = await book(parent, id, { forPersonId: leo, adult: { personId: parent.personId } });
    const cancel = { bookingId: made.bookingId };
    const asked = await run<Out>("x.bookings.cancel", cancel, as(sam));
    expect(asked, JSON.stringify(asked)).toMatchObject({ result: "preview", adultToo: true });
    expect(asked.message).toContain("Priya's place goes too.");
    expect(
      await run<Out>("x.bookings.cancel", { ...cancel, confirm: true }, as(sam)),
    ).toMatchObject({ result: "cancelled", adultToo: true });
    expect(await live(id)).toEqual([]);
    // The one whose place it is hears it as theirs.
    const again = await book(parent, id, {
      forPersonId: leo,
      adult: { personId: parent.personId },
    });
    expect(
      (await run<Out>("x.bookings.cancel", { bookingId: again.bookingId }, as(parent))).message,
    ).toContain("Your place goes too.");
  });

  it("goes when the child cancels with a sign-in of their own", async () => {
    const parent = await member("priya", bornFor(40));
    const leo = await member("leo", bornFor(14));
    await run(
      "person.link.add",
      { guardianId: parent.personId, dependantId: leo.personId },
      staff(),
    );
    const id = await klass(await typeOf({ adultUnder: 16, adultPlace: "place" }));
    const made = await book(parent, id, {
      forPersonId: leo.personId,
      adult: { personId: parent.personId },
    });
    expect(await live(id)).toHaveLength(2);
    expect(
      await run<Out>("x.bookings.cancel", { bookingId: made.bookingId, confirm: true }, as(leo)),
    ).toMatchObject({ result: "cancelled" });
    expect(await live(id)).toEqual([]);
  });

  it("goes when the other parent comes instead, whose own place is booked", async () => {
    const { parent, leo } = await family();
    const sam = await otherParent(leo);
    const id = await klass(place);
    const made = await book(parent, id, { forPersonId: leo, adult: { personId: parent.personId } });
    const taken = await run<Out>(
      "x.bookings.setAdult",
      { bookingId: made.bookingId, adult: { personId: sam.personId } },
      as(sam),
    );
    expect(taken, JSON.stringify(taken)).toMatchObject({ result: "changed" });
    expect(await whoIsOn(id)).toEqual([leo, sam.personId].sort());
  });

  it("is never one the adult booked for themselves, nor one asked for by itself", async () => {
    const { parent, leo } = await family();
    const sam = await otherParent(leo);
    const id = await klass(place);
    const own = await book(parent, id);
    const made = await book(parent, id, { forPersonId: leo, adult: { personId: parent.personId } });
    const theirs = { bookingId: own.bookingId, confirm: true };
    expect(await run<Out>("x.bookings.cancel", theirs, as(sam))).toMatchObject({
      reason: "not_found",
    });
    const cancel = { bookingId: made.bookingId };
    expect(await run<Out>("x.bookings.cancel", cancel, as(sam))).toMatchObject({ adultToo: false });
    await run<Out>("x.bookings.cancel", { ...cancel, confirm: true }, as(sam));
    expect(await whoIsOn(id)).toEqual([parent.personId]);
    // Nor the place made for the adult, asked for on its own.
    const second = await klass(place, 2);
    await book(parent, second, { forPersonId: leo, adult: { personId: parent.personId } });
    const withLeo = (await live(second)).find((b) => b.withChild)?.id;
    expect(
      await run<Out>("x.bookings.cancel", { bookingId: withLeo, confirm: true }, as(sam)),
    ).toMatchObject({ reason: "not_found" });
    expect(await live(second)).toHaveLength(2);
  });
});

/** A waiver everyone signs before booking, for as long as `work` runs. */
async function withWaiver(work: (sign: (who: string) => Promise<unknown>) => Promise<void>) {
  const { id } = await run<{ id: string }>(
    "agreement.create",
    { title: unique("Fixture waiver"), kind: "waiver" },
    staff(),
  );
  const block = { type: "paragraph", content: [{ type: "text", text: "Fixture text." }] };
  const saved = await run<{ hash: string; rev: number }>(
    "agreement.draft.save",
    { id, body: { blocks: [block] }, tickLabel: "I have read this fixture" },
    staff(),
  );
  const { version } = await run<{ version: { id: string } }>(
    "agreement.publish",
    { documentId: id, draftHash: saved.hash, draftRev: saved.rev, number: 1, change: "small" },
    staff(),
  );
  await run("agreement.attach", { documentId: id, points: ["booking"] }, staff());
  try {
    await work((who) => signFor(version.id, who));
  } finally {
    await run("agreement.retire", { documentId: id }, staff());
  }
}
let signer: CustomerPrincipal;
const signFor = (versionId: string, who: string) =>
  run(
    "me.agreements.accept",
    {
      versionId,
      typedName: "Fixture Name",
      ...(who === signer.personId ? {} : { forPersonId: who }),
    },
    as(signer),
  );

/** Two classes of a type, a week apart, at 10:00. */
const everyWeek = (classType: string) =>
  Promise.all(
    [2, 9].map((days) => {
      const startsAt = `${new Date(Date.now() + days * DAY).toISOString().slice(0, 10)}T10:00:00.000Z`;
      return create("bookings.class", {
        classType,
        startsAt,
        endsAt: startsAt.replace("T10", "T11"),
        timezone: "UTC",
        places: 10,
      });
    }),
  ) as Promise<[string, string]>;
/** The minute cron's step, some days on. */
const tick = (days: number) =>
  runRepeatsDue(db, { clock: () => new Date(Date.now() + days * DAY), max: 200 });

describe("what must be agreed to first, by an adult who needs a place", () => {
  /** Refused for the adult's own signature, by name; neither place is made. */
  const asksPriya = async (call: Promise<unknown>, classId: string) => {
    const said = await failure(call);
    // A tool's refusal carries the host's own inside it.
    expect(said.details?.details).toMatchObject({
      rule: "agreements_due",
      documents: [{ personId: signer.personId }],
      forAdult: { personId: signer.personId, name: "Priya" },
    });
    expect(said.message).toMatch(/Priya has something to agree to first: /);
    expect(await bookingsOn(classId)).toEqual([]);
  };

  it("is asked of them with a pass, and at the desk", async () => {
    const { parent, leo } = await family();
    signer = parent;
    const id = await klass(place);
    const adult = { personId: parent.personId };
    await withWaiver(async (sign) => {
      await sign(leo);
      await asksPriya(book(parent, id, { forPersonId: leo, adult }), id);
      await asksPriya(bookFor({ classId: id, personId: leo, paidAtDesk: true, adult }), id);
      await sign(parent.personId);
      expect(await book(parent, id, { forPersonId: leo, adult })).toMatchObject({
        result: "booked",
      });
      expect(await live(id)).toHaveLength(2);
    });
  });

  it("is asked of them when both are paid for on the website", async () => {
    const parent = (await newCustomer(staff(), "buyer", { domain: "adults.test" })).principal;
    await run("person.update", { id: parent.personId, givenName: "Priya" }, staff());
    await setBirth(parent.personId, bornFor(40));
    const leo = await person("Leo", bornFor(9));
    await run("person.link.add", { guardianId: parent.personId, dependantId: leo }, staff());
    signer = parent;
    const id = await klass(place);
    const buy = () =>
      run<Out>(
        "x.bookings.buy",
        { classId: id, forPersonId: leo, adult: { personId: parent.personId } },
        as(parent),
      );
    await withWaiver(async (sign) => {
      await sign(leo);
      await asksPriya(buy(), id);
      await sign(parent.personId);
      expect(await buy()).toMatchObject({ result: "pending", total: 4000 });
      expect(await live(id)).toHaveLength(2);
    });
  });

  it("is asked of them each week, and the week says why it was not booked", async () => {
    const { parent, leo } = await family();
    signer = parent;
    const [first, second] = await everyWeek(
      await typeOf({ adultUnder: 13, adultPlace: "place", opensDays: 3 }),
    );
    const set = await run<Out>(
      "x.bookings.repeatSet",
      { classId: first, forPersonId: leo, adult: { personId: parent.personId } },
      as(parent),
    );
    expect(set, JSON.stringify(set)).toMatchObject({ result: "set" });
    expect(await live(first)).toHaveLength(2);
    await withWaiver(async (sign) => {
      await sign(leo);
      await tick(7);
      expect(await bookingsOn(second)).toEqual([]);
      expect(await values("bookings.repeat", set.repeatId as string)).toMatchObject({
        lastReason: "agreements_due",
      });
    });
  });
});

describe("every week", () => {
  it("keeps who comes, and is asked for each week as if they pressed Book", async () => {
    const { parent, leo } = await family();
    const [first, second] = await everyWeek(await typeOf({ adultUnder: 13 }));
    const weekly = { classId: first, forPersonId: leo, adult: { name: "Grandma Jo" } };
    const set = await run<Out>("x.bookings.repeatSet", weekly, as(parent));
    expect(set).toMatchObject({ result: "set" });
    for (const id of [first, second]) {
      expect(await bookingsOn(id as string)).toMatchObject([
        { person: leo, adultName: "Grandma Jo" },
      ]);
    }
    const change = {
      kind: "weekly",
      bookingId: set.repeatId,
      adult: { personId: parent.personId },
    };
    expect(await run<Out>("x.bookings.setAdult", change, as(parent))).toMatchObject({
      result: "changed",
      kept: [],
    });
    expect(await bookingsOn(second as string)).toMatchObject([{ adultName: "Priya" }]);
    // Somebody on file they have nothing to do with is not theirs to put on it.
    const stranger = await member("stranger", bornFor(50));
    expect(
      await run<Out>(
        "x.bookings.setAdult",
        { ...change, adult: { personId: stranger.personId } },
        as(parent),
      ),
    ).toMatchObject({ reason: "not_found" });
  });

  it("takes who comes from the class already booked, when a week is made of it", async () => {
    const { parent, leo } = await family();
    const id = await klass(stays);
    await book(parent, id, { forPersonId: leo, adult: { name: "Grandma Jo" } });
    const set = await run<Out>(
      "x.bookings.repeatSet",
      { classId: id, forPersonId: leo },
      as(parent),
    );
    expect(set).toMatchObject({ result: "set" });
    expect(await values("bookings.repeat", set.repeatId as string)).toMatchObject({
      adultName: "Grandma Jo",
    });
  });
});

describe("who comes, on their calendar and once they are gone", () => {
  it("is said to the adult as themselves, to a child's other parent by first name", async () => {
    const { parent, leo } = await family();
    const sam = await member("sam", bornFor(41));
    await run("person.update", { id: sam.personId, givenName: "Sam" }, staff());
    await run("person.link.add", { guardianId: sam.personId, dependantId: leo }, staff());
    const id = await klass(stays);
    const made = await book(parent, id, {
      forPersonId: leo,
      adult: { personId: parent.personId },
    });
    const day = (days: number) => new Date(Date.now() + days * DAY).toISOString().slice(0, 10);
    const withOn = async (who: CustomerPrincipal) =>
      (
        await run<{ entries: { id: string; with: unknown }[] }>(
          "me.calendar",
          { from: day(-1), until: day(7) },
          as(who),
        )
      ).entries.find((entry) => entry.id === made.bookingId)?.with;
    expect(await withOn(parent)).toEqual({ self: true, name: "Priya" });
    expect(await withOn(sam)).toEqual({ self: false, name: "Priya" });
    // The adult erased: the child's place stays, and their name is gone from it.
    await run("person.erase", { id: parent.personId, confirm: true }, staff());
    const [kept] = await bookingsOn(id);
    expect(kept).toMatchObject({ person: leo, state: "booked" });
    expect(kept?.adult ?? null).toBeNull();
    expect(kept?.adultName ?? "").not.toContain("Priya");
  });
});

describe("what is ticked before booking", () => {
  it("is asked of everyone who books, in the business's own words", async () => {
    const id = await klass(await typeOf({ bookingTick: "Everyone booked is toilet trained" }));
    const { parent } = await family();
    expect(await book(parent, id)).toMatchObject({
      reason: "tick_needed",
      adult: { tick: "Everyone booked is toilet trained" },
    });
    expect(await book(parent, id, { ticked: "Something else" })).toMatchObject({
      reason: "tick_needed",
    });
    expect(await book(parent, id, { ticked: "Everyone booked is toilet trained" })).toMatchObject({
      result: "booked",
    });
  });
});

describe("before they book", () => {
  it("anyone reads the rule; only the person, their family and staff who needs one", async () => {
    const { parent, leo } = await family();
    const type = await typeOf({
      adultUnder: 13,
      watchers: true,
      watchersNote: "One adult can watch from the side.",
    });
    const id = await klass(type);
    const visitor = {
      principal: { kind: "public" as const },
      db,
      integrations,
      extensionHost: gymHost,
    };
    const shown = await run<{ class: Record<string, unknown> }>(
      "x.bookings.classGet",
      { classId: id },
      visitor,
    );
    expect(shown.class).toMatchObject({
      adult: { under: 13, most: 2, place: false, tick: null },
      watching: "One adult can watch from the side.",
    });
    const asked = { classId: id, personId: leo };
    expect(await run("x.bookings.withAdult", asked, as(parent))).toMatchObject({
      needed: true,
      adults: [{ personId: parent.personId, name: "Priya", self: true }],
    });
    expect(await run("x.bookings.withAdult", asked, staff())).toMatchObject({ needed: true });
    const stranger = await member("stranger", bornFor(50));
    expect((await failure(run("x.bookings.withAdult", asked, as(stranger)))).details).toMatchObject(
      { code: "not_found" },
    );
  });
});
