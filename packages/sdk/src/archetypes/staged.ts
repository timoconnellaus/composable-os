// The staged archetype (stage 89 step 2, ADR 1140): a record moving through pipelines of stages an
// admin edits, as a deal or a job does. It gives the record its stage, pipeline, read-only status
// and closed date, lost reason and owner, wired to the `stages` behaviour (ADR 0100) with a lost
// stage needing the lost reason and a default-pipeline setting; with it, in the pack, the set-up
// objects `pipeline` and `stage`, that setting, and three views a pack may take (a board by stage,
// the open records, the owner's own open ones). No seeds: a pipeline's stages are the product's
// setup (stage 91), or the pack's until that moves them.
//
//   const staged = archetypes.staged({ object: "jobs.job", noun: "job", defaultPipeline: "Trades",
//     lostReasons: [...], requirable: [...] });
//   const setup = adoptAlongside(staged, { objects: { stage: { label: "Job stage", … } }, … });
//   objects: { ...setup.objects, job: adopt(staged, { label: "Job", … }) }
import type { SelectOption } from "../contract.ts";
import { defineArchetype } from "./adopt.ts";

export interface StagedOptions {
  /** The staged object's full name, `<pack>.<object>`: its set-up objects are `<pack>.pipeline`
   * and `<pack>.stage`. */
  object: string;
  /** What one record is called in the descriptions: "deal", "job". */
  noun: string;
  /** The default pipeline setting's default: a pipeline's name ("New business"). */
  defaultPipeline: string;
  /** Why a record was lost: the lost reason's options, which a lost stage requires. */
  lostReasons: readonly SelectOption[];
  /** The record's fields a stage may require to enter it (the stage's required fields' options). */
  requirable: readonly SelectOption[];
}

const STATUS = [
  { value: "open", label: "Open" },
  { value: "won", label: "Won", color: "green" },
  { value: "lost", label: "Lost", color: "red" },
] as const;

const pack = (object: string) => {
  const dot = object.indexOf(".");
  if (dot < 1) throw new Error(`staged: \`object\` is "<pack>.<object>", not "${object}"`);
  return object.slice(0, dot);
};

export const staged = defineArchetype({
  name: "staged",
  parts: ["pipeline", "stage", "status", "owner", "lostReason", "closedAt"],
  build: (o: StagedOptions, field) => {
    const id = pack(o.object);
    return {
      // The record's owner, which assignment rules set for records made without one (ADR 0246).
      owner: field("owner"),
      fields: {
        [field("pipeline")]: {
          type: "relation",
          label: "Pipeline",
          to: `${id}.pipeline`,
          description: `Defaults to the Default pipeline setting (${o.defaultPipeline}).`,
        },
        [field("stage")]: {
          type: "relation",
          label: "Stage",
          to: `${id}.stage`,
          track: "timeline",
          description:
            "Defaults to the pipeline's first stage. What a stage requires applies on entering it.",
        },
        [field("status")]: {
          type: "select",
          label: "Status",
          readOnly: true,
          description: `Open, won or lost: the type of the ${o.noun}'s stage.`,
          options: [...STATUS],
        },
        [field("owner")]: { type: "user", label: "Owner" },
        [field("lostReason")]: {
          type: "select",
          label: "Lost reason",
          description: `Required to move a ${o.noun} to a lost stage.`,
          options: [...o.lostReasons],
        },
        [field("closedAt")]: {
          type: "datetime",
          label: "Closed",
          readOnly: true,
          description: `Set when the ${o.noun} enters a won or lost stage; cleared when it reopens.`,
        },
      },
      stages: {
        field: field("stage"),
        stage: {
          type: "type",
          order: "position",
          requiredFields: "requiredFields",
          group: "pipeline",
        },
        group: field("pipeline"),
        closedDate: field("closedAt"),
        status: field("status"),
        requiredByType: { lost: [field("lostReason")] },
        defaultGroupSetting: "defaultPipeline",
      },
      // Board columns, and the open records of a pipeline.
      indexes: [[field("stage")], [field("pipeline"), field("status")]],
    };
  },
  alongside: (o: StagedOptions, field) => {
    const id = pack(o.object);
    const open = { field: field("status"), op: "eq" as const, value: "open" };
    return {
      objects: {
        pipeline: {
          icon: "kanban",
          titleField: "name",
          // Made by hand in the admin (ADR 1050): the New button's words and what it asks.
          byHand: { label: "New pipeline", fields: ["name"] },
          navigation: "settings",
          fields: {
            name: { type: "text", label: "Name", required: true },
            position: { type: "number", label: "Order" },
            description: { type: "longText", label: "Description" },
          },
          indexes: [["position"]],
        },
        stage: {
          icon: "list-ordered",
          titleField: "name",
          byHand: { label: "New stage", fields: ["name", "pipeline", "type", "position"] },
          navigation: "settings",
          fields: {
            name: { type: "text", label: "Name", required: true },
            pipeline: { type: "relation", label: "Pipeline", to: `${id}.pipeline`, required: true },
            position: { type: "number", label: "Order", required: true },
            type: { type: "select", label: "Type", required: true, options: [...STATUS] },
            requiredFields: {
              type: "multiSelect",
              label: "Required to enter",
              description: `What a ${o.noun} must have to enter this stage.`,
              options: [...o.requirable],
            },
          },
          indexes: [["pipeline", "position"]],
        },
      },
      views: {
        board: { type: "board", object: o.object, groupBy: field("stage") },
        open: { object: o.object, filter: open },
        mine: {
          object: o.object,
          filter: {
            and: [open, { field: field("owner"), op: "eq", value: { $relative: "me" } }],
          },
        },
      },
      settings: {
        defaultPipeline: {
          type: "text",
          label: "Default pipeline",
          description: `The pipeline (by name or id) a new ${o.noun} goes in when none is chosen.`,
          default: o.defaultPipeline,
        },
      },
    };
  },
});
