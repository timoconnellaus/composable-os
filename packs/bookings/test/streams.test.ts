// Streams and the classes in them (stage 102, ADR 1350) against the SDK's test host: the stream a
// class is in is read with the class by staff, members and the public; the set-up view lists
// streams with their classes and weekly times; a class is added in a stream with a weekly class for
// each time, all or none.
import { createTestHost, ExtensionToolError } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import bookings from "../index.ts";
import { clockLine, daysLine, STREAM_COLOURS, STREAM_ICONS, streamHex } from "../streams.ts";

const STAFF = { kind: "staff", userId: "usr_owner", name: "Owner" } as const;
const PUBLIC = { kind: "public" } as const;

const CLASS = {
  id: "cls_1",
  title: "Hips and Hammies",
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
    { id: "ct_hips", name: "Hips and Hammies", stream: "str_mob" },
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
    },
  });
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
    // Members and the public read a class type's stream with its name, and nothing of its rules.
    expect(h.manifest.objects.classtype?.signedIn).toBeUndefined();
    expect(h.manifest.objects.classtype?.public).toEqual({ read: ["name", "order", "stream"] });
  });

  it("offers colours with no red, and names days and times as a person reads them", () => {
    expect(STREAM_COLOURS.map((c) => c.value)).not.toContain("red");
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
        name: "Hips and Hammies",
        // Earliest first, the days in the week's order; an ended weekly class is not listed.
        times: [
          { id: "ser_2", weekdays: ["mon"], time: "06:00", length: 45, room: null, places: 12 },
          {
            id: "ser_1",
            weekdays: ["mon", "wed"],
            time: "09:30",
            length: 60,
            room: "The floor",
            places: 14,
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
    await expect(add(h, { name: "hips and hammies" })).rejects.toMatchObject({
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
});
