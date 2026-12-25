// The staged archetype (stage 89 step 2, ADR 1140) and what goes with an object (`adoptAlongside`):
// a pack made only from `archetypes.staged` is a valid manifest with a pipeline, a stage, the
// stages behaviour wired to the record's fields and the default-pipeline setting; a field map
// rewires the behaviour and the views; the set-up objects, views and record tabs only add.
import { describe, expect, it } from "vitest";
import {
  ArchetypeAdoptError,
  adopt,
  adoptAlongside,
  archetypes,
  defineArchetype,
  defineExtension,
  toManifest,
  validateManifest,
} from "../src/index.ts";

const options = {
  object: "works.order",
  noun: "work order",
  defaultPipeline: "Repairs",
  lostReasons: [{ value: "other", label: "Other" }],
  requirable: [{ value: "lostReason", label: "Lost reason" }],
};

function pack(staged: ReturnType<typeof archetypes.staged>, own = {}) {
  const setup = adoptAlongside(staged, {
    objects: {
      pipeline: { label: "Pipeline", plural: "Pipelines" },
      stage: { label: "Stage", plural: "Stages" },
    },
    views: { board: { key: "ordersBoard", label: "Board" }, mine: { key: "mine", label: "Mine" } },
  });
  return {
    setup,
    extension: defineExtension({
      id: "works",
      version: "1.0.0",
      contractVersion: 1,
      permissions: {},
      objects: {
        ...setup.objects,
        order: adopt(staged, {
          label: "Work order",
          plural: "Work orders",
          titleField: "title",
          fields: { title: { type: "text", label: "Title", required: true } },
          ...own,
        }),
      },
      views: setup.views,
      settings: setup.settings,
    }),
  };
}

describe("archetypes.staged", () => {
  it("makes a whole staged object, its pipeline and stage, its views and its setting", () => {
    const { extension, setup } = pack(archetypes.staged(options));
    const { issues, manifest } = validateManifest(toManifest(extension));
    expect(issues).toEqual([]);
    const order = manifest?.objects.order;
    expect(Object.keys(order?.fields ?? {})).toEqual([
      "pipeline",
      "stage",
      "status",
      "owner",
      "lostReason",
      "closedAt",
      "title",
    ]);
    expect(order?.archetype).toEqual({ name: "staged" });
    expect(order?.stages).toMatchObject({
      field: "stage",
      group: "pipeline",
      closedDate: "closedAt",
      status: "status",
      requiredByType: { lost: ["lostReason"] },
      defaultGroupSetting: "defaultPipeline",
    });
    expect(order?.fields.stage).toMatchObject({ type: "relation", to: "works.stage" });
    expect(order?.fields.status?.description).toBe(
      "Open, won or lost: the type of the work order's stage.",
    );
    expect(Object.keys(setup.objects)).toEqual(["pipeline", "stage"]);
    expect(setup.objects.stage?.fields.pipeline).toMatchObject({ to: "works.pipeline" });
    // A set-up object's words are the pack's, and only the archetype's object carries the mark.
    expect(archetypes.staged(options).alongside?.objects?.stage?.label).toBeUndefined();
    expect(setup.objects.pipeline?.archetype).toBeUndefined();
    // Only the views the pack named, under its keys; the open view was not taken.
    expect(Object.keys(setup.views)).toEqual(["ordersBoard", "mine"]);
    expect(setup.views.ordersBoard).toEqual({
      type: "board",
      object: "works.order",
      groupBy: "stage",
      label: "Board",
    });
    expect(setup.settings.defaultPipeline).toMatchObject({ type: "text", default: "Repairs" });
  });

  it("rewires the behaviour and the views through a field map, and marks it", () => {
    const { extension, setup } = pack(
      archetypes.staged({ ...options, fields: { stage: "phase", closedAt: "closedOn" } }),
    );
    const { issues, manifest } = validateManifest(toManifest(extension));
    expect(issues).toEqual([]);
    expect(manifest?.objects.order?.stages).toMatchObject({
      field: "phase",
      closedDate: "closedOn",
    });
    expect(manifest?.objects.order?.archetype).toEqual({
      name: "staged",
      fields: { stage: "phase", closedAt: "closedOn" },
    });
    expect(setup.views.ordersBoard?.groupBy).toBe("phase");
  });

  it("leaves out what a board has no use for, and says its own words", () => {
    const staged = archetypes.staged({
      object: "works.card",
      noun: "card",
      stageObject: "step",
      fields: { stage: "step" },
      words: {
        stage: "Step",
        status: [
          { value: "open", label: "Open" },
          { value: "won", label: "Done" },
          { value: "lost", label: "Dropped" },
        ],
      },
    });
    const setup = adoptAlongside(staged, {
      objects: {
        pipeline: { label: "Pipeline", plural: "Pipelines" },
        step: { label: "Step", plural: "Steps" },
      },
    });
    const extension = defineExtension({
      id: "works",
      version: "1.0.0",
      contractVersion: 1,
      permissions: {},
      objects: {
        ...setup.objects,
        card: adopt(staged, {
          label: "Card",
          plural: "Cards",
          titleField: "name",
          fields: { name: { type: "text", label: "Name", required: true } },
        }),
      },
      settings: setup.settings,
    });
    const { issues, manifest } = validateManifest(toManifest(extension));
    expect(issues).toEqual([]);
    const card = manifest?.objects.card;
    // No reason asked for, no default pipeline to fall back on, nothing a step requires.
    expect(card?.fields).not.toHaveProperty("lostReason");
    expect(card?.fields.pipeline).toMatchObject({ required: true });
    expect(card?.stages).toEqual({
      field: "step",
      stage: { type: "type", order: "position", group: "pipeline" },
      group: "pipeline",
      closedDate: "closedAt",
      status: "status",
    });
    expect(setup.settings).toEqual({});
    expect(Object.keys(setup.objects)).toEqual(["pipeline", "step"]);
    expect(setup.objects.step?.fields).not.toHaveProperty("requiredFields");
    expect(card?.fields.step).toMatchObject({ label: "Step", to: "works.step" });
    expect(card?.fields.status?.description).toBe(
      "Open, done or dropped: the type of the card's step.",
    );
    expect(card?.archetype).toEqual({ name: "staged", fields: { stage: "step" } });
  });

  it("refuses an object naming one of its stage settings again", () => {
    expect(() => pack(archetypes.staged(options), { stages: { closedDate: "title" } })).toThrow(
      ArchetypeAdoptError,
    );
  });

  it("needs the object's full name", () => {
    expect(() => archetypes.staged({ ...options, object: "order" })).toThrow("<pack>.<object>");
  });
});

describe("adoptAlongside", () => {
  const shaped = defineArchetype({
    name: "shaped",
    parts: ["kind"],
    build: (_: object, field) => ({ fields: { [field("kind")]: { type: "text", label: "Kind" } } }),
    alongside: (_: object, field) => ({
      objects: {
        kind: { titleField: "name", fields: { name: { type: "text", label: "Name" } } },
      },
      views: { all: { object: "x.thing", columns: [field("kind")] } },
      recordTabs: {
        onPerson: {
          label: "Things",
          on: "person",
          tab: "overview",
          view: { type: "table", object: "x.thing", relation: field("kind") },
        },
      },
    }),
  });

  const refusal = (run: () => unknown) => {
    try {
      run();
    } catch (error) {
      if (error instanceof ArchetypeAdoptError) return error.refused;
      throw error;
    }
    throw new Error("accepted");
  };

  it("adds to set-up objects, views and record tabs", () => {
    const taken = adoptAlongside(shaped({}), {
      objects: { kind: { label: "Kind", fields: { colour: { type: "text", label: "Colour" } } } },
      views: { all: { key: "allThings", label: "All", columns: ["name"] } },
      recordTabs: { onPerson: { key: "personThings", order: 30 } },
    });
    expect(Object.keys(taken.objects.kind?.fields ?? {})).toEqual(["name", "colour"]);
    expect(taken.views.allThings?.columns).toEqual(["kind", "name"]);
    expect(taken.recordTabs.personThings).toMatchObject({ label: "Things", order: 30 });
  });

  it("refuses, by name, a set-up object's field, a view's or a tab's part named again", () => {
    expect(
      refusal(() =>
        adoptAlongside(shaped({}), {
          objects: { kind: { fields: { name: { type: "text", label: "Title" } } } },
        }),
      ),
    ).toEqual([{ kind: "field", name: "objects.kind.fields.name" }]);
    expect(
      refusal(() =>
        adoptAlongside(shaped({}), {
          views: { all: { key: "all", object: "x.other" } },
          recordTabs: { onPerson: { key: "tab", tab: "bookings" } },
        }),
      ),
    ).toEqual([{ kind: "setting", name: "views.all.object" }]);
    expect(
      refusal(() =>
        adoptAlongside(shaped({}), { recordTabs: { onPerson: { key: "tab", tab: "bookings" } } }),
      ),
    ).toEqual([{ kind: "setting", name: "recordTabs.onPerson.tab" }]);
  });

  it("names a set-up object or view the archetype does not have", () => {
    expect(() => adoptAlongside(shaped({}), { objects: { stage: {} } })).toThrow(
      "no set-up object stage",
    );
    expect(() => adoptAlongside(shaped({}), { views: { board: { key: "b" } } })).toThrow(
      "no view board",
    );
  });
});
