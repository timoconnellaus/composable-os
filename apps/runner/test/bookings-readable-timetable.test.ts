// Stage 154, a timetable members can read: the Bookings pack as shipped, in the real host with
// real Postgres and the sandbox. What each check of the spec's "Done when" rests on is the host's:
//
//   - the online link is given to whoever is booked, from the business's minutes before, and by no
//     tool or read to anyone else;
//   - somebody joining online takes no place, and only where the class is here or online;
//   - a cancelled class stays on the timetable with what members read of why, never staff's own
//     reason, says the next of its kind and cannot be booked; a closure fills in the same words;
//   - a class type kept off the website, and a timetable for members, are hidden from visitors in
//     every read, and from nobody signed in;
//   - how many places are left is said as the business chose;
//   - filtering finds the classes of the whole window, and a class on now stays until it ends.
import {
  type ActingUser,
  type CustomerPrincipal,
  type InvocationContext,
  type OutsideInvocationContext,
  refreshSchemaRegistry,
} from "@composable-os/core";
import { beforeAll, describe, expect, it } from "vitest";
import { createAdmin, db, host, newCustomer, refusal, run, unique } from "./helpers.ts";
import { packFiles } from "./pack-files.ts";

const bookings = packFiles("bookings");
const extensionHost: typeof host = {
  ...host,
  shipped: async () => [...(await host.shipped()), { id: "bookings", version: "0.1.0" }],
  commitShipped: (id) =>
    id === "bookings"
      ? host.commit({
          id,
          files: bookings,
          message: "Shipped bookings 0.1.0",
          author: { name: "Composable OS", email: "release@composableos.dev" },
        })
      : host.commitShipped(id),
};

const CLASS = "bookings.class";
const TYPE = "bookings.classtype";
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const LINK = "https://video.example/for-the-booked-only";

let admin: ActingUser;
let mia: CustomerPrincipal;
let leo: CustomerPrincipal;

const staff = (): InvocationContext => ({
  actor: "human",
  user: admin,
  origin: { surface: "ui" },
  db,
  extensionHost,
});
const as = (principal: CustomerPrincipal | { kind: "public" }): OutsideInvocationContext => ({
  principal,
  db,
  extensionHost,
});
const visitor = as({ kind: "public" });

const create = async (object: string, values: Record<string, unknown>) =>
  (await run<{ id: string }>("record.create", { object, values }, staff())).id;
const type = (values: Record<string, unknown> = {}) =>
  create(TYPE, { name: unique("Spin"), ...values });
const klass = (classType: string, startsIn: number, values: Record<string, unknown> = {}) =>
  create(CLASS, {
    classType,
    startsAt: new Date(Date.now() + startsIn).toISOString(),
    endsAt: new Date(Date.now() + startsIn + HOUR).toISOString(),
    timezone: "Australia/Sydney",
    places: 10,
    ...values,
  });
const settings = (values: Record<string, unknown>) =>
  run("extensionSettings.update", { extension: "bookings", values }, staff());

interface Shown {
  id: string;
  state: string;
  running: boolean;
  places: { status: string; available?: number | null };
  cancelled: { reason: string | null; next: { id: string } | null } | null;
  online: { only: boolean; opensAt: string | null } | null;
}
const shown = async (classId: string, who: OutsideInvocationContext) =>
  (await run<{ class: Shown }>("x.bookings.classGet", { classId }, who)).class;
const list = async (input: Record<string, unknown>, who = visitor) =>
  run<{ classes: Shown[]; total: number }>("x.bookings.timetable", input, who);

/** Books somebody in at the desk (it spends nothing), online when asked. */
const bookIn = (who: CustomerPrincipal, classId: string, online = false) =>
  run<{ result: string; reason?: string; bookingId?: string }>(
    "x.bookings.bookFor",
    { classId, personId: who.personId, paidAtDesk: true, ...(online ? { online } : {}) },
    staff(),
  );
const linkOf = (bookingId: string | undefined, who: OutsideInvocationContext) =>
  run<{ result: string; link: string | null; opensAt: string | null }>(
    "x.bookings.joinLink",
    { bookingId },
    who,
  );

beforeAll(async () => {
  admin = await createAdmin();
  await refreshSchemaRegistry(db.query);
  await run("extension.install", { id: "bookings", shipped: true }, staff());
  await refreshSchemaRegistry(db.query);
  mia = (await newCustomer(staff(), "Mia")).principal;
  leo = (await newCustomer(staff(), "Leo")).principal;
}, 120_000);

describe("joining online", () => {
  it("booked ten minutes before, they have the link straight away; earlier, when it opens", async () => {
    const yoga = await type({ online: "also", onlineLink: LINK });
    const soon = await klass(yoga, 10 * MINUTE);
    const later = await klass(yoga, 5 * HOUR);
    const now = await bookIn(mia, soon, true);
    expect(now.result).toBe("booked");
    expect(await linkOf(now.bookingId, as(mia))).toMatchObject({ result: "open", link: LINK });
    const ahead = await bookIn(mia, later, true);
    const wait = await linkOf(ahead.bookingId, as(mia));
    expect(wait).toMatchObject({ result: "wait", link: null });
    const starts = (
      await run<{ values: { startsAt: string } }>(
        "record.get",
        { object: CLASS, id: later },
        staff(),
      )
    ).values.startsAt;
    expect(Date.parse(starts) - Date.parse(wait.opensAt ?? "")).toBe(15 * MINUTE);
  });

  // Every read, by each of three people: ten seconds by itself, twice that on a slow machine.
  it("nobody who is not booked reads the link, by any tool or read", {
    timeout: 60_000,
  }, async () => {
    const yoga = await type({ online: "also", onlineLink: LINK });
    const soon = await klass(yoga, 10 * MINUTE, { onlineLink: `${LINK}-today` });
    const mine = await bookIn(mia, soon);
    expect(await linkOf(mine.bookingId, as(mia))).toMatchObject({ link: `${LINK}-today` });
    // Another member's booking is not one there is; nor is it a visitor's to ask.
    expect(await linkOf(mine.bookingId, as(leo))).toMatchObject({
      result: "refused",
      reason: "not_found",
    });
    await refusal(linkOf(mine.bookingId, visitor));
    const window = { to: new Date(Date.now() + HOUR).toISOString() };
    const answers: unknown[] = [];
    for (const who of [as(leo), visitor, as(mia)]) {
      answers.push(await list(window, who), await shown(soon, who));
      for (const object of [CLASS, TYPE, "bookings.booking"]) {
        answers.push(
          await run("my.list", { object, limit: 200 }, who).catch((error: unknown) =>
            String(error),
          ),
          await run("my.get", { object, id: soon }, who).catch((error: unknown) => String(error)),
        );
      }
      answers.push(await run("capacity.get", { object: CLASS, id: soon }, who));
    }
    answers.push(
      await run("x.bookings.mine", {}, as(mia)),
      await run("x.bookings.mine", {}, as(leo)),
    );
    expect(JSON.stringify(answers)).not.toContain(LINK);
    // Cancelled, the booking gives it no longer.
    await run("x.bookings.cancelFor", { bookingId: mine.bookingId }, staff());
    expect(await linkOf(mine.bookingId, as(mia))).toMatchObject({ result: "refused" });
  });

  it("takes no place in a full class, and is refused where the class is not online too", async () => {
    const yoga = await type({ online: "also", onlineLink: LINK });
    const full = await klass(yoga, 5 * HOUR, { places: 1 });
    expect((await bookIn(leo, full)).result).toBe("booked");
    expect(await bookIn(mia, full)).toMatchObject({ result: "refused", reason: "full" });
    expect((await bookIn(mia, full, true)).result).toBe("booked");
    expect((await shown(full, as(mia))).places).toMatchObject({ available: 0 });
    // Whoever takes no place has none to wait for.
    await refusal(
      create("bookings.booking", {
        class: full,
        person: leo.personId,
        online: true,
        state: "waiting",
      }),
    );
    const here = await klass(yoga, 6 * HOUR, { online: "in_person" });
    expect(await bookIn(mia, here, true)).toMatchObject({
      result: "refused",
      reason: "not_online",
    });
  });

  it("asked to join online, an online only class books them in a place of its own", async () => {
    const yoga = await type({ online: "only", onlineLink: LINK });
    const small = await klass(yoga, 5 * HOUR, { places: 1 });
    expect((await bookIn(mia, small, true)).result).toBe("booked");
    expect((await shown(small, as(mia))).places).toMatchObject({ available: 0 });
    expect(await bookIn(leo, small, true)).toMatchObject({ result: "refused", reason: "full" });
  });

  it("counts towards how many one person books, and staff who go on keep it online", async () => {
    const who = (await newCustomer(staff(), "Ana")).principal;
    const yoga = await type({ online: "also", onlineLink: LINK });
    const only = await type({ online: "only", onlineLink: LINK });
    await settings({ mostAtOnce: 1 });
    try {
      expect((await bookIn(who, await klass(yoga, 5 * HOUR), true)).result).toBe("booked");
      for (const [kind, online] of [
        [yoga, true],
        [only, false],
      ] as const) {
        const input = {
          classId: await klass(kind, 8 * HOUR),
          personId: who.personId,
          paidAtDesk: true,
          online: true,
        };
        const asked = await run("x.bookings.bookFor", input, staff());
        expect(asked).toMatchObject({ result: "confirm", rules: [{ code: "most_at_once" }] });
        const made = await run<{ result: string; bookingId: string }>(
          "x.bookings.bookFor",
          { ...input, anyway: { rules: ["most_at_once"], reason: "Asked nicely" } },
          staff(),
        );
        expect(made.result).toBe("booked");
        const { values } = await run<{ values: Record<string, unknown> }>(
          "record.get",
          { object: "bookings.booking", id: made.bookingId },
          staff(),
        );
        expect(values).toMatchObject({ anywayReason: "Asked nicely" });
        expect(Boolean(values.online)).toBe(online);
      }
    } finally {
      await settings({ mostAtOnce: null });
    }
  });

  it("marked as come, they keep the link until the class ends", async () => {
    const yoga = await type({ online: "also", onlineLink: LINK });
    const soon = await klass(yoga, 5 * MINUTE);
    const mine = await bookIn(mia, soon, true);
    await run("x.bookings.markAttended", { bookingId: mine.bookingId }, staff());
    // The class starts.
    await run(
      "record.update",
      {
        object: CLASS,
        id: soon,
        values: { startsAt: new Date(Date.now() - MINUTE).toISOString() },
      },
      staff(),
    );
    const { bookings } = await run<{
      bookings: { id: string; state: string; online: { joining: boolean } | null }[];
    }>("x.bookings.mine", {}, as(mia));
    expect(bookings.find((b) => b.id === mine.bookingId)).toMatchObject({
      state: "attended",
      online: { joining: true },
    });
    expect(await linkOf(mine.bookingId, as(mia))).toMatchObject({ result: "open", link: LINK });
  });

  it("takes only a web address as the link", async () => {
    for (const onlineLink of ["javascript:alert(1)", "intent://video", "ftp://video.example/a"]) {
      await refusal(type({ online: "also", onlineLink }));
    }
    await type({ online: "also", onlineLink: "http://video.example/a" });
  });
});

describe("a cancelled class", () => {
  it("stays on the timetable with what members read and the next to book, and is not booked", async () => {
    const spin = await type();
    const off = await klass(spin, 5 * HOUR);
    const next = await klass(spin, 29 * HOUR);
    await bookIn(mia, off);
    await run(
      "x.bookings.cancelClass",
      { classId: off, reason: "Private: a dispute over pay", membersReason: "Mia is away today." },
      staff(),
    );
    for (const who of [as(mia), as(leo), visitor]) {
      const seen = (await list({ classType: spin }, who)).classes;
      expect(seen.map((c) => [c.id, c.state])).toEqual([
        [off, "cancelled"],
        [next, "scheduled"],
      ]);
      expect(seen[0]?.cancelled).toMatchObject({
        reason: "Mia is away today.",
        next: { id: next },
      });
      expect(JSON.stringify([seen, await shown(off, who)])).not.toContain("Private");
    }
    // Whoever was booked reads the same, and nothing of staff's own reason.
    const mine = await run("x.bookings.mine", {}, as(mia));
    expect(JSON.stringify(mine)).toContain("Mia is away today.");
    expect(JSON.stringify(mine)).not.toContain("Private");
    expect(await bookIn(leo, off)).toMatchObject({ result: "refused", reason: "not_running" });
    expect(await run("x.bookings.book", { classId: off }, as(leo))).toMatchObject({
      result: "refused",
      reason: "not_running",
    });
  });

  it("a closure writes what members read on every class it cancels, never its own name", async () => {
    const spin = await type();
    const startsAt = "2031-06-04T02:00:00.000Z";
    const inside = await create(CLASS, {
      classType: spin,
      startsAt,
      endsAt: "2031-06-04T03:00:00.000Z",
      timezone: "Australia/Sydney",
      places: 10,
    });
    await run(
      "x.bookings.closeGym",
      {
        from: "2031-06-04",
        until: "2031-06-04",
        today: "2031-06-01",
        reason: "Private: the boiler",
        membersReason: "Closed for repairs.",
      },
      staff(),
    );
    const seen = await shown(inside, visitor);
    expect(seen.cancelled?.reason).toBe("Closed for repairs.");
    expect(JSON.stringify(seen)).not.toContain("Private");
  });
});

describe("who reads the timetable", () => {
  it("a class type kept off the website is a member's to see, and never a visitor's", async () => {
    const hidden = await type({ offWebsite: true });
    const id = await klass(hidden, 5 * HOUR);
    expect((await list({ classType: hidden })).total).toBe(0);
    await refusal(shown(id, visitor));
    expect(
      await run("x.bookings.buy", { classId: id, email: "a@visitor.example" }, visitor),
    ).toMatchObject({ result: "refused" });
    expect((await list({ classType: hidden }, as(leo))).total).toBe(1);
  });

  it("a timetable for members shows a visitor nothing; everyone again shows it", async () => {
    const spin = await type();
    const id = await klass(spin, 5 * HOUR);
    await settings({ timetableFor: "members" });
    expect(await list({})).toMatchObject({ total: 0, choices: { classTypes: [] } });
    await refusal(shown(id, visitor));
    expect((await list({ classType: spin }, as(leo))).total).toBe(1);
    await settings({ timetableFor: "everyone" });
    expect((await list({ classType: spin })).total).toBe(1);
  });

  it("places left: always, only when nearly full, or never", async () => {
    const spin = await type();
    const roomy = await klass(spin, 5 * HOUR);
    const nearly = await klass(spin, 6 * HOUR, { places: 3 });
    const said = async (placesLeft: string) => {
      await settings({ placesLeft });
      return [(await shown(roomy, visitor)).places, (await shown(nearly, visitor)).places].map(
        (p) => p.available ?? null,
      );
    };
    expect(await said("low")).toEqual([null, 3]);
    expect(await said("availability")).toEqual([null, null]);
    expect(await said("exact")).toEqual([10, 3]);
  });
});

describe("what is on the list", () => {
  it("one on now stays until it ends, one that is over is gone", async () => {
    const spin = await type();
    await klass(spin, -61 * MINUTE);
    const now = await klass(spin, -20 * MINUTE);
    const next = await klass(spin, 2 * HOUR);
    const { classes } = await list({ classType: spin });
    expect(classes.map((c) => [c.id, c.running])).toEqual([
      [now, true],
      [next, false],
    ]);
  });

  it("filters by coach and label across every class there is", async () => {
    const [sam, tess] = await Promise.all(
      ["Sam Okafor", "Tess Moran"].map((name) =>
        create("bookings.staffmember", { name: unique(name) }),
      ),
    );
    const [silent, low] = await Promise.all(
      ["Silent", "Low impact"].map((name) => create("bookings.label", { name: unique(name) })),
    );
    const quiet = await type({ labels: [silent] });
    const loud = await type();
    await klass(loud, 5 * HOUR, { staffMember: sam });
    const both = await klass(quiet, 26 * HOUR, { staffMember: sam });
    await klass(quiet, 27 * HOUR, { staffMember: tess });
    const own = await klass(loud, 28 * HOUR, { staffMember: sam, labels: [low] });
    const ids = async (labels: (string | undefined)[]) =>
      (await list({ staffMembers: [sam], labels, limit: 1 })) satisfies { total: number };
    expect(await ids([silent])).toMatchObject({ total: 1, classes: [{ id: both }] });
    expect(await ids([silent, low])).toMatchObject({ total: 2, next: 1 });
    const rest = await list({ staffMembers: [sam], labels: [silent, low], limit: 1, skip: 1 });
    expect(rest.classes.map((c) => c.id)).toEqual([own]);
  });
});
