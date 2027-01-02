// A timetable members can read (stage 154), against the SDK's test host: what the timetable tool
// filters by and how far, what it says of a cancelled class, a stand-in and an online one, and
// what the tools ask the host for. What the host refuses, and who it gives the link, is tested
// against the real host (packages/core/test/given-and-visitors.test.ts, and
// apps/runner/test/bookings-readable-timetable.test.ts for this pack).
import { createTestHost, ExtensionToolError } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import bookings from "../index.ts";

const MEMBER = { kind: "customer", customerId: "cus_1", personId: "per_me" } as const;
const PUBLIC = { kind: "public" } as const;
const STAFF = { kind: "staff", userId: "usr_desk", name: "Desk" } as const;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** So many days from today in Sydney, at an hour of its clock (UTC+10 or +11: found by trying both). */
const inSydney = (days: number, hour: number): string => {
  // Sydney's own day, not UTC's: they differ until late morning there.
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(
    new Date(Date.now() + days * DAY),
  );
  const base = Date.parse(`${day}T00:00:00Z`);
  for (const offset of [10, 11]) {
    const at = new Date(base + (hour - offset) * HOUR);
    const local = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Australia/Sydney",
      hour: "2-digit",
      hourCycle: "h23",
    }).format(at);
    if (Number(local) === hour) return at.toISOString();
  }
  throw new Error("no such hour");
};

type Row = Record<string, unknown> & { id: string };
const klass = (id: string, startsAt: string, values: Record<string, unknown> = {}): Row => ({
  id,
  title: "Spin",
  classType: "ct_spin",
  startsAt,
  endsAt: new Date(Date.parse(startsAt) + HOUR).toISOString(),
  timezone: "Australia/Sydney",
  staffMember: "stf_mia",
  usualStaffMember: "stf_mia",
  state: "scheduled",
  ...values,
});

const TYPES: Row[] = [
  { id: "ct_spin", name: "Spin", labels: ["lbl_silent"] },
  { id: "ct_yoga", name: "Yoga Flow", online: "also" },
];
const PEOPLE: Row[] = [
  { id: "stf_mia", name: "Mia Laurent" },
  { id: "stf_sam", name: "Sam Okafor" },
];
const LABELS: Row[] = [
  { id: "lbl_silent", name: "Silent" },
  { id: "lbl_beginner", name: "Beginner" },
];

type Condition = {
  field?: string;
  op?: string;
  value?: unknown;
  and?: Condition[];
  or?: Condition[];
};
/** The filters these tools send, as the host answers them. */
function holds(row: Row, where: Condition | undefined): boolean {
  if (!where) return true;
  if (where.and) return where.and.every((one) => holds(row, one));
  if (where.or) return where.or.some((one) => holds(row, one));
  const value = row[where.field as string] ?? null;
  const wanted = where.value;
  if (where.op === "is_null") return value === null;
  if (where.op === "in") return (wanted as unknown[]).includes(value);
  if (where.op === "eq") return value === wanted;
  if (value === null) return false;
  if (where.op === "gt") return String(value) > String(wanted);
  if (where.op === "gte") return String(value) >= String(wanted);
  if (where.op === "lt") return String(value) < String(wanted);
  throw new Error(`filter ${where.op}`);
}

function host(
  classes: Row[],
  operations: Record<string, (input: Record<string, unknown>) => unknown> = {},
) {
  const rows: Record<string, Row[]> = {
    "bookings.class": classes,
    "bookings.classtype": TYPES,
    "bookings.staffmember": PEOPLE,
    "bookings.label": LABELS,
  };
  const list = (input: Record<string, unknown>) => {
    const found = (rows[String(input.object)] ?? [])
      .filter((row) => holds(row, input.filter as Condition))
      .sort((a, b) => String(a.startsAt ?? a.id).localeCompare(String(b.startsAt ?? b.id)));
    // Pages, as the host's: what is asked for at a time, and where to go on from.
    const from = Number(input.cursor ?? 0);
    const to = from + Number(input.limit ?? 50);
    return {
      items: found.slice(from, to).map(({ id, ...values }) => ({ id, values })),
      nextCursor: to < found.length ? String(to) : null,
    };
  };
  return createTestHost(bookings, {
    records: { "bookings.class": classes, "bookings.classtype": TYPES },
    operations: {
      // The one place there is, open.
      "location.list": () => ({ items: [{ id: "loc_main", name: "Main", state: "open" }] }),
      "public.list": list,
      // Open to everybody already (booking-rules.test.ts has when a class opens).
      "capacity.entry": () => ({ entries: [] }),
      // Nobody needs an adult with them (stage 167).
      "ages.adults": () => ({ items: [], adults: [] }),
      "capacity.get": (input) => {
        const row = classes.find((c) => c.id === input.id);
        const online = row?.online ?? TYPES.find((t) => t.id === row?.classType)?.online;
        return {
          object: "bookings.class",
          id: input.id,
          status: "available",
          available: 9,
          places: 14,
          ...(online ? { gives: { onlineLink: { opensAt: "opens", closesAt: "closes" } } } : {}),
        };
      },
      ...operations,
    },
  });
}

interface Answer {
  classes: {
    id: string;
    state: string;
    running: boolean;
    cancelled: { reason: string | null; next: { id: string } | null } | null;
    standsInFor: { name: string } | null;
    labels: { name: string }[];
    online: { only: boolean; opensAt: string } | null;
  }[];
  total: number;
  next: number | null;
  choices: Record<string, unknown>;
}

const sydneyDate = (at: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date(at));

const timetable = (h: ReturnType<typeof host>, input: Record<string, unknown> = {}) =>
  h.runTool<Answer>("timetable", input, { caller: PUBLIC });
const found = (answer: Answer) => answer.classes.map((c) => c.id);

describe("filtering the timetable", () => {
  it("by coach and label finds the right classes over the whole window, not only one page", async () => {
    // 450 classes in the window; the three wanted are among the last, past two whole pages.
    const start = Date.now() + HOUR;
    const many = Array.from({ length: 450 }, (_, i) =>
      klass(`cls_${String(i).padStart(3, "0")}`, new Date(start + i * 60_000).toISOString(), {
        classType: "ct_yoga",
        ...(i >= 440 && i % 4 === 0 ? { staffMember: "stf_sam", labels: ["lbl_beginner"] } : {}),
        // Sam's, without the label; and the label, without Sam.
        ...(i === 3 ? { staffMember: "stf_sam" } : {}),
        ...(i === 5 ? { labels: ["lbl_beginner"] } : {}),
      }),
    );
    const h = host(many);
    const wanted = { staffMembers: ["stf_sam"], labels: ["lbl_beginner"] };
    const out = await timetable(h, { ...wanted, limit: 2 });
    expect(found(out)).toEqual(["cls_440", "cls_444"]);
    expect(out).toMatchObject({ total: 3, next: 2 });
    const rest = await timetable(h, { ...wanted, limit: 2, skip: 2 });
    expect(found(rest)).toEqual(["cls_448"]);
    expect(rest.next).toBeNull();
  });

  it("by class type, part of the day, a class type's label, and online", async () => {
    const h = host([
      klass("cls_dawn", inSydney(2, 6)),
      klass("cls_noon", inSydney(2, 12), { classType: "ct_yoga" }),
      klass("cls_four", inSydney(2, 16), { classType: "ct_yoga", online: "in_person" }),
      klass("cls_late", inSydney(2, 19), { staffMember: "stf_sam" }),
    ]);
    const by = async (input: Record<string, unknown>) => found(await timetable(h, input));
    expect(await by({ times: ["morning"] })).toEqual(["cls_dawn"]);
    expect(await by({ times: ["midday"] })).toEqual(["cls_noon"]);
    expect(await by({ times: ["evening"] })).toEqual(["cls_four", "cls_late"]);
    expect(await by({ classTypes: ["ct_yoga"] })).toEqual(["cls_noon", "cls_four"]);
    // The label is on the class type: every class of it has it.
    expect(await by({ labels: ["lbl_silent"] })).toEqual(["cls_dawn", "cls_late"]);
    // One class says it is here only, whatever its class type says.
    expect(await by({ online: true })).toEqual(["cls_noon"]);
    // What there is to choose from is the window's, whatever is chosen now.
    const { choices, total } = await timetable(h, { times: ["morning"] });
    expect(total).toBe(1);
    expect(choices).toEqual({
      classTypes: [
        { id: "ct_spin", name: "Spin" },
        { id: "ct_yoga", name: "Yoga Flow" },
      ],
      staffMembers: [
        { id: "stf_mia", name: "Mia Laurent" },
        { id: "stf_sam", name: "Sam Okafor" },
      ],
      labels: [{ id: "lbl_silent", name: "Silent" }],
      online: true,
    });
  });
});

describe("what is on the list", () => {
  it("a class that is over leaves it; one on now stays until it ends", async () => {
    const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
    const h = host([
      klass("cls_over", ago(61)),
      klass("cls_now", ago(20)),
      klass("cls_next", new Date(Date.now() + HOUR).toISOString()),
    ]);
    const out = await timetable(h);
    expect(out.classes.map((c) => [c.id, c.running])).toEqual([
      ["cls_now", true],
      ["cls_next", false],
    ]);
  });

  it("asked by date, answers that day's classes by the class's own clock", async () => {
    const [early, late] = [inSydney(3, 6), inSydney(3, 21)];
    const h = host([
      klass("cls_before", inSydney(2, 21)),
      // Six in the morning in Sydney is still the day before in UTC.
      klass("cls_early", early),
      klass("cls_late", late),
      klass("cls_after", inSydney(4, 6)),
    ]);
    const day = sydneyDate(early);
    expect(sydneyDate(late)).toBe(day);
    expect(found(await timetable(h, { day }))).toEqual(["cls_early", "cls_late"]);
    expect(found(await timetable(h, { day, days: 2 }))).toEqual([
      "cls_early",
      "cls_late",
      "cls_after",
    ]);
    // One on now is on today's list, though it began before midnight.
    const now = klass("cls_now", new Date(Date.now() - HOUR / 2).toISOString());
    expect(
      found(await timetable(host([now]), { day: sydneyDate(new Date().toISOString()) })),
    ).toEqual(["cls_now"]);
  });

  it("a cancelled class, with what members read and the next of its kind", async () => {
    const h = host([
      klass("cls_off", inSydney(1, 19), {
        state: "cancelled",
        membersReason: "Mia is away today.",
        cancelledReason: "Mia has not been paid",
      }),
      klass("cls_other", inSydney(2, 9), { classType: "ct_yoga" }),
      klass("cls_off_too", inSydney(2, 17), { state: "cancelled" }),
      klass("cls_spin", inSydney(3, 17)),
    ]);
    const out = await timetable(h);
    expect(out.classes[0]).toMatchObject({
      id: "cls_off",
      state: "cancelled",
      cancelled: { reason: "Mia is away today.", next: { id: "cls_spin" } },
    });
    expect(out.classes[1]?.cancelled).toBeNull();
    // Cancelled with nothing written for members: they read only that it is off.
    expect(out.classes[2]?.cancelled).toMatchObject({ reason: null, next: { id: "cls_spin" } });
    expect(JSON.stringify(out)).not.toContain("paid");
  });

  it("who somebody is standing in for, and nobody when nobody is", async () => {
    const h = host([
      klass("cls_sam", inSydney(2, 9), { staffMember: "stf_sam" }),
      klass("cls_mia", inSydney(2, 10)),
      klass("cls_none", inSydney(2, 11), { staffMember: null }),
      klass("cls_once", inSydney(2, 12), { usualStaffMember: null }),
    ]);
    const out = await timetable(h);
    expect(out.classes.map((c) => c.standsInFor?.name ?? null)).toEqual([
      "Mia Laurent",
      null,
      null,
      null,
    ]);
  });

  it("an online class says when its link opens, and never the link", async () => {
    const h = host([
      klass("cls_both", inSydney(2, 9), { classType: "ct_yoga", onlineLink: "https://secret" }),
      klass("cls_only", inSydney(2, 10), { online: "only" }),
      klass("cls_here", inSydney(2, 11)),
    ]);
    const out = await timetable(h);
    expect(out.classes.map((c) => c.online)).toEqual([
      { only: false, opensAt: "opens", closesAt: "closes" },
      { only: true, opensAt: "opens", closesAt: "closes" },
      null,
    ]);
    expect(JSON.stringify(out)).not.toContain("secret");
  });
});

describe("joining online", () => {
  it("book asks for no place and never for the waitlist", async () => {
    const asked: unknown[] = [];
    const h = host([], {
      "my.create": (input) => {
        asked.push(input.values);
        throw new ExtensionToolError("invalid_input", "No", { rule: "claim_unless" });
      },
    });
    const out = await h.runTool("book", { classId: "cls_1", online: true }, { caller: MEMBER });
    expect(out).toMatchObject({ result: "refused", reason: "not_online" });
    expect(asked).toEqual([{ class: "cls_1", online: true }]);
  });

  it("joinLink passes on the host's answer: open, not yet, over, none added, not theirs", async () => {
    const at = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();
    const answer = async (value: string | null, opens: number, closes: number) => {
      const h = host([], {
        "my.given": (input) => {
          expect(input).toEqual({ object: "bookings.booking", id: "bkg_1", key: "onlineLink" });
          return { value, opensAt: at(opens), closesAt: at(closes) };
        },
      });
      return h.runTool<{ result: string; link: string | null }>(
        "joinLink",
        { bookingId: "bkg_1" },
        { caller: MEMBER },
      );
    };
    expect(await answer("https://video.example/a", -10, 50)).toMatchObject({
      result: "open",
      link: "https://video.example/a",
    });
    expect(await answer(null, 10, 70)).toMatchObject({ result: "wait", link: null });
    expect(await answer(null, -10, 50)).toMatchObject({ result: "no_link", link: null });
    expect(await answer(null, -90, -30)).toMatchObject({ result: "over", link: null });
    const notMine = host([], {
      "my.given": () => {
        throw new ExtensionToolError("not_found", "No such booking");
      },
    });
    expect(
      await notMine.runTool("joinLink", { bookingId: "bkg_1" }, { caller: MEMBER }),
    ).toMatchObject({ result: "refused", reason: "not_found" });
  });
});

describe("staff", () => {
  const one = {
    date: "2031-02-03",
    time: "17:30",
    length: 45,
    timeZone: "Australia/Sydney",
    places: 20,
  };

  it("add a one-off class of a class there is, at a local time, with its note and wet place", async () => {
    const h = host([]);
    const out = await h.runTool<{ classTypeId: string }>(
      "classOnce",
      { ...one, classTypeId: "ct_spin", notes: "Bring a jumper.", wetPlace: "The hall" },
      { caller: STAFF },
    );
    expect(out).toMatchObject({ result: "added", classTypeId: "ct_spin" });
    const made = h.calls.filter((c) => c.operation === "record.create").map((c) => c.input);
    expect(made).toEqual([
      {
        object: "bookings.class",
        values: {
          classType: "ct_spin",
          // 5:30 pm in Sydney's summer, eleven hours ahead of UTC.
          startsAt: "2031-02-03T06:30:00.000Z",
          endsAt: "2031-02-03T07:15:00.000Z",
          timezone: "Australia/Sydney",
          places: 20,
          notes: "Bring a jumper.",
          wetPlace: "The hall",
        },
      },
    ]);
  });

  it("add one of a new class, refused for a name there is and a time that has passed", async () => {
    const h = host([]);
    await h.runTool("classOnce", { ...one, name: "Open day" }, { caller: STAFF });
    const made = h.calls.filter((c) => c.operation === "record.create").map((c) => c.input);
    expect(made).toMatchObject([
      { object: "bookings.classtype", values: { name: "Open day" } },
      { object: "bookings.class" },
    ]);
    await expect(
      host([]).runTool("classOnce", { ...one, name: "spin" }, { caller: STAFF }),
    ).rejects.toThrow(/already a class/);
    await expect(
      host([]).runTool(
        "classOnce",
        { ...one, date: "2020-02-03", classTypeId: "ct_spin" },
        { caller: STAFF },
      ),
    ).rejects.toThrow(/has passed/);
  });
});
