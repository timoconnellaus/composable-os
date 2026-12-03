// The scheduled archetype (stage 89 step 4, ADR 1140): a booked time staff work. With one person
// on the record it gives the start, end, zone, kind and staff, `staffed` and, with a room,
// `occupies`; with a crew, the crew place alongside, a shift whose times follow the record and
// which is cancelled with it. A field map keeps an existing object's names everywhere; an object
// gives the unlabelled kind and staff their words, adds its states and the guards the archetype
// left out, and anything the archetype set is refused by name, saying which property.
import { describe, expect, it } from "vitest";
import {
  ArchetypeAdoptError,
  adopt,
  adoptAlongside,
  archetypes,
  defineExtension,
  toManifest,
  validateManifest,
} from "../src/index.ts";

const kinds = {
  ctype: {
    label: "Class type",
    plural: "Class types",
    titleField: "name",
    fields: { name: { type: "text" as const, label: "Name", required: true } },
  },
  coach: {
    label: "Coach",
    plural: "Coaches",
    titleField: "name",
    fields: {
      name: { type: "text" as const, label: "Name", required: true },
      user: { type: "user" as const, label: "Account" },
    },
  },
  room: {
    label: "Room",
    plural: "Rooms",
    titleField: "name",
    fields: {
      name: { type: "text" as const, label: "Name", required: true },
      exclusive: { type: "boolean" as const, label: "One booking at a time" },
    },
  },
};

const ownStates = {
  initial: "scheduled",
  add: [
    { value: "scheduled", label: "Scheduled" },
    { value: "done", label: "Done" },
  ],
  moves: [
    { from: "scheduled", to: "cancelled", by: ["staff" as const], final: true },
    { from: "scheduled", to: "done", by: ["staff" as const, "host" as const], final: true },
  ],
};

const one = (fields?: Record<string, string>) =>
  archetypes.scheduled({
    object: "club.session",
    type: "club.ctype",
    staff: { one: "club.coach" },
    room: "club.room",
    ...(fields ? { fields } : {}),
  });

const sessionPack = (part: ReturnType<typeof one>, extra: Record<string, unknown> = {}) =>
  defineExtension({
    id: "club",
    version: "1.0.0",
    contractVersion: 1,
    permissions: {},
    objects: {
      ...kinds,
      session: adopt(part, {
        label: "Session",
        plural: "Sessions",
        fields: {
          [part.fields.type as string]: { label: "Class type" },
          [part.fields.staff as string]: { label: "Coach" },
        },
        states: ownStates,
        staffed: { who: { account: "user" }, live: ["scheduled", "done"] },
        occupies: { live: ["scheduled", "done"] },
        ...extra,
      }),
    },
  });

describe("archetypes.scheduled with one person", () => {
  it("makes a whole scheduled object, staffed and in its room", () => {
    const { issues, manifest } = validateManifest(toManifest(sessionPack(one())));
    expect(issues).toEqual([]);
    const session = manifest?.objects.session;
    expect(session?.archetype).toEqual({ name: "scheduled" });
    expect(Object.keys(session?.fields ?? {})).toEqual([
      "title",
      "type",
      "starts",
      "ends",
      "zone",
      "room",
      "staff",
      "state",
    ]);
    expect(session?.fields.type).toEqual({
      type: "relation",
      to: "club.ctype",
      required: true,
      label: "Class type",
    });
    expect(session?.fields.state).toMatchObject({
      options: [
        { value: "cancelled", label: "Cancelled" },
        { value: "scheduled", label: "Scheduled" },
        { value: "done", label: "Done" },
      ],
    });
    expect(session?.calendar).toEqual({ date: "starts", end: "ends" });
    expect(session?.staffed).toEqual({
      who: { field: "staff", account: "user" },
      starts: "starts",
      ends: "ends",
      zone: "zone",
      kind: "type",
      live: ["scheduled", "done"],
    });
    expect(session?.occupies).toEqual({
      thing: "room",
      starts: "starts",
      ends: "ends",
      only: "exclusive",
      live: ["scheduled", "done"],
    });
  });

  it("keeps an existing object's field names through the map, in the mark and every behaviour", () => {
    const part = one({
      starts: "startsAt",
      ends: "endsAt",
      zone: "timezone",
      type: "classType",
      staff: "staffMember",
    });
    const { issues, manifest } = validateManifest(toManifest(sessionPack(part)));
    expect(issues).toEqual([]);
    const session = manifest?.objects.session;
    expect(session?.archetype).toEqual({
      name: "scheduled",
      fields: {
        starts: "startsAt",
        ends: "endsAt",
        zone: "timezone",
        type: "classType",
        staff: "staffMember",
      },
    });
    expect(session?.staffed).toMatchObject({
      who: { field: "staffMember" },
      starts: "startsAt",
      zone: "timezone",
      kind: "classType",
    });
    expect(session?.occupies).toMatchObject({ starts: "startsAt", ends: "endsAt" });
    expect(session?.calendar).toEqual({ date: "startsAt", end: "endsAt" });
    expect(session?.indexes).toEqual([["startsAt"], ["state", "startsAt"]]);
  });

  it("takes the guards an object adds, and refuses, naming the property, what it set", () => {
    const { manifest } = validateManifest(
      toManifest(
        sessionPack(one(), {
          fields: {
            type: { label: "Class type" },
            staff: { label: "Coach", personApproves: true },
            zone: { required: true },
          },
        }),
      ),
    );
    expect(manifest?.objects.session?.fields.zone).toEqual({
      type: "timezone",
      label: "Time zone",
      required: true,
    });
    expect(manifest?.objects.session?.fields.staff).toMatchObject({ personApproves: true });
    let error: unknown;
    try {
      adopt(one(), {
        label: "Session",
        fields: { type: { label: "Kind" }, staff: { label: "Coach" }, zone: { label: "Zone" } },
      });
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(ArchetypeAdoptError);
    expect((error as ArchetypeAdoptError).refused).toEqual([
      { kind: "field", name: "fields.zone.label" },
    ]);
    expect((error as Error).message).toContain(
      "the field fields.zone.label (re-setting its label, which the archetype set)",
    );
  });

  it("gives a room, a kind and staff only when asked, and refuses mapping one it did not give", () => {
    const bare = archetypes.scheduled({ object: "club.slot" });
    expect(Object.keys(bare.object.fields ?? {})).toEqual([
      "title",
      "starts",
      "ends",
      "zone",
      "state",
    ]);
    expect(bare.object.staffed).toBeUndefined();
    expect(bare.object.occupies).toBeUndefined();
    expect(bare.fields).toEqual({
      title: "title",
      starts: "starts",
      ends: "ends",
      zone: "zone",
      state: "state",
    });
    expect(() => archetypes.scheduled({ object: "club.slot", fields: { room: "space" } })).toThrow(
      /gives no "room" with these options/,
    );
    expect(() => archetypes.scheduled({ object: "club.visit", staff: { crew: "place" } })).toThrow(
      /give `type`/,
    );
  });
});

describe("archetypes.scheduled with a crew", () => {
  const crewPart = archetypes.scheduled({
    object: "club.visit",
    type: "club.ctype",
    staff: { crew: "place" },
    fields: { type: "visitType" },
  });

  it("gives the crew place alongside: a shift whose times follow the record, cancelled with it", () => {
    const crew = adoptAlongside(crewPart, {
      objects: {
        place: {
          label: "Crew place",
          plural: "Crew places",
          fields: {
            visit: { label: "Visit" },
            staff: { label: "Who" },
            visitType: { label: "Kind" },
          },
        },
      },
      views: { week: { key: "schedule", label: "Schedule" } },
    });
    const extension = defineExtension({
      id: "club",
      version: "1.0.0",
      contractVersion: 1,
      permissions: {},
      objects: {
        ctype: kinds.ctype,
        visit: adopt(crewPart, {
          label: "Visit",
          plural: "Visits",
          fields: { visitType: { label: "Visit type" } },
          states: {
            initial: "booked",
            add: [{ value: "booked", label: "Booked" }],
            moves: [{ from: "booked", to: "cancelled", by: ["staff"], final: true }],
          },
        }),
        ...crew.objects,
      },
      views: crew.views,
    });
    const { issues, manifest } = validateManifest(toManifest(extension));
    expect(issues).toEqual([]);
    const place = manifest?.objects.place;
    expect(Object.keys(place?.fields ?? {})).toEqual([
      "title",
      "visit",
      "staff",
      "visitType",
      "starts",
      "ends",
      "zone",
      "state",
    ]);
    expect(place?.staffed).toEqual({
      who: { field: "staff" },
      starts: "starts",
      ends: "ends",
      zone: "zone",
      kind: "visitType",
      live: ["booked"],
      timesFrom: "visit",
    });
    expect(place?.states?.follows).toEqual({
      relation: "visit",
      when: { cancelled: "cancelled" },
      from: ["booked"],
    });
    expect(place?.states?.moves).toEqual([
      { from: "booked", to: "cancelled", by: ["host"], final: true },
    ]);
    // An object narrows the archetype's cancel to the tools that make it, and gives it nothing else.
    const narrowed = adoptAlongside(crewPart, {
      objects: {
        place: {
          fields: {
            visit: { label: "Visit" },
            staff: { label: "Who" },
            visitType: { label: "Kind" },
          },
          states: { moves: [{ from: "booked", to: "cancelled", tools: ["takeOff"] }] },
        },
      },
    });
    expect(narrowed.objects.place?.states?.moves).toEqual([
      { from: "booked", to: "cancelled", by: ["host"], final: true, tools: ["takeOff"] },
    ]);
    expect(() =>
      adoptAlongside(crewPart, {
        objects: {
          place: {
            fields: {
              visit: { label: "Visit" },
              staff: { label: "Who" },
              visitType: { label: "Kind" },
            },
            states: { moves: [{ from: "booked", to: "cancelled", by: ["staff"] }] },
          },
        },
      }),
    ).toThrow(/objects\.place\.states\.moves\.booked->cancelled\.by/);
    expect(manifest?.objects.visit?.staffed).toBeUndefined();
    expect(manifest?.views?.schedule).toEqual({
      type: "calendar",
      object: "club.visit",
      dateField: "starts",
      mode: "week",
      label: "Schedule",
    });
  });
});
