// Stage 158 (ADRs 2180 to 2182): a room customers book by time, whole or by the place. The database
// counts who is in it at every moment, margins included, and never lets it be shared and taken
// whole at once. The host offers its free times and refuses a customer any other; its limits hold
// against two phones at once. A plan pays for rooms it includes on a count of their own.
import { validateManifest } from "@composable-os/sdk";
import { beforeAll, describe, expect, it } from "vitest";
import {
  type ActingUser,
  type CustomerPrincipal,
  coreRegistry,
  createInvoker,
  invoke,
} from "../src/index.ts";
import { declareCustomers, outside } from "./customer-fixtures.ts";
import { rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, unique } from "./helpers.ts";

const ext = extId("byt");
const ROOM = `${ext}.room`;
const LENGTH = `${ext}.length`;
const KLASS = `${ext}.klass`;
const BOOKING = `${ext}.booking`;
const PLAN = `${ext}.plan`;
const MEMBERSHIP = `${ext}.membership`;

type Objects = NonNullable<Parameters<typeof manifest>[1]>["objects"];

const states = (...values: string[]) => ({
  type: "select",
  label: "State",
  options: values.map((value) => ({ value, label: value })),
});

const objects = {
  room: {
    label: "Room",
    plural: "Rooms",
    titleField: "name",
    fields: {
      name: { type: "text", label: "Name", required: true },
      exclusive: { type: "boolean", label: "One booking at a time", default: false },
      open: { type: "boolean", label: "Members book it", default: false },
      shared: { type: "boolean", label: "By the place", default: false },
      most: { type: "number", label: "Most people" },
      gap: { type: "number", label: "Kept free after" },
      step: { type: "number", label: "Starts every" },
      ahead: { type: "number", label: "Days ahead" },
      day: { type: "number", label: "Most a day" },
      week: { type: "number", label: "Most a week" },
      row: { type: "boolean", label: "Back to back", default: false },
      hours: {
        type: "select",
        label: "Open",
        options: ["business", "staffed", "own"].map((value) => ({ value, label: value })),
      },
    },
    keepsHours: { field: "hours" },
    public: { read: ["name"] },
  },
  length: {
    label: "Length",
    plural: "Lengths",
    titleField: "name",
    fields: {
      name: { type: "text", label: "Name", required: true },
      room: { type: "relation", label: "Room", to: ROOM },
      minutes: { type: "number", label: "Minutes" },
    },
    public: { read: ["name", "room", "minutes"] },
  },
  klass: {
    label: "Class",
    plural: "Classes",
    titleField: "name",
    fields: {
      name: { type: "text", label: "Name" },
      room: { type: "relation", label: "Room", to: ROOM },
      startsAt: { type: "datetime", label: "Starts at", required: true },
      endsAt: { type: "datetime", label: "Ends at", required: true },
      state: states("on", "off"),
    },
    states: {
      field: "state",
      initial: "on",
      moves: [{ from: "on", to: "off", by: ["staff"], final: true }],
    },
    occupies: {
      thing: "room",
      starts: "startsAt",
      ends: "endsAt",
      live: ["on"],
      only: ["exclusive", "open"],
    },
  },
  plan: {
    label: "Plan",
    plural: "Plans",
    titleField: "name",
    fields: {
      name: { type: "text", label: "Name", required: true },
      rooms: { type: "relation", label: "Rooms", to: ROOM, many: true },
      roomUses: { type: "number", label: "Room bookings a week" },
    },
  },
  membership: {
    label: "Membership",
    plural: "Memberships",
    titleField: "name",
    fields: {
      name: { type: "text", label: "Name", required: true },
      plan: { type: "relation", label: "Plan", to: PLAN },
      person: { type: "relation", label: "Person", to: "person" },
      uses: { type: "number", label: "Classes" },
      state: states("active", "ended"),
    },
    states: {
      field: "state",
      initial: "active",
      moves: [{ from: "active", to: "ended", by: ["staff"], final: true }],
    },
    allowance: {
      holds: {
        person: "person",
        uses: "uses",
        per: "week",
        live: ["active"],
        spendsOn: {
          object: "booking",
          when: [{ field: "roomId", in: "plan.rooms", empty: "none" }],
          apart: { uses: "plan.roomUses", per: "week" },
        },
      },
    },
  },
  booking: {
    label: "Room booking",
    plural: "Room bookings",
    titleField: "title",
    fields: {
      title: { type: "text", label: "Title" },
      room: { type: "relation", label: "Room", to: ROOM, required: true },
      length: { type: "relation", label: "Length", to: LENGTH },
      person: { type: "relation", label: "For", to: "person" },
      startsAt: { type: "datetime", label: "Starts at", required: true },
      endsAt: { type: "datetime", label: "Ends at", required: true },
      people: { type: "number", label: "People" },
      roomId: { type: "text", label: "Room booked", readOnly: true },
      holder: { type: "text", label: "Paid from" },
      owes: { type: "boolean", label: "Pays there", readOnly: true },
      movedFrom: { type: "relation", label: "Moved from", to: BOOKING, readOnly: true },
      state: states("booked", "cancelled", "moved", "attended"),
    },
    states: {
      field: "state",
      initial: "booked",
      moves: [
        { from: "booked", to: "cancelled", by: ["staff", "customer"], final: true },
        { from: "booked", to: "attended", by: ["staff"] },
        { from: "booked", to: "moved", by: ["staff", "customer"], final: true },
      ],
    },
    occupies: {
      thing: "room",
      starts: "startsAt",
      ends: "endsAt",
      live: ["booked", "attended"],
      after: { field: "room.gap" },
      people: { field: "people", most: "most", shared: "shared" },
      open: {
        person: "person",
        when: "open",
        length: { by: "length", field: "minutes", of: "room" },
        step: "step",
        ahead: "ahead",
        inDay: "day",
        inWeek: "week",
        inRow: "row",
      },
    },
    allowance: {
      spends: {
        person: "person",
        holder: "holder",
        spendIn: ["booked"],
        returnIn: ["cancelled", "moved"],
        at: "startsAt",
        copy: { roomId: "room.id" },
        movedFrom: { field: "movedFrom", state: "moved" },
        owed: { field: "owes", when: "room.open" },
      },
    },
  },
} as unknown as Objects;

const fixture = manifest(ext, { objects });

// A Sunday morning in Sydney; `at(9)` is 09:00 there the next day, a Monday.
const NOW = "2031-06-01T00:00:00.000Z";
const at = (hour: number) =>
  new Date(Date.parse("2031-06-01T14:00:00.000Z") + hour * 3_600_000).toISOString();

let admin: ActingUser;
let extUser: ActingUser;
const staff = (now = NOW) => context(admin, { clock: () => new Date(now) });
const { invokeByName } = createInvoker(coreRegistry);
type Result = {
  ok: boolean;
  value?: { id: string };
  error?: { code: string; message: string; details?: Record<string, unknown> };
};
async function outcome(name: string, input: unknown, ctx: Parameters<typeof invokeByName>[2]) {
  try {
    return { ok: true, value: await invokeByName(name, input, ctx) } as Result;
  } catch (error) {
    return { ok: false, error: (error as { toJSON(): never }).toJSON() } as Result;
  }
}
const mine = (who: CustomerPrincipal, now = NOW) =>
  outside(who, { tool: { extension: ext, tool: "book" }, clock: () => new Date(now) });

async function create(object: string, values: Record<string, unknown>, now = NOW) {
  return ((await invoke("record.create", { object, values }, staff(now))) as { id: string }).id;
}
/** Staff booking someone in, through the pack's own tool: it is the tool that says they pay there. */
const desk = async (values: Record<string, unknown>) =>
  invoke("record.create", { object: BOOKING, values }, tool());
async function customer(): Promise<CustomerPrincipal> {
  const { id } = await invoke("person.create", { displayName: unique("Member") }, staff());
  return { kind: "customer", customerId: `cus_${unique("c")}`, personId: id as string };
}
async function room(values: Record<string, unknown> = {}, lengths = [30, 60]) {
  const id = await create(ROOM, {
    name: unique("Sauna"),
    open: true,
    most: 4,
    step: 30,
    ahead: 14,
    row: true,
    ...values,
  });
  const byMinutes: Record<number, string> = {};
  for (const minutes of lengths) {
    byMinutes[minutes] = await create(LENGTH, { name: `${minutes}`, room: id, minutes });
  }
  return { id, lengths: byMinutes };
}
type Room = Awaited<ReturnType<typeof room>>;

const values = (r: Room, hour: number, minutes: number, more: Record<string, unknown> = {}) => ({
  room: r.id,
  length: r.lengths[minutes],
  startsAt: at(hour),
  endsAt: at(hour + minutes / 60),
  ...more,
});
const book = (
  who: CustomerPrincipal,
  r: Room,
  hour: number,
  minutes = 60,
  more: Record<string, unknown> = {},
) =>
  outcome(
    "my.create",
    { object: BOOKING, values: { ...values(r, hour, minutes, more), owes: true } },
    mine(who),
  );
const free = async (
  who: CustomerPrincipal | null,
  r: Room,
  minutes: number,
  hours: [number, number],
  more: Record<string, unknown> = {},
) => {
  const result = await outcome(
    "rooms.free",
    {
      object: BOOKING,
      roomId: r.id,
      length: r.lengths[minutes],
      from: at(hours[0]),
      to: at(hours[1]),
      ...more,
    },
    who ? mine(who) : tool(),
  );
  expect(result, JSON.stringify(result)).toMatchObject({ ok: true });
  return (
    result.value as unknown as {
      times: { startsAt: string; left: number | null; passes: string | null }[];
    }
  ).times;
};
const hoursOf = (times: { startsAt: string }[]) =>
  times.map((t) => (Date.parse(t.startsAt) - Date.parse(at(0))) / 3_600_000);
const tool = () =>
  context(extUser, {
    actor: "extension",
    clock: () => new Date(NOW),
    extension: {
      id: ext,
      permissions: {
        operations: ["rooms.free", "rooms.passes"],
        objects: { [BOOKING]: ["read", "write"] },
      } as never,
      tool: {
        name: "rooms",
        humanOnly: true,
        permission: "records:write",
        calledBy: { account: admin.id, actor: "human" },
      },
    },
  });
const idOf = (result: Result) => {
  expect(result, JSON.stringify(result)).toMatchObject({ ok: true });
  return (result.value as { id: string }).id;
};
const refused = (rule: string) => ({ ok: false, error: { details: { rule } } });

beforeAll(async () => {
  admin = await createUser("admin");
  extUser = await createUser("member");
  await rawSql.run("UPDATE core_user SET kind = 'extension' WHERE id = ?", extUser.id);
  await rawSql.run(
    "INSERT INTO core_settings (key, value, updated_at) VALUES ('org_timezone', ?, 'now') ON CONFLICT (key) DO UPDATE SET value = excluded.value",
    JSON.stringify("Australia/Sydney"),
  );
  await rawSql.run("UPDATE core_location SET timezone = 'Australia/Sydney'");
  await reconcile(fixture, NOW);
  await rawSql.run(
    "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', '1.0.0', 'c1', ?, ?, ?, ?)",
    ext,
    JSON.stringify({
      id: ext,
      permissions: {
        operations: ["rooms.free", "rooms.passes", "allowance.options", "my.create", "my.update"],
        objects: { [BOOKING]: ["read", "write"] },
      },
      tools: {
        book: {
          description: "Book",
          risk: "write",
          audiences: ["customer"],
          customerFields: { [BOOKING]: ["owes", "movedFrom"] },
        },
      },
    }),
    admin.id,
    NOW,
    NOW,
  );
  await declareCustomers({
    [MEMBERSHIP]: { field: "person", read: ["name"], write: [] },
    [BOOKING]: {
      field: "person",
      read: ["room", "length", "startsAt", "endsAt", "people", "state", "holder", "owes"],
      write: ["room", "length", "startsAt", "endsAt", "people", "state", "holder"],
    },
  });
}, 60_000);

describe("the declaration", () => {
  it("passes the contract, and its mistakes are named", () => {
    expect(validateManifest(fixture).issues).toEqual([]);
    const copy = structuredClone(fixture);
    // biome-ignore lint/suspicious/noExplicitAny: a test breaks the declaration on purpose.
    const occupies = (copy.objects.booking as any).occupies;
    occupies.people = { field: "title", most: "name", shared: "most" };
    occupies.open.when = "most";
    occupies.open.person = "room";
    occupies.open.length = { by: "room", field: "name", of: "exclusive" };
    // biome-ignore lint/suspicious/noExplicitAny: as above.
    (copy.objects.klass as any).occupies.only = ["exclusive", "name"];
    expect(validateManifest(copy).issues.map((i) => i.path)).toEqual(
      expect.arrayContaining([
        "objects.booking.occupies.people.field",
        "objects.booking.occupies.people.most",
        "objects.booking.occupies.people.shared",
        "objects.booking.occupies.open.when",
        "objects.booking.occupies.open.person",
        "objects.booking.occupies.open.length.field",
        "objects.klass.occupies.only",
      ]),
    );
  });
});

describe("by the place", () => {
  it("counts who is there at each moment: begun at 5:00 and at 5:30, right at 5:45", async () => {
    const r = await room({ shared: true });
    const [a, b, c] = [await customer(), await customer(), await customer()];
    idOf(await book(a, r, 17, 60, { people: 2 }));
    idOf(await book(b, r, 17.5, 60, { people: 1 }));
    // At 5:45 three are there, so one place is left from 5:30 to 6:00.
    const times = await free(c, r, 30, [17, 19]);
    expect(times.map((t) => [hoursOf([t])[0], t.left])).toEqual([
      [17, 2],
      [17.5, 1],
      [18, 3],
      [18.5, 4],
    ]);
    expect(await book(c, r, 17.5, 60, { people: 2 })).toMatchObject(refused("not_free_time"));
    // Staff are refused by the count itself.
    await expect(
      desk({ ...values(r, 17.5, 60), people: 2, person: c.personId, owes: true }),
    ).rejects.toMatchObject({ code: "conflict", details: { rule: "room_full" } });
    idOf(await book(c, r, 17.5, 60, { people: 1 }));
    expect(hoursOf(await free(await customer(), r, 30, [17, 19]))).toEqual([17, 18, 18.5]);
  });

  it("gives the last place to one of many phones at once", async () => {
    const r = await room({ shared: true, most: 3 });
    const people = await Promise.all(Array.from({ length: 10 }, customer));
    const results = await Promise.all(people.map((who, i) => book(who, r, 9 + (i % 2) / 2, 60)));
    // Those from 9:00 and those from 9:30 are all there at 9:45: three of them, whoever they are.
    expect(results.filter((x) => x.ok)).toHaveLength(3);
    for (const x of results.filter((y) => !y.ok)) {
      expect(["not_free_time"], JSON.stringify(x)).toContain(x.error?.details?.rule);
    }
  });

  it("is never shared and taken whole at once, whichever came first", async () => {
    const r = await room({ shared: true });
    const who = await customer();
    idOf(await book(who, r, 9));
    const klass = { name: "Recovery", room: r.id, startsAt: at(9.5), endsAt: at(10.5) };
    await expect(create(KLASS, klass)).rejects.toMatchObject({
      details: { rule: "room_taken" },
    });
    await create(KLASS, { ...klass, startsAt: at(12), endsAt: at(13) });
    expect(await book(await customer(), r, 12)).toMatchObject(refused("not_free_time"));
    await expect(
      desk({ ...values(r, 12, 60), person: who.personId, owes: true }),
    ).rejects.toMatchObject({ details: { rule: "room_taken" } });
    expect(hoursOf(await free(who, r, 60, [11, 14]))).toEqual([11, 13, 13.5]);
  });

  it("follows the room: fewer places than booked is refused, and so is sharing undone", async () => {
    const r = await room({ shared: true });
    idOf(await book(await customer(), r, 9, 60, { people: 2 }));
    idOf(await book(await customer(), r, 9, 60, { people: 2 }));
    const change = (patch: Record<string, unknown>) =>
      invoke("record.update", { object: ROOM, id: r.id, values: patch }, staff());
    await expect(change({ most: 3 })).rejects.toMatchObject({ details: { rule: "room_full" } });
    await expect(change({ shared: false })).rejects.toMatchObject({
      details: { rule: "room_taken" },
    });
    await change({ most: 5 });
    expect((await free(await customer(), r, 60, [9, 9.1]))[0]?.left).toBe(1);
  });
});

describe("whole", () => {
  it("one booking at a time, with the minutes kept free after it", async () => {
    const r = await room({ gap: 15, step: 15 });
    idOf(await book(await customer(), r, 9));
    const next = await customer();
    // Nothing starts within 15 minutes of it ending, and none ends within 15 of it starting.
    expect(hoursOf(await free(next, r, 30, [8, 11]))).toEqual([8, 8.25, 10.25, 10.5, 10.75]);
    expect(await book(next, r, 10)).toMatchObject(refused("not_free_time"));
    idOf(await book(next, r, 10.25));
    const klass = { name: "Class", room: r.id, startsAt: at(11.25), endsAt: at(12) };
    await expect(create(KLASS, klass)).rejects.toMatchObject({ details: { rule: "room_taken" } });
    await create(KLASS, { ...klass, startsAt: at(11.5) });
  });

  it("says how many it fits, to everyone", async () => {
    const r = await room({ most: 2 });
    const who = await customer();
    expect(await book(who, r, 9, 60, { people: 3 })).toMatchObject({
      error: {
        message: "It fits 2, so nothing was changed.",
        details: { rule: "too_many_people", most: 2 },
      },
    });
    await expect(
      desk({ ...values(r, 9, 60), people: 3, person: who.personId, owes: true }),
    ).rejects.toMatchObject({ details: { rule: "too_many_people", most: 2 } });
  });

  it("two phones booking it at once: one gets it", async () => {
    const r = await room();
    const [a, b] = [await customer(), await customer()];
    const results = await Promise.all([book(a, r, 9), book(b, r, 9.5)]);
    expect(results.filter((x) => x.ok)).toHaveLength(1);
  });

  it("claims a class in a room members book, though the room is not one booking at a time", async () => {
    const r = await room({ open: false });
    const klass = { name: "Class", room: r.id, startsAt: at(9), endsAt: at(10) };
    await create(KLASS, klass);
    const second = await create(KLASS, klass);
    const change = (patch: Record<string, unknown>) =>
      invoke("record.update", { object: ROOM, id: r.id, values: patch }, staff());
    await expect(change({ open: true })).rejects.toMatchObject({ details: { rule: "room_taken" } });
    await invoke("record.update", { object: KLASS, id: second, values: { state: "off" } }, staff());
    await change({ open: true });
    await expect(create(KLASS, klass)).rejects.toMatchObject({ details: { rule: "room_taken" } });
  });
});

describe("what a customer may book", () => {
  it("only an open room, one of its lengths, on its step, and no further ahead", async () => {
    const r = await room({ ahead: 7 });
    const who = await customer();
    const other = await room();
    expect(await book(who, await room({ open: false }), 9)).toMatchObject({
      error: { code: "not_found" },
    });
    expect(
      await outcome(
        "my.create",
        { object: BOOKING, values: { ...values(r, 9, 60), length: other.lengths[60], owes: true } },
        mine(who),
      ),
    ).toMatchObject(refused("not_free_time"));
    expect(
      await outcome(
        "my.create",
        { object: BOOKING, values: { ...values(r, 9, 60), endsAt: at(12), owes: true } },
        mine(who),
      ),
    ).toMatchObject(refused("not_free_time"));
    expect(await book(who, r, 9.25)).toMatchObject(refused("not_free_time"));
    // Sunday today, so the Sunday after is the last day and the Monday is not.
    expect(await book(who, r, 7 * 24 + 9)).toMatchObject({
      error: { details: { rule: "too_far_ahead", ahead: 7 } },
    });
    expect(hoursOf(await free(who, r, 60, [6 * 24 + 22, 7 * 24 + 2]))).toEqual([
      166, 166.5, 167, 167.5,
    ]);
    idOf(await book(who, r, 6 * 24 + 9));
    // Staff book it later than that, and are told.
    const passes = await outcome(
      "rooms.passes",
      { object: BOOKING, roomId: r.id, startsAt: at(177), endsAt: at(178), client: who.personId },
      tool(),
    );
    expect(passes.value).toEqual({ hours: false, far: true, limit: null });
    await desk({ ...values(r, 177, 60), person: who.personId, owes: true });
  });

  it("its own hours, a closed day, and past midnight", async () => {
    const r = await room({ hours: "own" });
    const who = await customer();
    await invoke(
      "openingHours.set",
      {
        things: [
          {
            object: ROOM,
            id: r.id,
            as: "own",
            own: [{ days: ["mon"], from: "22:00", to: "01:00" }],
          },
        ],
      } as never,
      staff(),
    );
    expect(hoursOf(await free(who, r, 60, [0, 48]))).toEqual([22, 22.5, 23, 23.5, 24]);
    expect(await book(who, r, 24.5)).toMatchObject(refused("not_free_time"));
  });

  it("the most a day and a week, and two in a row, each told apart", async () => {
    const r = await room({ day: 1, week: 2 });
    const who = await customer();
    idOf(await book(who, r, 9));
    expect((await free(who, r, 60, [14, 14.1]))[0]?.passes).toBe("in_day");
    expect(await book(who, r, 14)).toMatchObject(refused("limit_in_day"));
    idOf(await book(who, r, 24 + 9));
    expect(await book(who, r, 48 + 9)).toMatchObject(refused("limit_in_week"));
    // Another room the same day is theirs to book, but not at the same time.
    const red = await room();
    expect(await book(who, red, 9.5)).toMatchObject({
      error: { details: { rule: "limit_overlap", other: { startsAt: at(9) } } },
    });
    idOf(await book(who, red, 10));
    // The next week is free again.
    idOf(await book(who, r, 7 * 24 + 9));

    const strict = await room({ row: false });
    const them = await customer();
    idOf(await book(them, strict, 9, 30));
    expect(await book(them, strict, 9.5, 30)).toMatchObject(refused("limit_in_row"));
    idOf(await book(them, strict, 10, 30));
    const kind = await room({ row: true });
    idOf(await book(them, kind, 14, 30));
    idOf(await book(them, kind, 14.5, 30));
  });

  it("holds a limit against the same person's two phones", async () => {
    const r = await room({ day: 1 });
    const who = await customer();
    const results = await Promise.all([book(who, r, 9), book(who, r, 12), book(who, r, 15)]);
    expect(results.filter((x) => x.ok)).toHaveLength(1);
    for (const x of results.filter((y) => !y.ok)) {
      expect(x.error?.details?.rule).toBe("limit_in_day");
    }
  });

  it("moves theirs over its own time, and never someone else's", async () => {
    const r = await room({ day: 1 });
    const [who, other] = [await customer(), await customer()];
    const first = idOf(await book(who, r, 9));
    expect(hoursOf(await free(who, r, 60, [9, 10], { moving: first, length: undefined }))).toEqual([
      9, 9.5,
    ]);
    const moved = await book(who, r, 9.5, 60, { movedFrom: first, owes: undefined });
    idOf(moved);
    const old = await invoke("record.get", { object: BOOKING, id: first }, staff());
    expect(old.values).toMatchObject({ state: "moved" });
    expect(await book(other, r, 14, 60, { movedFrom: idOf(moved), owes: undefined })).toMatchObject(
      { error: { code: "not_found" } },
    );
  });

  it("says a shared room is fuller, and never whose booking it is (isolation)", async () => {
    const r = await room({ shared: true, most: 4 });
    const [who, other] = [await customer(), await customer()];
    const theirs = idOf(await book(who, r, 9, 60, { people: 3 }));
    const ask = (more: Record<string, unknown>) =>
      outcome(
        "rooms.free",
        { object: BOOKING, roomId: r.id, length: r.lengths[60], from: at(9), to: at(9.1), ...more },
        mine(other),
      );
    const answer = await ask({});
    expect(answer.value).toEqual({
      zone: "Australia/Sydney",
      times: [{ startsAt: at(9), endsAt: at(10), left: 1, passes: null }],
    });
    // Their booking or their id, asked about by someone else, is one that does not exist.
    for (const [mineToTry, made] of [
      [
        { moving: theirs, length: undefined },
        { moving: r.id, length: undefined },
      ],
      [{ client: who.personId }, { client: r.id }],
    ] as const) {
      const [real, none] = [await ask(mineToTry), await ask(made)];
      expect(real).toMatchObject({ ok: false, error: { code: "not_found" } });
      expect(real.error?.details?.rule).toBe(none.error?.details?.rule);
      expect(none.error?.code).toBe("not_found");
    }
  });
});

describe("included in a plan", () => {
  it("counts a room's bookings on their own, against the plan as it is now", async () => {
    const r = await room();
    const other = await room();
    const who = await customer();
    const plan = await create(PLAN, { name: "Unlimited", rooms: [r.id], roomUses: 1 });
    const holder = await create(MEMBERSHIP, {
      name: "Unlimited",
      plan,
      person: who.personId,
      uses: 3,
    });
    const pay = (room: Room, hour: number) =>
      outcome("my.create", { object: BOOKING, values: values(room, hour, 60) }, mine(who));
    const first = idOf(await pay(r, 9));
    const counts = () =>
      rawSql.all<{ period: string; used: number; uses: number }>(
        "SELECT period, used, uses FROM core_allowance_period WHERE record_id = ? ORDER BY period",
        holder,
      );
    expect(await counts()).toEqual([
      expect.objectContaining({ period: `${BOOKING}@week:2031-06-02`, used: 1, uses: 1 }),
    ]);
    // None of the three classes a week is used.
    expect(
      await invoke("allowance.get", { object: MEMBERSHIP, id: holder, at: at(9) }, staff()),
    ).toMatchObject({ period: { used: 0, left: 3 } });
    expect(await pay(other, 12)).toMatchObject({ error: { details: { reason: "not_covered" } } });
    expect(await pay(r, 30)).toMatchObject({ error: { details: { reason: "no_uses_left" } } });
    await invoke("record.update", { object: PLAN, id: plan, values: { roomUses: 2 } }, staff());
    idOf(await pay(r, 30));
    // A change to the holder leaves the rooms' count alone, and a cancel gives one back.
    await invoke("record.update", { object: MEMBERSHIP, id: holder, values: { uses: 5 } }, staff());
    expect((await counts())[0]).toMatchObject({ used: 2, uses: 2 });
    idOf(
      await outcome(
        "my.update",
        { object: BOOKING, id: first, values: { state: "cancelled" } },
        mine(who),
      ),
    );
    expect((await counts())[0]).toMatchObject({ used: 1 });
    await invoke("record.update", { object: PLAN, id: plan, values: { roomUses: null } }, staff());
    idOf(await pay(r, 54));
    idOf(await pay(r, 78));
  });
});
