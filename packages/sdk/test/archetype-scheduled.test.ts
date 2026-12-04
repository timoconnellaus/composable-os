// The scheduled archetype (stage 89 step 4, ADR 1140): a pack made only from
// `archetypes.scheduled` is a valid manifest, with one person on the record (`staff.one`) or a
// crew of places (`staff.crew`, given with the pack by `adoptAlongside`); a field map keeps an
// object's own names; a states map keeps its own state machine, maps every one of its states onto
// the archetype's (its state → the archetype's, several sharing one) and is carried by the mark; a
// states map that names a state the archetype or the object does not have, leaves one of the
// object's out, or leaves one of the archetype's unplayed is refused by name.
import { describe, expect, it } from "vitest";
import {
  adopt,
  adoptAlongside,
  archetypes,
  defineExtension,
  toManifest,
  validateManifest,
} from "../src/index.ts";

const kind = {
  label: "Kind",
  plural: "Kinds",
  titleField: "name",
  fields: { name: { type: "text" as const, label: "Name", required: true } },
};

describe("archetypes.scheduled with one person", () => {
  const scheduled = archetypes.scheduled({
    object: "studio.session",
    type: { to: "studio.kind", label: "Kind" },
    staff: { one: "coach" },
    room: "room",
  });
  const extension = defineExtension({
    id: "studio",
    version: "1.0.0",
    contractVersion: 1,
    permissions: {},
    objects: {
      kind,
      room: { ...kind, label: "Room", plural: "Rooms" },
      session: adopt(scheduled, {
        label: "Session",
        plural: "Sessions",
        fields: {
          coach: { type: "user", label: "Coach" },
          room: { type: "relation", label: "Room", to: "studio.room" },
        },
      }),
    },
  });

  it("makes a whole scheduled object: times, kind, state, its person's shift and its room", () => {
    const { issues, manifest } = validateManifest(toManifest(extension));
    expect(issues).toEqual([]);
    const session = manifest?.objects.session;
    expect(Object.keys(session?.fields ?? {})).toEqual([
      "title",
      "type",
      "starts",
      "ends",
      "zone",
      "state",
      "cancelledReason",
      "coach",
      "room",
    ]);
    expect(session?.titleField).toBe("title");
    expect(session?.calendar).toEqual({ date: "starts", end: "ends" });
    expect(session?.fields.state?.options?.map((o) => o.value)).toEqual([
      "scheduled",
      "done",
      "cancelled",
    ]);
    expect(session?.states).toMatchObject({ field: "state", initial: "scheduled" });
    expect(session?.states?.moves.map((m) => `${m.from}->${m.to}`)).toEqual([
      "scheduled->done",
      "scheduled->cancelled",
    ]);
    expect(session?.staffed).toEqual({
      who: { field: "coach" },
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
      live: ["scheduled", "done"],
    });
    // Its person and room are the object's own fields, which the mark names.
    expect(session?.archetype).toEqual({ name: "scheduled", fields: { staff: "coach" } });
  });

  it("lets an object add its own states and moves to the archetype's", () => {
    const object = adopt(scheduled, {
      label: "Session",
      plural: "Sessions",
      fields: {
        coach: { type: "user", label: "Coach" },
        room: { type: "relation", label: "Room", to: "studio.room" },
      },
      states: {
        add: [{ value: "missed", label: "Missed" }],
        moves: [{ from: "scheduled", to: "missed", by: ["staff"], final: true }],
      },
    });
    const state = object.fields.state;
    expect(
      state?.type === "select" && state.options.map((o) => (o as { value: string }).value),
    ).toEqual(["scheduled", "done", "cancelled", "missed"]);
    expect(object.states?.moves).toHaveLength(3);
  });

  it("refuses an object without the person or the room its options name", () => {
    expect(() => adopt(scheduled, { label: "Session", plural: "Sessions" })).toThrow(
      'its part "staff" is played by "coach", which the object does not declare',
    );
  });

  it("names its person and room only by its options, and needs the object's full name", () => {
    expect(() =>
      archetypes.scheduled({
        object: "studio.session",
        type: { to: "studio.kind", label: "Kind" },
        staff: { one: "coach" },
        fields: { staff: "coach" } as never,
      }),
    ).toThrow("named by its option");
    expect(() =>
      archetypes.scheduled({
        object: "session",
        type: { to: "studio.kind", label: "Kind" },
        staff: { one: "coach" },
      }),
    ).toThrow("<pack>.<object>");
  });
});

describe("archetypes.scheduled with a crew", () => {
  const scheduled = archetypes.scheduled({
    object: "works.visit",
    type: { to: "works.kind", label: "Visit type" },
    staff: { crew: "place" },
  });

  function works(own: Parameters<typeof adopt>[1] = { label: "Visit", plural: "Visits" }) {
    const crew = adoptAlongside(scheduled);
    return defineExtension({
      id: "works",
      version: "1.0.0",
      contractVersion: 1,
      permissions: {},
      objects: { kind, visit: adopt(scheduled, own), ...crew.objects },
    });
  }

  it("gives each crew place as a shift at the record's time, cancelled with it", () => {
    const { issues, manifest } = validateManifest(toManifest(works()));
    expect(issues).toEqual([]);
    expect(manifest?.objects.visit?.staffed).toBeUndefined();
    const place = manifest?.objects.place;
    expect(Object.keys(place?.fields ?? {})).toEqual([
      "title",
      "visit",
      "staff",
      "type",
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
      kind: "type",
      live: ["booked"],
      timesFrom: "visit",
    });
    expect(place?.states?.follows).toEqual({
      relation: "visit",
      when: { cancelled: "cancelled" },
      from: ["booked"],
    });
    expect(place?.unique).toEqual([{ fields: ["visit", "staff"], states: ["booked"] }]);
    expect(place?.archetype).toBeUndefined();
  });

  it("takes its kind with no label, as a full name or { to }, the field then called Type", () => {
    for (const type of ["works.kind", { to: "works.kind" }] as const) {
      const bare = archetypes.scheduled({ object: "works.visit", type, staff: { crew: "place" } });
      const { issues, manifest } = validateManifest(
        toManifest(
          defineExtension({
            id: "works",
            version: "1.0.0",
            contractVersion: 1,
            permissions: {},
            objects: {
              kind,
              visit: adopt(bare, { label: "Visit", plural: "Visits" }),
              ...adoptAlongside(bare).objects,
            },
          }),
        ),
      );
      expect(issues).toEqual([]);
      for (const object of ["visit", "place"]) {
        expect(manifest?.objects[object]?.fields.type).toMatchObject({
          type: "relation",
          label: "Type",
          to: "works.kind",
        });
      }
    }
  });

  it("refuses a record with no kind by name, as a shift needs one", () => {
    for (const type of [undefined, "kind", { to: "" }]) {
      expect(() =>
        archetypes.scheduled({
          object: "works.visit",
          type: type as never,
          staff: { crew: "place" },
        }),
      ).toThrow("`type` names the record's kind");
    }
  });

  it("is a whole pack taken alone, in every shape its options make", () => {
    const room = { ...kind, label: "Room", plural: "Rooms" };
    const shapes = {
      plain: {},
      room: { room: "room" },
      personApproves: { personApproves: true },
      noun: { noun: "job visit" },
      zoneRequired: { zoneRequired: true },
      noTools: { staff: { crew: "place", tools: [] } },
      fieldMap: {
        fields: { starts: "startsAt", ends: "endsAt", zone: "timezone", type: "visitType" },
      },
      everything: { room: "room", personApproves: true, noun: "visit", zoneRequired: true },
    } as const;
    for (const [name, extra] of Object.entries(shapes)) {
      for (const week of [false, true]) {
        for (const added of [false, true]) {
          const shape = archetypes.scheduled({
            object: "works.visit",
            type: { to: "works.kind", label: "Visit type" },
            staff: { crew: "place" },
            ...extra,
          });
          const taken = adoptAlongside(
            shape,
            week ? { views: { week: { key: "week", label: "This week" } } } : {},
          );
          const visit = adopt(shape, {
            label: "Visit",
            plural: "Visits",
            ...("room" in extra
              ? { fields: { room: { type: "relation", label: "Room", to: "works.room" } } }
              : {}),
            ...(added
              ? {
                  states: {
                    add: [{ value: "on_site", label: "On site" }],
                    moves: [
                      { from: "scheduled", to: "on_site", by: ["staff"] },
                      { from: "on_site", to: "done", by: ["staff"], final: true },
                    ],
                  },
                }
              : {}),
          });
          const { issues } = validateManifest(
            toManifest(
              defineExtension({
                id: "works",
                version: "1.0.0",
                contractVersion: 1,
                permissions: {},
                objects: { kind, room, visit, ...taken.objects },
                views: { ...taken.views },
              }),
            ),
          );
          expect({ name, week, added, issues }).toEqual({ name, week, added, issues: [] });
        }
      }
    }
  });

  it("gives its crew place whole, words and all: a pack adds to it, or takes it as it is", () => {
    const place = adoptAlongside(scheduled).objects.place;
    expect(place).toMatchObject({ label: "Crew place", plural: "Crew places" });
    expect(() =>
      adoptAlongside(scheduled, { objects: { place: { label: "Crew member" } } }),
    ).toThrow("the behaviour setting objects.place.label");
  });

  it("offers the week's calendar, taken only when the pack names it", () => {
    expect(scheduled.alongside?.views?.week).toEqual({
      type: "calendar",
      object: "works.visit",
      dateField: "starts",
      mode: "week",
    });
    const taken = adoptAlongside(scheduled, {
      views: { week: { key: "week", label: "This week" } },
    });
    expect(Object.keys(taken.views)).toEqual(["week"]);
  });
});

describe("a states map", () => {
  const options = {
    object: "works.visit",
    type: { to: "works.kind", label: "Visit type" },
    staff: { crew: "place" },
    fields: { starts: "startsAt", ends: "endsAt", type: "visitType" },
    states: {
      booked: "scheduled",
      on_site: "scheduled",
      finished: "done",
      called_off: "cancelled",
    },
  } as const;
  const own = {
    label: "Visit",
    plural: "Visits",
    fields: {
      state: {
        type: "select" as const,
        label: "State",
        options: [
          { value: "booked", label: "Booked" },
          { value: "on_site", label: "On site" },
          { value: "finished", label: "Finished" },
          { value: "called_off", label: "Called off" },
        ],
      },
    },
    states: {
      field: "state",
      initial: "booked",
      moves: [
        { from: "booked", to: "on_site", by: ["staff" as const] },
        { from: ["booked", "on_site"], to: "finished", by: ["staff" as const], final: true },
        { from: "booked", to: "called_off", by: ["staff" as const], final: true },
      ],
    },
  };

  it("keeps the object's own state machine, and the mark says which state is which", () => {
    const scheduled = archetypes.scheduled(options);
    const crew = adoptAlongside(scheduled);
    const visit = adopt(scheduled, own);
    const { issues, manifest } = validateManifest(
      toManifest(
        defineExtension({
          id: "works",
          version: "1.0.0",
          contractVersion: 1,
          permissions: {},
          objects: { kind, visit, ...crew.objects },
        }),
      ),
    );
    expect(issues).toEqual([]);
    expect(visit.states).toEqual(own.states);
    expect(visit.fields.state).toEqual(own.fields.state);
    expect(visit.fields.cancelledReason).toBeUndefined();
    expect(visit.archetype).toEqual({
      name: "scheduled",
      fields: { starts: "startsAt", ends: "endsAt", type: "visitType" },
      states: {
        booked: "scheduled",
        on_site: "scheduled",
        finished: "done",
        called_off: "cancelled",
      },
    });
    // A crew place is cancelled with its visit, by the visit's own cancelled state.
    expect(manifest?.objects.place?.states?.follows?.when).toEqual({ called_off: "cancelled" });
    // The crew place's times are the visit's, under the visit's own field names.
    expect(manifest?.objects.place?.staffed).toMatchObject({
      starts: "startsAt",
      ends: "endsAt",
      kind: "visitType",
    });
  });

  it("leaves a state the object names as the archetype does out of the mark", () => {
    const visit = adopt(
      archetypes.scheduled({
        ...options,
        states: {
          booked: "scheduled",
          on_site: "scheduled",
          finished: "done",
          called_off: "cancelled",
          cancelled: "cancelled",
        },
      }),
      {
        ...own,
        fields: {
          state: {
            ...own.fields.state,
            options: [...own.fields.state.options, { value: "cancelled", label: "Cancelled" }],
          },
        },
      },
    );
    expect(visit.archetype?.states).toEqual({
      booked: "scheduled",
      on_site: "scheduled",
      finished: "done",
      called_off: "cancelled",
    });
  });

  it("takes a state named as the archetype's, left out of the map, as playing its own name", () => {
    const scheduled = archetypes.scheduled({
      ...options,
      states: { booked: "scheduled", on_site: "scheduled", finished: "done" },
    });
    const visit = adopt(scheduled, {
      ...own,
      fields: {
        state: {
          ...own.fields.state,
          options: [
            ...own.fields.state.options.filter((o) => o.value !== "called_off"),
            { value: "cancelled", label: "Cancelled" },
          ],
        },
      },
      states: {
        ...own.states,
        moves: own.states.moves.map((m) => (m.to === "called_off" ? { ...m, to: "cancelled" } : m)),
      },
    });
    expect(visit.archetype?.states).toEqual({
      booked: "scheduled",
      on_site: "scheduled",
      finished: "done",
    });
    const crew = adoptAlongside(scheduled);
    expect(crew.objects.place?.states?.follows?.when).toEqual({ cancelled: "cancelled" });
  });

  it("lets several of the object's states play one of the archetype's, each followed", () => {
    const scheduled = archetypes.scheduled({
      ...options,
      states: {
        booked: "scheduled",
        on_site: "scheduled",
        finished: "done",
        called_off: "cancelled",
        rained_off: "cancelled",
      },
    });
    const crew = adoptAlongside(scheduled);
    expect(crew.objects.place?.states?.follows?.when).toEqual({
      called_off: "cancelled",
      rained_off: "cancelled",
    });
    const visit = adopt(scheduled, {
      ...own,
      fields: {
        state: {
          ...own.fields.state,
          options: [...own.fields.state.options, { value: "rained_off", label: "Rained off" }],
        },
      },
      states: {
        ...own.states,
        moves: [...own.states.moves, { from: "booked", to: "rained_off", by: ["staff" as const] }],
      },
    });
    const { issues } = validateManifest(
      toManifest(
        defineExtension({
          id: "works",
          version: "1.0.0",
          contractVersion: 1,
          permissions: {},
          objects: { kind, visit, ...crew.objects },
        }),
      ),
    );
    expect(issues).toEqual([]);
    expect(visit.archetype?.states).toMatchObject({
      called_off: "cancelled",
      rained_off: "cancelled",
    });
  });

  it("is refused for a state the archetype does not have", () => {
    expect(() =>
      archetypes.scheduled({
        ...options,
        states: { ...options.states, missed: "missed" } as never,
      }),
    ).toThrow('The scheduled archetype has no state "missed" (for missed)');
  });

  it("is refused when it leaves out one of the archetype's states", () => {
    expect(() =>
      archetypes.scheduled({
        ...options,
        states: { booked: "scheduled", finished: "done", cancelled: "done" },
      }),
    ).toThrow("none plays cancelled");
    const scheduled = archetypes.scheduled({
      ...options,
      states: { booked: "scheduled", on_site: "scheduled", finished: "done", called_off: "done" },
    });
    expect(() => adopt(scheduled, own)).toThrow(
      "adopt(scheduled): none of the object's states plays cancelled",
    );
  });

  it("is refused by adopt when it leaves one of the object's states out", () => {
    const scheduled = archetypes.scheduled({
      ...options,
      states: { booked: "scheduled", finished: "done", called_off: "cancelled" },
    });
    expect(() => adopt(scheduled, own)).toThrow(
      `the states map leaves out "on_site": every one of the object's states plays one of the archetype's (scheduled, done, cancelled)`,
    );
  });

  it("is refused by adopt when it names a state the object does not have", () => {
    const scheduled = archetypes.scheduled({
      ...options,
      states: {
        booked: "scheduled",
        on_site: "scheduled",
        attended: "done",
        called_off: "cancelled",
      },
    });
    expect(() => adopt(scheduled, own)).toThrow(
      `the states map names "attended" (as done), not a state of the object's state`,
    );
  });

  it("is refused by adopt when the object has no state machine of its own", () => {
    const scheduled = archetypes.scheduled(options);
    expect(() =>
      adopt(scheduled, { label: "Visit", plural: "Visits", fields: own.fields }),
    ).toThrow("a states map names the object's own states, and it declares none");
  });

  it("is checked in a manifest: each key one of the object's states, each value the archetype's, every state mapped", () => {
    const scheduled = archetypes.scheduled(options);
    const crew = adoptAlongside(scheduled);
    const manifest = toManifest(
      defineExtension({
        id: "works",
        version: "1.0.0",
        contractVersion: 1,
        permissions: {},
        objects: { kind, visit: adopt(scheduled, own), ...crew.objects },
      }),
    );
    const visit = manifest.objects.visit as { archetype: { states: Record<string, string> } };
    const issues = () => validateManifest(manifest).issues.map((i) => `${i.path}: ${i.message}`);
    // Two of its states playing scheduled is the map working, not a fault.
    expect(issues()).toEqual([]);
    visit.archetype.states = {
      booked: "scheduled",
      teleported: "done",
      on_site: "scheduled",
      finished: "done",
      called_off: "cancelled",
    };
    expect(issues()).toEqual([
      `objects.visit.archetype.states.teleported: "teleported" is not a state of visit's state`,
    ]);
    visit.archetype.states = {
      booked: "scheduled",
      on_site: "scheduled",
      finished: "finished",
      called_off: "cancelled",
    };
    expect(issues()).toEqual([
      `objects.visit.archetype.states.finished: "finished" is not one of the scheduled archetype's states (scheduled, done, cancelled)`,
    ]);
    // A mark may name some of the object's states: covering every one is adopt's check.
    visit.archetype.states = { booked: "scheduled", finished: "done" };
    expect(issues()).toEqual([]);
  });
});
