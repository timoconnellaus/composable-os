// The archetype mechanism (stage 89 step 1, ADR 1140): `adopt` only adds, refusing by name an
// object part that names one of the archetype's fields, states, moves or behaviour settings again;
// a field map lets an object keep its own field names, and the expanded manifest is exactly the
// hand-written one plus the mark; validateManifest checks the mark.
import { describe, expect, it } from "vitest";
import {
  ArchetypeAdoptError,
  adopt,
  defineArchetype,
  defineExtension,
  type ObjectSpec,
  toManifest,
  validateManifest,
} from "../src/index.ts";

// A fixture archetype in the shape of `held`: something a person holds for a period.
const kept = defineArchetype({
  name: "kept",
  parts: ["holder", "of", "from", "until", "status"],
  build: (options: { of: string }, field) => ({
    fields: {
      [field("holder")]: { type: "relation", to: "person", label: "Holder", required: true },
      [field("of")]: { type: "relation", to: options.of, label: "Of", required: true },
      [field("from")]: { type: "date", label: "From", required: true },
      [field("until")]: { type: "date", label: "Until" },
      [field("status")]: {
        type: "select",
        label: "Status",
        options: [
          { value: "active", label: "Active" },
          { value: "ended", label: "Ended" },
        ],
        default: "active",
      },
    },
    states: {
      field: field("status"),
      initial: "active",
      moves: [{ from: "active", to: "ended", by: ["staff"], requires: [field("until")] }],
    },
    calendar: { date: field("from") },
    indexes: [[field("holder")]],
  }),
});

function pack(object: ObjectSpec) {
  return defineExtension({
    id: "club",
    version: "1.0.0",
    contractVersion: 1,
    permissions: {},
    objects: {
      plan: {
        label: "Plan",
        plural: "Plans",
        titleField: "name",
        fields: { name: { type: "text", label: "Name", required: true } },
      },
      membership: object,
    },
  });
}

const own = {
  label: "Membership",
  plural: "Memberships",
  titleField: "name",
  fields: { name: { type: "text" as const, label: "Name" } },
};

function refusalOf(run: () => unknown) {
  try {
    run();
  } catch (error) {
    if (error instanceof ArchetypeAdoptError) return error;
    throw error;
  }
  throw new Error("adopt accepted it");
}

describe("adopt", () => {
  it("accepts additions: new fields, states, moves and settings the archetype left out", () => {
    const object = adopt(kept({ of: "club.plan" }), {
      ...own,
      fields: { ...own.fields, uses: { type: "number", label: "Uses", readOnly: true } },
      states: {
        add: [{ value: "paused", label: "Paused" }],
        moves: [
          { from: "active", to: "paused", by: ["staff"] },
          { from: "paused", to: "active", by: ["staff"] },
        ],
      },
      calendar: { end: "until" },
      indexes: [["of"]],
    });
    expect(Object.keys(object.fields)).toEqual([
      "holder",
      "of",
      "from",
      "until",
      "status",
      "name",
      "uses",
    ]);
    const status = object.fields.status;
    expect(
      status?.type === "select" && status.options.map((o) => (typeof o === "string" ? o : o.value)),
    ).toEqual(["active", "ended", "paused"]);
    expect(object.states?.moves.map((m) => `${m.from}->${m.to}`)).toEqual([
      "active->ended",
      "active->paused",
      "paused->active",
    ]);
    expect(object.states?.initial).toBe("active");
    expect(object.calendar).toEqual({ date: "from", end: "until" });
    expect(object.indexes).toEqual([["holder"], ["of"]]);
    expect(object.archetype).toEqual({ name: "kept" });
    expect(validateManifest(toManifest(pack(object))).issues).toEqual([]);
  });

  it("refuses, by name, a field the archetype has", () => {
    const error = refusalOf(() =>
      adopt(kept({ of: "club.plan" }), {
        ...own,
        fields: {
          ...own.fields,
          holder: { type: "relation", to: "organisation", label: "Holder" },
        },
      }),
    );
    expect(error.refused).toEqual([
      { kind: "field", name: "fields.holder.type" },
      { kind: "field", name: "fields.holder.to" },
      { kind: "field", name: "fields.holder.label" },
    ]);
    expect(error.message).toContain("the field fields.holder.to");
  });

  it("lets an object give an archetype's field only what the archetype left out", () => {
    const object = adopt(kept({ of: "club.plan" }), {
      ...own,
      fields: {
        ...own.fields,
        holder: { description: "Who holds it.", readOnly: true },
      },
    });
    expect(object.fields.holder).toEqual({
      type: "relation",
      to: "person",
      label: "Holder",
      required: true,
      description: "Who holds it.",
      readOnly: true,
    });
    const error = refusalOf(() =>
      adopt(kept({ of: "club.plan" }), {
        ...own,
        fields: { ...own.fields, from: { label: "Starts", readOnly: true } },
      }),
    );
    expect(error.refused).toEqual([{ kind: "field", name: "fields.from.label" }]);
  });

  it("refuses, by name, a state the archetype has, and a move it already makes", () => {
    const state = refusalOf(() =>
      adopt(kept({ of: "club.plan" }), {
        ...own,
        states: { add: [{ value: "ended", label: "Over" }] },
      }),
    );
    expect(state.refused).toEqual([{ kind: "state", name: "states.ended" }]);
    const move = refusalOf(() =>
      adopt(kept({ of: "club.plan" }), {
        ...own,
        states: { moves: [{ from: ["active"], to: "ended", by: ["host"] }] },
      }),
    );
    expect(move.refused).toEqual([{ kind: "move", name: "states.moves.active->ended.by" }]);
    expect(move.message).toContain("the move states.moves.active->ended.by");
    const overlapping = refusalOf(() =>
      adopt(kept({ of: "club.plan" }), {
        ...own,
        states: { moves: [{ from: ["active", "paused"], to: "ended", by: ["staff"] }] },
      }),
    );
    expect(overlapping.refused).toEqual([
      { kind: "move", name: "states.moves.active|paused->ended" },
    ]);
  });

  it("lets an object give an archetype's move only what the archetype left out", () => {
    const object = adopt(kept({ of: "club.plan" }), {
      ...own,
      states: { moves: [{ from: "active", to: "ended", tools: ["endIt"] }] },
    });
    expect(object.states?.moves.find((m) => m.to === "ended")).toMatchObject({
      from: "active",
      to: "ended",
      by: ["staff"],
      tools: ["endIt"],
    });
  });

  it("refuses, by name, a behaviour setting the archetype set", () => {
    const error = refusalOf(() =>
      adopt(kept({ of: "club.plan" }), {
        ...own,
        states: { initial: "ended" },
        calendar: { date: "until" },
      }),
    );
    expect(error.refused).toEqual([
      { kind: "setting", name: "states.initial" },
      { kind: "setting", name: "calendar.date" },
    ]);
    expect(error.message).toContain("the behaviour setting states.initial");
  });
});

describe("a field map", () => {
  it("lets an object keep its own field names, and expands to the hand-written object", () => {
    const adopted = adopt(kept({ of: "club.plan", fields: { holder: "person", from: "starts" } }), {
      ...own,
    });
    const byHand: ObjectSpec = {
      ...own,
      fields: {
        person: { type: "relation", to: "person", label: "Holder", required: true },
        of: { type: "relation", to: "club.plan", label: "Of", required: true },
        starts: { type: "date", label: "From", required: true },
        until: { type: "date", label: "Until" },
        status: {
          type: "select",
          label: "Status",
          options: [
            { value: "active", label: "Active" },
            { value: "ended", label: "Ended" },
          ],
          default: "active",
        },
        name: { type: "text", label: "Name" },
      },
      states: {
        field: "status",
        initial: "active",
        moves: [{ from: "active", to: "ended", by: ["staff"], requires: ["until"] }],
      },
      calendar: { date: "starts" },
      indexes: [["person"]],
      archetype: { name: "kept", fields: { holder: "person", from: "starts" } },
    };
    expect(toManifest(pack(adopted)).objects.membership).toEqual(
      toManifest(pack(byHand)).objects.membership,
    );
    expect(validateManifest(toManifest(pack(adopted))).issues).toEqual([]);
  });

  it("keeps the order an object's fields already had", () => {
    const order = ["name", "person", "of", "from", "until", "status"];
    const object = adopt(kept({ of: "club.plan", fields: { holder: "person" } }), {
      ...own,
      order,
    });
    expect(Object.keys(object.fields)).toEqual(order);
    expect(() => adopt(kept({ of: "club.plan" }), { ...own, order: ["name", "holder"] })).toThrow(
      "missing of",
    );
  });

  it("is refused for a part the archetype does not have, or two parts on one field", () => {
    expect(() => kept({ of: "club.plan", fields: { owner: "person" } as never })).toThrow(
      'no part "owner"',
    );
    expect(() => kept({ of: "club.plan", fields: { holder: "of" } })).toThrow(
      "distinct field names",
    );
  });
});

describe("the mark in a manifest", () => {
  const marked = (archetype: unknown) => {
    const manifest = toManifest(pack(adopt(kept({ of: "club.plan" }), own))) as unknown as {
      objects: { membership: Record<string, unknown> };
    };
    manifest.objects.membership.archetype = archetype;
    return validateManifest(manifest).issues.map((i) => `${i.path}: ${i.message}`);
  };

  it("names an archetype, and maps parts only onto the object's fields, each once", () => {
    expect(marked({ name: "kept" })).toEqual([]);
    expect(marked({ name: "Kept!" })).toEqual([
      'objects.membership.archetype.name: "Kept!" is not an archetype\'s name (camelCase)',
    ]);
    expect(marked({ name: "kept", fields: { holder: "member" } })).toEqual([
      'objects.membership.archetype.fields.holder: "member" is not a field of membership',
    ]);
    expect(marked({ name: "kept", fields: { holder: "from", of: "from" } })).toEqual([
      'objects.membership.archetype.fields.of: "from" already plays another part',
    ]);
  });

  it("is kept by toManifest and read by validateManifest", () => {
    const { manifest } = validateManifest(
      toManifest(pack(adopt(kept({ of: "club.plan", fields: { holder: "person" } }), own))),
    );
    expect(manifest?.objects.membership?.archetype).toEqual({
      name: "kept",
      fields: { holder: "person" },
    });
  });
});
