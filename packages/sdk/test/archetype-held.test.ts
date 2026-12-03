// The held archetype (stage 89 step 3, ADR 1140): a pack made only from `archetypes.held` and the
// words its object gives is a valid manifest with a holder, what is held, from, until and a status
// whose own state is active; an object adds states and moves; a field map keeps an existing
// object's names, in the fields, the states, the indexes and the "Who holds it" tab; the
// archetype's unlabelled fields take the object's words and nothing it set may be given again.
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

const words = {
  holder: { label: "Member" },
  of: { label: "Plan" },
  until: { label: "Until" },
};

function pack(held: ReturnType<typeof archetypes.held>, own: Parameters<typeof adopt>[1]) {
  const tabs = adoptAlongside(held, { recordTabs: { holders: { key: "planHolders" } } });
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
      membership: adopt(held, {
        label: "Membership",
        plural: "Memberships",
        titleField: "name",
        ...own,
        fields: { name: { type: "text", label: "Name" }, ...own.fields },
      }),
    },
    recordTabs: tabs.recordTabs,
  });
}

describe("archetypes.held", () => {
  it("makes a whole held object, with its words, and the tab on what is held", () => {
    const extension = pack(archetypes.held({ object: "club.membership", of: "club.plan" }), {
      fields: words,
    });
    const { issues, manifest } = validateManifest(toManifest(extension));
    expect(issues).toEqual([]);
    const membership = manifest?.objects.membership;
    expect(membership?.archetype).toEqual({ name: "held" });
    expect(membership?.fields.holder).toEqual({ type: "relation", to: "person", label: "Member" });
    expect(membership?.fields.of).toEqual({ type: "relation", to: "club.plan", label: "Plan" });
    expect(membership?.fields.from).toEqual({ type: "datetime", label: "From" });
    expect(membership?.states).toEqual({ field: "status", initial: "active", moves: [] });
    expect(membership?.timelineLinks).toEqual(["holder"]);
    expect(membership?.indexes).toEqual([["holder"], ["of"]]);
    expect(extension.recordTabs?.planHolders).toEqual({
      label: "Who holds it",
      on: "club.plan",
      tab: "holders",
      view: {
        type: "table",
        object: "club.membership",
        relation: "of",
        columns: ["holder", "status", "from", "until"],
        sort: { field: "from", direction: "desc" },
      },
    });
  });

  it("keeps an existing object's field names everywhere, and takes its states", () => {
    const held = archetypes.held({
      object: "club.membership",
      of: "club.plan",
      fields: { holder: "person", of: "plan", until: "expires" },
    });
    const extension = pack(held, {
      fields: {
        person: { label: "Member", readOnly: true },
        plan: { label: "Plan", readOnly: true },
        expires: { label: "Expires", readOnly: true },
      },
      states: {
        add: [{ value: "void", label: "Void" }],
        moves: [{ from: "active", to: "void", by: ["host"], final: true }],
      },
    });
    const { issues, manifest } = validateManifest(toManifest(extension));
    expect(issues).toEqual([]);
    const membership = manifest?.objects.membership;
    expect(membership?.archetype).toEqual({
      name: "held",
      fields: { holder: "person", of: "plan", until: "expires" },
    });
    expect(membership?.fields.person).toMatchObject({ label: "Member", readOnly: true });
    expect(membership?.indexes).toEqual([["person"], ["plan"]]);
    const status = membership?.fields.status;
    expect(status?.type === "select" && status.options).toEqual([
      { value: "active", label: "Active" },
      { value: "void", label: "Void" },
    ]);
    expect(extension.recordTabs?.planHolders?.view).toMatchObject({
      relation: "plan",
      columns: ["person", "status", "from", "expires"],
    });
  });

  it("needs the object's label for each part it leaves unlabelled", () => {
    expect(() =>
      pack(archetypes.held({ object: "club.membership", of: "club.plan" }), {
        fields: { holder: { label: "Member" } },
      }),
    ).toThrow(/leaves fields\.of, fields\.until unlabelled/);
  });

  it("refuses, by name, what the archetype set: a relation's target, a state", () => {
    const held = archetypes.held({ object: "club.membership", of: "club.plan" });
    let error: unknown;
    try {
      pack(held, {
        fields: { ...words, holder: { label: "Member", to: "organisation" } as never },
        states: { add: [{ value: "active", label: "Live" }] },
      });
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(ArchetypeAdoptError);
    expect((error as ArchetypeAdoptError).refused).toEqual([
      { kind: "field", name: "fields.holder.to" },
      { kind: "state", name: "states.active" },
    ]);
  });
});
