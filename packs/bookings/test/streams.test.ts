// Streams and the classes in them (stage 102, ADR 1350) against the SDK's test host: the stream a
// class is in is read with the class by staff, members and the public; the set-up view lists
// streams with their classes and weekly times; a class is added in a stream with a weekly class for
// each time, all or none.
import { createTestHost, ExtensionToolError } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import bookings from "../index.ts";
import {
  clockLine,
  daysLine,
  STREAM_COLOURS,
  STREAM_ICONS,
  streamHex,
  streamInk,
} from "../streams.ts";

const STAFF = { kind: "staff", userId: "usr_owner", name: "Owner" } as const;
const PUBLIC = { kind: "public" } as const;
const MEMBER = { kind: "customer", customerId: "cus_1", personId: "per_me" } as const;

const CLASS = {
  id: "cls_1",
  title: "Morning Mobility",
  classType: "ct_hips",
  startsAt: "2026-12-21T22:30:00.000Z",
  endsAt: "2026-12-21T23:30:00.000Z",
  timezone: "Australia/Sydney",
  room: "room_1",
  staffMember: null,
  state: "scheduled",
  places: 14,
  taken: 0,
  held: 0,
  available: 14,
};

const RECORDS = {
  "bookings.class": [CLASS, { ...CLASS, id: "cls_2", title: "Open gym", classType: "ct_open" }],
  "bookings.room": [
    { id: "room_1", name: "The floor" },
    { id: "room_2", name: "Rig end" },
  ],
  "bookings.stream": [
    { id: "str_mob", name: "Mobility", colour: "teal", icon: "flower", order: 1 },
    { id: "str_str", name: "Strength", colour: "purple", icon: "dumbbell", order: 0 },
  ],
  "bookings.classtype": [
    { id: "ct_hips", name: "Morning Mobility", stream: "str_mob" },
    { id: "ct_open", name: "Open gym" },
    // Its stream was deleted: it is on, in no stream.
    { id: "ct_old", name: "Press", stream: "str_gone" },
    { id: "ct_squat", name: "Squat and hinge", stream: "str_str" },
  ],
  "bookings.series": [
    {
      id: "ser_1",
      classType: "ct_hips",
      weekdays: ["wed", "mon"],
      time: "09:30",
      length: 60,
      room: "room_1",
      places: 14,
      state: "active",
      // It ends: a day split off it ends then too.
      lastDate: "2031-12-31",
    },
    {
      id: "ser_2",
      classType: "ct_hips",
      weekdays: ["mon"],
      time: "06:00",
      length: 45,
      places: 12,
      state: "active",
    },
    { id: "ser_3", classType: "ct_hips", weekdays: ["fri"], time: "07:00", state: "ended" },
  ],
};

type Row = Record<string, unknown> & { id: string };

function host(records: Record<string, Row[]> = RECORDS) {
  return createTestHost(bookings, {
    records,
    operations: {
      // The public's read: a class, a class type's name and stream, a stream's name and look.
      "public.list": (input) => {
        const filter = input.filter as { field?: string; value?: unknown } | undefined;
        const ids = filter?.field === "id" && Array.isArray(filter.value) ? filter.value : null;
        const items = (records[String(input.object)] ?? [])
          .filter((row) => !ids || ids.includes(row.id))
          .map(({ id, ...values }) => ({ id, values }));
        return { items, nextCursor: null };
      },
      "capacity.get": () => ({ status: "available", available: 14, places: 14 }),
      "capacity.entry": () => ({ entries: [] }),
      "ages.adults": () => ({ items: [], adults: [] }),
      "openingHours.day.get": hoursOf,
      "capacity.kept": () => ({ items: [] }),
      "state.ahead": () => ({ items: [] }),
      // The one place there is, open.
      "location.list": () => ({ items: [{ id: "loc_main", name: "Main", state: "open" }] }),
    },
  });
}

/** The host's special days (stage 145): one with nobody on, one with nothing changed. */
function hoursOf(input: Record<string, unknown>) {
  const usual = { as: "usual", hours: [] };
  const days: Record<string, unknown> = {
    "2030-05-03": {
      name: "Coach training",
      usual: false,
      open: usual,
      staffed: { as: "closed", hours: [] },
    },
    "2030-05-06": { name: "Labour Day", usual: true, open: usual, staffed: usual },
  };
  return { day: days[String(input.date)] ?? null };
}

describe("streams (test host)", () => {
  it("declares a stream with its name, colour and icon, read by anyone, and a class type's stream", () => {
    const h = host();
    expect(h.issues).toEqual([]);
    const stream = h.manifest.objects.stream;
    expect(stream?.byHand).toEqual({ label: "New stream", fields: ["name", "colour", "icon"] });
    expect(stream?.public).toEqual({ read: ["name", "colour", "icon"] });
    expect(stream?.unique).toEqual([{ fields: ["name"] }]);
    expect(stream?.fields.colour).toMatchObject({ type: "select" });
    expect(h.manifest.objects.classtype?.fields.stream).toMatchObject({
      type: "relation",
      to: "bookings.stream",
    });
    // Members and the public read the name, stream and ages of a class type they can book, and nothing
    // of its rules; one booked by staff only is read by the member booked into it.
    expect(h.manifest.objects.classtype?.signedIn).toBeUndefined();
    expect(h.manifest.objects.classtype?.public).toEqual({
      read: [
        "name",
        "order",
        "stream",
        "labels",
        "online",
        "agesFrom",
        "agesTo",
        "agesIn",
        "adultUnder",
        "adultMost",
        "adultPlace",
        "bookingTick",
        "needs",
        "askFirst",
        "turnUp",
        "watchers",
        "watchersNote",
      ],
      when: [
        { field: "staffOnly", is: false },
        { field: "offWebsite", is: false, visitorsOnly: true },
      ],
    });
    expect(h.manifest.objects.classtype?.customerVia).toEqual({
      from: "bookings.booking",
      field: "classType",
      read: [
        "name",
        "order",
        "stream",
        "labels",
        "online",
        "agesFrom",
        "agesTo",
        "agesIn",
        "adultUnder",
        "adultMost",
        "adultPlace",
        "bookingTick",
        "needs",
        "askFirst",
        "turnUp",
        "watchers",
        "watchersNote",
      ],
    });
  });

  it("offers colours with no red, and names days and times as a person reads them", () => {
    expect(STREAM_COLOURS.map((c) => c.value)).not.toContain("red");
    // An icon or a tick on a light colour is near black, on the rest white.
    expect(streamInk("yellow")).toBe("#18181b");
    expect(streamInk("teal")).toBe("#ffffff");
    expect(new Set(STREAM_ICONS.map((i) => i.value)).size).toBe(STREAM_ICONS.length);
    expect(streamHex("teal")).toBe("#0f766e");
    expect(streamHex(null)).toBe(streamHex("grey"));
    expect(daysLine(["wed", "mon"])).toBe("Mon and Wed");
    expect(daysLine(["mon", "wed", "fri"])).toBe("Mon, Wed and Fri");
    expect(daysLine(["sat"])).toBe("Sat");
    expect(clockLine("06:00")).toBe("6:00 am");
    expect(clockLine("18:05")).toBe("6:05 pm");
    expect(clockLine(null)).toBe("");
  });

  it("day gives staff each class's stream, and none for a class in no stream", async () => {
    const out = await host().runTool<{ classes: { id: string; stream: unknown }[] }>(
      "day",
      { date: "2026-12-22", timeZone: "Australia/Sydney" },
      { caller: STAFF },
    );
    expect(out.classes.map((c) => [c.id, c.stream])).toEqual([
      ["cls_1", { id: "str_mob", name: "Mobility", colour: "teal", icon: "flower" }],
      ["cls_2", null],
    ]);
  });

  it("timetable gives the public a class's stream through the public's own reads", async () => {
    const h = host();
    const out = await h.runTool<{ classes: { id: string; stream: unknown }[] }>(
      "timetable",
      { from: "2026-12-21T00:00:00.000Z" },
      { caller: PUBLIC },
    );
    expect(out.classes.map((c) => [c.id, c.stream])).toEqual([
      ["cls_1", { id: "str_mob", name: "Mobility", colour: "teal", icon: "flower" }],
      ["cls_2", null],
    ]);
    expect(h.calls.some((c) => c.operation.startsWith("record."))).toBe(false);
  });

  it("mine gives a member each booking's stream through their own reads", async () => {
    const h = createTestHost(bookings, {
      records: RECORDS,
      operations: {
        "public.list": (input) => {
          const filter = input.filter as { field?: string; value?: unknown } | undefined;
          const ids = filter?.field === "id" && Array.isArray(filter.value) ? filter.value : null;
          const items = ((RECORDS as Record<string, Row[]>)[String(input.object)] ?? [])
            .filter((row) => !ids || ids.includes(row.id))
            .map(({ id, ...values }) => ({ id, values }));
          return { items, nextCursor: null };
        },
        "ages.adults": () => ({ items: [], adults: [] }),
        "me.family": () => ({
          self: { personId: "per_me", name: "Me" },
          dependants: [],
          guardians: [],
        }),
        "my.list": (input) =>
          input.object === "bookings.booking"
            ? {
                items: [
                  { id: "bkg_1", values: { class: "cls_1", state: "waiting", person: "per_me" } },
                  { id: "bkg_2", values: { class: "cls_2", state: "waiting", person: "per_me" } },
                ],
              }
            : input.object === "bookings.classtype"
              ? {
                  items: (RECORDS["bookings.classtype"] ?? []).map(({ id, ...values }) => ({
                    id,
                    values,
                  })),
                }
              : {
                  items: [
                    { id: "cls_1", values: { ...CLASS, startsAt: "2099-01-01T00:00:00.000Z" } },
                    {
                      id: "cls_2",
                      values: {
                        ...CLASS,
                        classType: "ct_open",
                        startsAt: "2099-01-02T00:00:00.000Z",
                      },
                    },
                  ],
                },
        "waitlist.position": () => ({ position: 1, waiting: 2 }),
      },
    });
    const out = await h.runTool<{ bookings: { id: string; stream: unknown }[] }>(
      "mine",
      {},
      { caller: MEMBER },
    );
    expect(out.bookings.map((b) => [b.id, b.stream])).toEqual([
      ["bkg_1", { id: "str_mob", name: "Mobility", colour: "teal", icon: "flower" }],
      ["bkg_2", null],
    ]);
    expect(h.calls.some((c) => c.operation === "record.list")).toBe(false);
  });

  it("streams lists each stream in its order with its classes and their times, then the rest", async () => {
    const out = await host().runTool<{
      streams: { name: string; classes: { name: string; times: unknown[] }[] }[];
      unstreamed: { name: string }[];
      rooms: unknown[];
    }>("streams", {}, { caller: STAFF });
    expect(out.streams.map((s) => s.name)).toEqual(["Strength", "Mobility"]);
    expect(out.streams[0]?.classes.map((c) => c.name)).toEqual(["Squat and hinge"]);
    expect(out.streams[1]?.classes).toEqual([
      {
        id: "ct_hips",
        name: "Morning Mobility",
        labels: [],
        online: "in_person",
        onlineLink: null,
        offWebsite: false,
        ages: null,
        adultUnder: null,
        // Earliest first, the days in the week's order; an ended weekly class is not listed.
        times: [
          {
            id: "ser_2",
            weekdays: ["mon"],
            time: "06:00",
            length: 45,
            room: null,
            roomId: null,
            places: 12,
            until: null,
          },
          {
            id: "ser_1",
            weekdays: ["mon", "wed"],
            time: "09:30",
            length: 60,
            room: "The floor",
            roomId: "room_1",
            places: 14,
            until: "2031-12-31",
          },
        ],
      },
    ]);
    expect(out.unstreamed.map((c) => c.name)).toEqual(["Open gym", "Press"]);
    expect(out.rooms).toEqual([
      { id: "room_2", name: "Rig end" },
      { id: "room_1", name: "The floor" },
    ]);
  });

  it("classAdd makes the class in its stream and a weekly class for each time", async () => {
    const h = host();
    const out = await h.runTool<{ result: string; classTypeId: string; seriesIds: string[] }>(
      "classAdd",
      {
        name: "Ring skills",
        streamId: "str_mob",
        times: [
          { weekdays: ["wed", "mon"], time: "06:00", length: 60 },
          { weekdays: ["mon"], time: "18:00", length: 45 },
        ],
        roomId: "room_2",
        places: 14,
        firstDate: "2026-12-21",
      },
      { caller: STAFF },
    );
    expect(out.result).toBe("added");
    expect(out.seriesIds).toHaveLength(2);
    expect(h.calls.find((c) => c.operation === "record.create")?.input).toEqual({
      object: "bookings.classtype",
      values: { name: "Ring skills", stream: "str_mob" },
    });
    expect(h.calls.find((c) => c.operation === "record.createMany")?.input).toEqual({
      object: "bookings.series",
      records: [
        {
          title: "Ring skills",
          classType: out.classTypeId,
          weekdays: ["mon", "wed"],
          time: "06:00",
          length: 60,
          places: 14,
          firstDate: "2026-12-21",
          room: "room_2",
        },
        {
          title: "Ring skills",
          classType: out.classTypeId,
          weekdays: ["mon"],
          time: "18:00",
          length: 45,
          places: 14,
          firstDate: "2026-12-21",
          room: "room_2",
        },
      ],
    });
  });

  const add = (h: ReturnType<typeof host>, input: Record<string, unknown>) =>
    h.runTool(
      "classAdd",
      {
        times: [{ weekdays: ["mon"], time: "06:00", length: 60 }],
        places: 14,
        firstDate: "2026-12-21",
        ...input,
      },
      { caller: STAFF },
    );

  it("classAdd refuses a name a class that is on has, whatever its letters' case, and makes nothing", async () => {
    const h = host();
    await expect(add(h, { name: "morning mobility" })).rejects.toMatchObject({
      details: { reason: "name_taken" },
    });
    expect(h.calls.some((c) => c.operation === "record.create")).toBe(false);
    expect(h.calls.some((c) => c.operation === "record.createMany")).toBe(false);
  });

  it("classAdd takes up a class of that name with nothing on, and puts it in the stream", async () => {
    const h = host();
    const out = await add(h, { name: "Press", streamId: "str_str" });
    expect(out).toMatchObject({ result: "added", classTypeId: "ct_old" });
    expect(h.calls.some((c) => c.operation === "record.create")).toBe(false);
    expect(h.calls.find((c) => c.operation === "record.update")?.input).toEqual({
      object: "bookings.classtype",
      id: "ct_old",
      values: { stream: "str_str" },
    });
  });

  it("classAdd refuses the same day and start twice, and a call with no time, before any write", async () => {
    const h = host();
    await expect(
      add(h, {
        name: "Ring skills",
        times: [
          { weekdays: ["mon", "wed"], time: "06:00", length: 60 },
          { weekdays: ["wed"], time: "06:00", length: 45 },
        ],
      }),
    ).rejects.toMatchObject({ details: { reason: "same_time" } });
    await expect(add(h, { name: "Ring skills", times: [] })).rejects.toBeInstanceOf(
      ExtensionToolError,
    );
    await expect(
      add(h, { name: "Ring skills", times: [{ weekdays: [], time: "06:00", length: 60 }] }),
    ).rejects.toBeInstanceOf(ExtensionToolError);
    expect(h.calls.some((c) => c.operation.startsWith("record.create"))).toBe(false);
  });

  describe("classTimes: a class's times changed from a date", () => {
    /** The host's recurring.change: a preview refusal per series, then the change. */
    function changing(
      booked: Record<string, { action: string; followers: number }[]>,
      records: Record<string, Row[]> = RECORDS,
    ) {
      return createTestHost(bookings, {
        records,
        operations: {
          "recurring.change": (input) => {
            const records = booked[String(input.id)] ?? [];
            if (input.preview) {
              throw new ExtensionToolError("conflict", "A preview: nothing was changed.", {
                rule: "recurring_preview",
                count: records.length,
                records,
              });
            }
            if (records.length && input.confirm !== records.length) {
              throw new ExtensionToolError("conflict", "Confirm", {
                rule: "recurring_confirm",
                count: records.length,
              });
            }
            return { id: input.id, values: {} };
          },
          // Days split off: asked as a change is, and the weekly class made is named.
          "recurring.split": (input) => {
            const records = booked[String(input.id)] ?? [];
            if (input.preview) {
              throw new ExtensionToolError("conflict", "A preview: nothing was changed.", {
                rule: "recurring_preview",
                count: records.length,
                records,
              });
            }
            return { id: input.id, made: "ser_split" };
          },
        },
      });
    }
    const changes = (h: ReturnType<typeof changing>) =>
      h.calls
        .map((c) => ({ operation: c.operation, input: c.input as Record<string, unknown> }))
        .filter((c) => c.operation === "recurring.change" && !c.input.preview)
        .map((c) => c.input);

    it("with nobody booked: changes the time that differs, ends the one left out, adds the new one", async () => {
      const h = changing({});
      const out = await h.runTool<Record<string, unknown>>(
        "classTimes",
        {
          classTypeId: "ct_hips",
          from: "2027-01-04",
          times: [
            // ser_1 as it is but on Friday, not Wednesday; ser_2 left out; a new evening time.
            { id: "ser_1", weekdays: ["fri", "mon"], time: "09:30", length: 60 },
            { weekdays: ["tue"], time: "18:00", length: 45 },
          ],
        },
        { caller: STAFF },
      );
      expect(out).toMatchObject({ result: "changed", changed: 1, ended: 1 });
      expect((out.added as string[]).length).toBe(1);
      expect(changes(h)).toEqual([
        {
          object: "bookings.series",
          id: "ser_2",
          values: { lastDate: "2027-01-03" },
          from: "2027-01-04",
        },
        {
          object: "bookings.series",
          id: "ser_1",
          values: { weekdays: ["mon", "fri"] },
          from: "2027-01-04",
        },
      ]);
      // The new time takes the class's room and capacity, and starts on the date.
      expect(h.calls.find((c) => c.operation === "record.createMany")?.input).toEqual({
        object: "bookings.series",
        records: [
          {
            title: "Morning Mobility",
            classType: "ct_hips",
            weekdays: ["tue"],
            time: "18:00",
            length: 45,
            places: 14,
            firstDate: "2027-01-04",
            room: "room_1",
          },
        ],
      });
    });

    it("a day taken off a time and given a time of its own goes there with its bookings", async () => {
      const h = changing({ ser_1: [{ action: "update", followers: 3 }] });
      const input = {
        classTypeId: "ct_hips",
        from: "2027-01-04",
        times: [
          { id: "ser_1", weekdays: ["mon"], time: "09:30", length: 60 },
          { id: "ser_2", weekdays: ["mon"], time: "06:00", length: 45 },
          { weekdays: ["wed"], time: "18:00", length: 45 },
        ],
      };
      expect(await h.runTool("classTimes", input, { caller: STAFF })).toEqual({
        result: "confirm",
        classes: 1,
        moved: { classes: 1, bookings: 3 },
        cancelled: { classes: 0, bookings: 0 },
      });
      const out = await h.runTool("classTimes", { ...input, confirm: 1 }, { caller: STAFF });
      expect(out).toMatchObject({ result: "changed", added: ["ser_split"] });
      expect(
        h.calls
          .filter((c) => c.operation === "recurring.split" && !(c.input as Row).preview)
          .map((c) => c.input),
      ).toEqual([
        {
          object: "bookings.series",
          id: "ser_1",
          weekdays: ["wed"],
          values: {
            title: "Morning Mobility",
            classType: "ct_hips",
            weekdays: ["wed"],
            time: "18:00",
            length: 45,
            places: 14,
            firstDate: "2027-01-04",
            room: "room_1",
            lastDate: "2031-12-31",
          },
          from: "2027-01-04",
          confirm: 1,
        },
      ]);
      expect(changes(h)).toEqual([]);
      expect(h.calls.some((c) => c.operation === "record.createMany")).toBe(false);
    });

    it("a day split off keeps the location, capacity and last date of the time it leaves", async () => {
      // The class's first time is small and in another room: the day leaves the second.
      const h = changing(
        {},
        {
          ...RECORDS,
          "bookings.series": [
            {
              id: "ser_a",
              classType: "ct_hips",
              weekdays: ["tue"],
              time: "06:00",
              length: 60,
              room: "room_1",
              places: 10,
              state: "active",
            },
            {
              id: "ser_b",
              classType: "ct_hips",
              weekdays: ["mon", "wed"],
              time: "18:00",
              length: 60,
              room: "room_2",
              places: 30,
              state: "active",
              lastDate: "2027-06-30",
            },
          ],
        },
      );
      await h.runTool(
        "classTimes",
        {
          classTypeId: "ct_hips",
          from: "2027-01-04",
          times: [
            { id: "ser_a", weekdays: ["tue"], time: "06:00", length: 60 },
            { id: "ser_b", weekdays: ["wed"], time: "18:00", length: 60 },
            { weekdays: ["mon"], time: "19:00", length: 60 },
          ],
        },
        { caller: STAFF },
      );
      const split = h.calls.find(
        (c) => c.operation === "recurring.split" && !(c.input as Row).preview,
      )?.input as { id: string; values: Row };
      expect(split.id).toBe("ser_b");
      expect(split.values).toMatchObject({
        weekdays: ["mon"],
        time: "19:00",
        room: "room_2",
        places: 30,
        lastDate: "2027-06-30",
      });
    });

    it("with people booked: changes nothing and says how many move and are cancelled, then does it once confirmed", async () => {
      const booked = {
        ser_1: [
          { action: "update", followers: 4 },
          { action: "update", followers: 5 },
        ],
        ser_2: [{ action: "cancel", followers: 2 }],
      };
      const input = {
        classTypeId: "ct_hips",
        from: "2027-01-04",
        times: [{ id: "ser_1", weekdays: ["mon", "wed"], time: "10:00", length: 60 }],
      };
      const h = changing(booked);
      const asked = await h.runTool("classTimes", input, { caller: STAFF });
      expect(asked).toEqual({
        result: "confirm",
        classes: 3,
        moved: { classes: 2, bookings: 9 },
        cancelled: { classes: 1, bookings: 2 },
      });
      expect(changes(h)).toEqual([]);
      // The wrong number asks again.
      expect(
        await h.runTool("classTimes", { ...input, confirm: 2 }, { caller: STAFF }),
      ).toMatchObject({ result: "confirm", classes: 3 });
      const done = await h.runTool("classTimes", { ...input, confirm: 3 }, { caller: STAFF });
      expect(done).toMatchObject({
        result: "changed",
        changed: 1,
        ended: 1,
        moved: { classes: 2, bookings: 9 },
        cancelled: { classes: 1, bookings: 2 },
      });
      expect(changes(h).map((c) => [c.id, c.confirm])).toEqual([
        ["ser_2", 1],
        ["ser_1", 2],
      ]);
    });

    it("sets the room and capacity on every time, and changes nothing that is the same", async () => {
      const h = changing({});
      const same = {
        classTypeId: "ct_hips",
        from: "2027-01-04",
        times: [
          { id: "ser_1", weekdays: ["mon", "wed"], time: "09:30", length: 60 },
          { id: "ser_2", weekdays: ["mon"], time: "06:00", length: 45 },
        ],
      };
      expect(await h.runTool("classTimes", same, { caller: STAFF })).toMatchObject({
        result: "changed",
        changed: 0,
        ended: 0,
        added: [],
      });
      expect(changes(h)).toEqual([]);
      await h.runTool("classTimes", { ...same, roomId: "room_2", places: 14 }, { caller: STAFF });
      expect(changes(h).map((c) => [c.id, c.values])).toEqual([
        ["ser_1", { room: "room_2" }],
        ["ser_2", { room: "room_2", places: 14 }],
      ]);
    });

    it("refuses two times on the same day and start, and a time that is not the class's", async () => {
      const h = changing({});
      await expect(
        h.runTool(
          "classTimes",
          {
            classTypeId: "ct_hips",
            from: "2027-01-04",
            times: [
              { id: "ser_1", weekdays: ["mon"], time: "06:00", length: 60 },
              { id: "ser_2", weekdays: ["mon"], time: "06:00", length: 45 },
            ],
          },
          { caller: STAFF },
        ),
      ).rejects.toMatchObject({ details: { reason: "same_time" } });
      await expect(
        h.runTool(
          "classTimes",
          {
            classTypeId: "ct_squat",
            from: "2027-01-04",
            times: [{ id: "ser_1", weekdays: ["mon"], time: "06:00", length: 60 }],
          },
          { caller: STAFF },
        ),
      ).rejects.toMatchObject({ details: { reason: "not_found" } });
      expect(changes(h)).toEqual([]);
    });
  });

  describe("classMove: a class moved or stretched, alone or every week", () => {
    // Wednesday 9 January 2030, 9:30 am in Sydney, of the weekly class on Mondays and Wednesdays.
    const WEEKLY = {
      ...CLASS,
      id: "cls_w",
      series: "ser_1",
      startsAt: "2030-01-08T22:30:00.000Z",
      endsAt: "2030-01-08T23:30:00.000Z",
    };
    const ONCE = { ...WEEKLY, id: "cls_o", series: null };
    /** Priya is in Spin when the class is on at its new time. */
    const PRIYA = {
      on: "cls_o",
      person: { id: "per_priya", name: "Priya Nair" },
      other: { id: "bk_9", title: "Spin", startsAt: "2030-01-08T23:00:00.000Z", endsAt: null },
    };
    const TWICE = {
      personId: "per_priya",
      name: "Priya Nair",
      className: "Spin",
      startsAt: "2030-01-08T23:00:00.000Z",
    };
    function moving(bookings: Row[] = []) {
      return createTestHost(bookings_, {
        records: {
          ...RECORDS,
          "bookings.class": [WEEKLY, ONCE],
          "bookings.booking": bookings,
        },
        operations: {
          "capacity.clashes": () => ({ clashes: [PRIYA] }),
          "recurring.change": (input) => {
            if (input.preview) {
              throw new ExtensionToolError("conflict", "A preview: nothing was changed.", {
                rule: "recurring_preview",
                count: 0,
                records: [],
              });
            }
            return { id: input.id, values: {} };
          },
          "recurring.split": (input) => {
            if (input.preview) {
              throw new ExtensionToolError("conflict", "A preview: nothing was changed.", {
                rule: "recurring_preview",
                count: 0,
                records: [],
              });
            }
            return { id: input.id, made: "ser_split" };
          },
        },
      });
    }
    const bookings_ = bookings;
    const called = (h: ReturnType<typeof moving>, operation: string) =>
      h.calls
        .map((c) => ({ operation: c.operation, input: c.input as Record<string, unknown> }))
        .filter((c) => c.operation === operation && !c.input.preview)
        .map((c) => c.input);

    it("moves one class to another day and time, and stretches it", async () => {
      const h = moving();
      const out = await h.runTool(
        "classMove",
        { classId: "cls_o", date: "2030-01-10", time: "17:00", length: 90, every: false },
        { caller: STAFF },
      );
      expect(out).toMatchObject({ result: "changed", added: [] });
      expect(called(h, "record.update")).toEqual([
        {
          object: "bookings.class",
          id: "cls_o",
          // 5 pm on Thursday 10 January in Sydney, for an hour and a half.
          values: { startsAt: "2030-01-10T06:00:00.000Z", endsAt: "2030-01-10T07:30:00.000Z" },
        },
      ]);
    });

    it("asks first when people are booked or waiting on the one class", async () => {
      const h = moving([
        { id: "bk_1", class: "cls_o", state: "booked" },
        { id: "bk_2", class: "cls_o", state: "waiting" },
        { id: "bk_3", class: "cls_o", state: "cancelled" },
      ]);
      const input = {
        classId: "cls_o",
        date: "2030-01-09",
        time: "10:00",
        length: 60,
        every: false,
      };
      expect(await h.runTool("classMove", input, { caller: STAFF })).toEqual({
        result: "confirm",
        classes: 1,
        moved: { classes: 1, bookings: 2 },
        cancelled: { classes: 0, bookings: 0 },
        // Who it puts in two classes at once, before it is moved and after: both stay booked.
        clashes: [TWICE],
      });
      expect(called(h, "record.update")).toEqual([]);
      expect(await h.runTool("classMove", { ...input, confirm: 1 }, { caller: STAFF })).toEqual(
        expect.objectContaining({ result: "changed", clashes: [TWICE] }),
      );
      expect(h.calls.filter((c) => c.operation === "capacity.clashes")[0]?.input).toEqual({
        object: "bookings.class",
        ids: ["cls_o"],
        startsAt: "2030-01-08T23:00:00.000Z",
        endsAt: "2030-01-09T00:00:00.000Z",
      });
      expect(called(h, "record.update")).toHaveLength(1);
    });

    it("every week, a day alone: the weekly class swaps that weekday, from the earlier date", async () => {
      const h = moving();
      await h.runTool(
        "classMove",
        { classId: "cls_w", date: "2030-01-10", time: "09:30", length: 60, every: true },
        { caller: STAFF },
      );
      expect(called(h, "recurring.change")).toEqual([
        {
          object: "bookings.series",
          id: "ser_1",
          values: { weekdays: ["mon", "thu"] },
          from: "2030-01-09",
        },
      ]);
      expect(called(h, "record.createMany")).toEqual([]);
    });

    it("every week, a new time while the weekly class is on other days: this weekday becomes its own weekly class", async () => {
      const h = moving();
      const out = await h.runTool<{ added: string[] }>(
        "classMove",
        { classId: "cls_w", date: "2030-01-09", time: "10:00", length: 60, every: true },
        { caller: STAFF },
      );
      expect(called(h, "recurring.change")).toEqual([]);
      expect(out.added).toEqual(["ser_split"]);
      // The weekday leaves with its classes and their bookings, for a weekly class of its own.
      expect(called(h, "recurring.split")).toEqual([
        {
          object: "bookings.series",
          id: "ser_1",
          weekdays: ["wed"],
          values: {
            title: null,
            classType: "ct_hips",
            weekdays: ["wed"],
            time: "10:00",
            length: 60,
            places: 14,
            firstDate: "2030-01-09",
            room: "room_1",
            lastDate: "2031-12-31",
          },
          from: "2030-01-09",
        },
      ]);
      expect(called(h, "record.createMany")).toEqual([]);
    });

    it("refuses every week for a class that is not weekly, and a class that is not scheduled", async () => {
      const h = moving();
      await expect(
        h.runTool(
          "classMove",
          { classId: "cls_o", date: "2030-01-10", time: "09:30", length: 60, every: true },
          { caller: STAFF },
        ),
      ).rejects.toMatchObject({ details: { reason: "not_weekly" } });
      await expect(
        h.runTool(
          "classMove",
          { classId: "cls_none", date: "2030-01-10", time: "09:30", length: 60, every: false },
          { caller: STAFF },
        ),
      ).rejects.toMatchObject({ details: { reason: "not_found" } });
    });
  });

  describe("the gym closed for a day or more, and opened again", () => {
    const CLOSED = { id: "clo_1", name: "Easter", fromDate: "2030-04-19", untilDate: "2030-04-22" };
    /** One location's closure, of several. */
    const MILL_CLOSED = {
      id: "clo_mill",
      name: "Painting",
      fromDate: "2030-05-14",
      untilDate: "2030-05-14",
      locations: ["loc_mill"],
    };
    function closing(booked: number) {
      return createTestHost(bookings, {
        records: { ...RECORDS, "bookings.closure": [CLOSED, MILL_CLOSED] },
        operations: {
          "record.create": (input) => {
            if (booked > 0) {
              throw new ExtensionToolError("conflict", "Records with places taken.", {
                rule: "recurring_confirm",
                count: booked,
                records: Array.from({ length: booked }, (_, i) => ({ id: `c${i}`, followers: 3 })),
              });
            }
            return { id: "clo_new", values: input.values };
          },
          "recurring.close": (input) => ({ id: "clo_new", values: input.values }),
          "record.delete": () => ({ deleted: true }),
          "openingHours.day.get": hoursOf,
        },
      });
    }
    const input = { from: "2030-01-26", until: "2030-01-28", today: "2030-01-02" };

    it("closes days nobody is booked on at once, named Closed when no reason is given", async () => {
      const h = closing(0);
      expect(await h.runTool("closeGym", input, { caller: STAFF })).toEqual({
        result: "closed",
        id: "clo_new",
        cancelled: { classes: 0, bookings: 0 },
      });
      expect(h.calls.find((c) => c.operation === "record.create")?.input).toEqual({
        object: "bookings.closure",
        values: { name: "Closed", fromDate: "2030-01-26", untilDate: "2030-01-28" },
      });
    });

    it("asks first with the booked classes and their bookings, then closes with the count", async () => {
      const h = closing(2);
      expect(
        await h.runTool("closeGym", { ...input, reason: "Australia Day" }, { caller: STAFF }),
      ).toEqual({ result: "confirm", classes: 2, cancelled: { classes: 2, bookings: 6 } });
      expect(h.calls.some((c) => c.operation === "recurring.close")).toBe(false);
      expect(
        await h.runTool(
          "closeGym",
          { ...input, reason: "Australia Day", confirm: 2 },
          { caller: STAFF },
        ),
      ).toEqual({ result: "closed", id: "clo_new", cancelled: { classes: 2, bookings: 6 } });
      expect(h.calls.find((c) => c.operation === "recurring.close")?.input).toEqual({
        object: "bookings.closure",
        values: { name: "Australia Day", fromDate: "2030-01-26", untilDate: "2030-01-28" },
        confirm: 2,
      });
    });

    it("refuses days the wrong way round, and days that have passed", async () => {
      const h = closing(0);
      expect(
        await h.runTool("closeGym", { ...input, until: "2030-01-25" }, { caller: STAFF }),
      ).toEqual({ result: "refused", reason: "dates" });
      expect(
        await h.runTool("closeGym", { ...input, today: "2030-02-01" }, { caller: STAFF }),
      ).toEqual({ result: "refused", reason: "past" });
      expect(h.calls.some((c) => c.operation === "record.create")).toBe(false);
    });

    it("says a day is closed with its class list, and opens the gym again", async () => {
      const h = closing(0);
      const closed = await h.runTool(
        "day",
        { date: "2030-04-20", timeZone: "Australia/Sydney" },
        { caller: STAFF },
      );
      expect(closed).toMatchObject({
        closed: { id: "clo_1", reason: "Easter", from: "2030-04-19", until: "2030-04-22" },
      });
      const open = await h.runTool(
        "day",
        { date: "2030-04-23", timeZone: "Australia/Sydney" },
        { caller: STAFF },
      );
      expect(open).toMatchObject({ closed: null });
      expect(open).toMatchObject({ special: null });
      // A day with nobody on whose classes still run is said; a holiday on its usual hours is not.
      const read = (date: string) =>
        h.runTool("day", { date, timeZone: "Australia/Sydney" }, { caller: STAFF });
      expect(await read("2030-05-03")).toMatchObject({
        closed: null,
        special: { name: "Coach training", shut: false, staffed: false },
      });
      expect(await read("2030-05-06")).toMatchObject({ special: null, partly: [] });
      // One location of several: open on everyone's calendar, which names the one that is not.
      expect(await read("2030-05-14")).toMatchObject({
        closed: null,
        special: null,
        partly: ["loc_mill"],
      });
      expect(await h.runTool("openGym", { closureId: "clo_1" }, { caller: STAFF })).toEqual({
        result: "opened",
      });
      expect(h.calls.find((c) => c.operation === "record.delete")?.input).toEqual({
        object: "bookings.closure",
        id: "clo_1",
      });
    });
  });
});
