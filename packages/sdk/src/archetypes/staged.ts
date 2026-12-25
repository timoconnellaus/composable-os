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
//
// Every record with the `stages` behaviour takes this archetype
// (products/test/staged-objects.test.ts), so there is one kind of board (ADR 1920). What some
// boards have no use for may be left out: why a record was lost, a default pipeline, what a stage
// requires. A pack that writes its own set-up objects (Pipelines' `step`) names the stage one.
import type { FieldSpecs, SelectOption, SettingSpec } from "../contract.ts";
import { type ArchetypeObject, defineArchetype } from "./adopt.ts";

export interface StagedOptions {
  /** The staged object's full name, `<pack>.<object>`: its set-up objects are `<pack>.pipeline`
   * and `<pack>.stage` (or `<pack>.<stageObject>`). */
  object: string;
  /** What one record is called in the descriptions: "deal", "job". */
  noun: string;
  /**
   * The default pipeline setting's default: a pipeline's name ("New business"). Left out, there is
   * no such setting and a record is always given its pipeline.
   */
  defaultPipeline?: string;
  /**
   * Why a record was lost: the lost reason's options, which a lost stage requires. Left out, a
   * record has no lost reason and a lost stage asks for none.
   */
  lostReasons?: readonly SelectOption[];
  /**
   * The record's fields a stage may require to enter it (the stage's required fields' options).
   * Left out, a stage requires nothing.
   */
  requirable?: readonly SelectOption[];
  /** The stage set-up object's name in the pack: `stage`, unless its own is called otherwise. */
  stageObject?: string;
  /** The words of a board that calls its parts something else (Pipelines: a step, done, dropped). */
  words?: Partial<StagedWords>;
}

/** What a staged record's parts are called on its screens. */
export interface StagedWords {
  stage: string;
  owner: string;
  closedAt: string;
  /** The three statuses, in this order: a stage's type, and the status of a record on it. */
  status: readonly [StatusOption<"open">, StatusOption<"won">, StatusOption<"lost">];
}

type StatusOption<Value extends string> = {
  value: Value;
  label: string;
  color?: Extract<SelectOption, { color?: unknown }>["color"];
};

const WORDS: StagedWords = {
  stage: "Stage",
  owner: "Owner",
  closedAt: "Closed",
  status: [
    { value: "open", label: "Open" },
    { value: "won", label: "Won", color: "green" },
    { value: "lost", label: "Lost", color: "red" },
  ],
};

const wordsOf = (o: StagedOptions): StagedWords => ({ ...WORDS, ...o.words });
/** A word inside a sentence: "stage", "won". */
const lower = (word: string) => word.toLowerCase();

const pack = (object: string) => {
  const dot = object.indexOf(".");
  if (dot < 1) throw new Error(`staged: \`object\` is "<pack>.<object>", not "${object}"`);
  return object.slice(0, dot);
};

export const staged = defineArchetype({
  name: "staged",
  parts: ["pipeline", "stage", "status", "owner", "lostReason", "closedAt"],
  optional: ["lostReason"],
  build: (o: StagedOptions, field) => {
    const id = pack(o.object);
    const words = wordsOf(o);
    const stage = lower(words.stage);
    const [open, won, lost] = words.status.map((s) => s.label) as [string, string, string];
    return {
      // The record's owner, which assignment rules set for records made without one (ADR 0246).
      owner: field("owner"),
      fields: {
        [field("pipeline")]: {
          type: "relation",
          label: "Pipeline",
          to: `${id}.pipeline`,
          ...(o.defaultPipeline === undefined
            ? { required: true }
            : { description: `Defaults to the Default pipeline setting (${o.defaultPipeline}).` }),
        },
        [field("stage")]: {
          type: "relation",
          label: words.stage,
          to: `${id}.${o.stageObject ?? "stage"}`,
          track: "timeline",
          description: `Defaults to the pipeline's first ${stage}.${
            o.requirable || o.lostReasons ? ` What a ${stage} requires applies on entering it.` : ""
          }`,
        },
        [field("status")]: {
          type: "select",
          label: "Status",
          readOnly: true,
          description: `${open}, ${lower(won)} or ${lower(lost)}: the type of the ${o.noun}'s ${stage}.`,
          options: [...words.status],
        },
        [field("owner")]: { type: "user", label: words.owner },
        ...(o.lostReasons
          ? {
              [field("lostReason")]: {
                type: "select" as const,
                label: "Lost reason",
                description: `Required to move a ${o.noun} to a ${lower(lost)} ${stage}.`,
                options: [...o.lostReasons],
              },
            }
          : {}),
        [field("closedAt")]: {
          type: "datetime",
          label: words.closedAt,
          readOnly: true,
          description: `Set when the ${o.noun} enters a ${lower(won)} or ${lower(lost)} ${stage}; cleared when it reopens.`,
        },
      },
      stages: {
        field: field("stage"),
        stage: {
          type: "type",
          order: "position",
          ...(o.requirable ? { requiredFields: "requiredFields" } : {}),
          group: "pipeline",
        },
        group: field("pipeline"),
        closedDate: field("closedAt"),
        status: field("status"),
        ...(o.lostReasons ? { requiredByType: { lost: [field("lostReason")] } } : {}),
        ...(o.defaultPipeline === undefined ? {} : { defaultGroupSetting: "defaultPipeline" }),
      },
      // Board columns, and the open records of a pipeline.
      indexes: [[field("stage")], [field("pipeline"), field("status")]],
    };
  },
  alongside: (o: StagedOptions, field) => {
    const id = pack(o.object);
    const words = wordsOf(o);
    const stage = lower(words.stage);
    const requiredFields: FieldSpecs = o.requirable
      ? {
          requiredFields: {
            type: "multiSelect",
            label: "Required to enter",
            description: `What a ${o.noun} must have to enter this ${stage}.`,
            options: [...o.requirable],
          },
        }
      : {};
    const stageObject: ArchetypeObject = {
      icon: "list-ordered",
      titleField: "name",
      byHand: { label: `New ${stage}`, fields: ["name", "pipeline", "type", "position"] },
      navigation: "settings",
      fields: {
        name: { type: "text", label: "Name", required: true },
        pipeline: { type: "relation", label: "Pipeline", to: `${id}.pipeline`, required: true },
        position: { type: "number", label: "Order", required: true },
        type: { type: "select", label: "Type", required: true, options: [...words.status] },
        ...requiredFields,
      },
      indexes: [["pipeline", "position"]],
    };
    const settings: Record<string, SettingSpec> = {};
    if (o.defaultPipeline !== undefined) {
      settings.defaultPipeline = {
        type: "text",
        label: "Default pipeline",
        description: `The pipeline (by name or id) a new ${o.noun} goes in when none is chosen.`,
        default: o.defaultPipeline,
      };
    }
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
        [o.stageObject ?? "stage"]: stageObject,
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
      settings,
    };
  },
});
