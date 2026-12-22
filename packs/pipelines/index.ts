// Pipelines (stage 103, ADR 1370): boards a business names itself. A pipeline has steps and
// endings in an order the business chooses; a card is one person on one pipeline, moved by hand,
// by a booking or by a check-in; a source says how a person arrived and where they start. The
// `stages` behaviour (ADR 0100) keeps a card's status and closed date and posts every move on
// the card and the person, for every actor.
//
// What a step sends is not here: a step's follow-ups are the host's (`followUp.*`), saved by a
// person and sent by the host; this pack only says which card reached which step.
import { defineExtension } from "@composable-os/sdk";
import { pipelineAutomations } from "./automations.ts";
import { MOVES_ON, SOURCE_SEEDS } from "./starters.ts";
import { pipelineTools } from "./tools.ts";

const STEP_TYPES = [
  { value: "open", label: "Step" },
  { value: "won", label: "Done", color: "green" },
  { value: "lost", label: "Dropped" },
];

const CARD_STATUS = [
  { value: "open", label: "Open" },
  { value: "won", label: "Done", color: "green" },
  { value: "lost", label: "Dropped" },
];

export const CONTACT_KINDS = [
  { value: "call", label: "Call" },
  { value: "text", label: "Text" },
  { value: "email", label: "Email" },
  { value: "message", label: "Message" },
] as const;

export default defineExtension({
  id: "pipelines",
  version: "0.1.0",
  contractVersion: 1,
  tier: "general",
  label: "Pipelines",
  description:
    "Boards a business names itself: steps in its own order, a card for each person that moves " +
    "by hand, by a booking or by a check-in, and the sources people arrive from.",
  permissions: {
    read: ["person"],
    write: ["person", "task"],
    operations: [
      "activity.log",
      "activity.listForRecord",
      // The host's follow-ups: which card reached which step, and each card's next one. What a
      // step sends is a person's words, saved and sent by the host (ADR 1370).
      "followUp.start",
      "followUp.stop",
      "followUp.forGroups",
    ],
    modules: ["ops", "log"],
  },
  objects: {
    pipeline: {
      label: "Pipeline",
      plural: "Pipelines",
      icon: "kanban",
      titleField: "name",
      navigation: "settings",
      place: { key: "people" },
      description:
        "A board: steps in order that a person's card moves through, and where a card ends.",
      fields: {
        name: { type: "text", label: "Name", required: true },
        position: { type: "number", label: "Order", min: 0, step: 1 },
        newCardsGoTo: {
          type: "user",
          label: "New cards go to",
          description: "Who looks after a new card. Empty: whoever adds it, or no one.",
        },
      },
      indexes: [["position"]],
    },
    step: {
      label: "Step",
      plural: "Steps",
      icon: "list-ordered",
      titleField: "name",
      navigation: "settings",
      place: { key: "people" },
      description:
        "One column of a pipeline: a step a card sits on, or an ending that closes it. It says " +
        "what moves a card here and after how many days without contact a card is quiet.",
      fields: {
        name: { type: "text", label: "Name", required: true },
        pipeline: {
          type: "relation",
          label: "Pipeline",
          to: "pipelines.pipeline",
          required: true,
        },
        position: { type: "number", label: "Order", required: true, min: 0, step: 1 },
        type: {
          type: "select",
          label: "Kind",
          required: true,
          default: "open",
          options: STEP_TYPES,
          description: "A step, or an ending: Done when it ended well, Dropped when it did not.",
        },
        movesOn: {
          type: "select",
          label: "A card moves here",
          default: "hand",
          options: [...MOVES_ON],
        },
        quietDays: {
          type: "number",
          label: "Quiet after (days)",
          min: 0,
          max: 14,
          step: 1,
          description:
            "A card here with no contact by staff and no reply for this many days is marked quiet. 0 or empty: never.",
        },
      },
      indexes: [["pipeline", "position"]],
    },
    card: {
      label: "Card",
      plural: "Cards",
      icon: "square-user",
      titleField: "name",
      titleDefault: { from: ["person"] },
      description:
        "One person on one pipeline: the step they are on, who looks after them and the last " +
        "note. A person has one card on a pipeline; a card that ended and is moved back to a " +
        "step is open again.",
      owner: "owner",
      fields: {
        name: {
          type: "text",
          label: "Name",
          required: true,
          description: "Left blank, the person's name.",
        },
        person: { type: "relation", label: "Person", to: "person", required: true },
        pipeline: {
          type: "relation",
          label: "Pipeline",
          to: "pipelines.pipeline",
          required: true,
        },
        step: {
          type: "relation",
          label: "Step",
          to: "pipelines.step",
          track: "timeline",
          description: "Defaults to the pipeline's first step.",
        },
        status: {
          type: "select",
          label: "Status",
          readOnly: true,
          options: CARD_STATUS,
          description: "Open while on a step; Done or Dropped once it ends.",
        },
        owner: { type: "user", label: "Looked after by" },
        source: { type: "relation", label: "Source", to: "pipelines.source" },
        note: { type: "longText", label: "Last note" },
        closedAt: { type: "datetime", label: "Ended", readOnly: true },
        stepSince: {
          type: "datetime",
          label: "On this step since",
          description: "When the card reached its step.",
        },
        movedBy: {
          type: "select",
          label: "Moved by",
          options: [...MOVES_ON],
          description: "What moved the card to its step: a person, or a booking or check-in.",
        },
        movedWhy: {
          type: "text",
          label: "How it moved",
          description: "What happened, in words: “Booked a free trial class”.",
        },
        lastContactAt: {
          type: "datetime",
          label: "Last contact by staff",
          description: "The last call, email or message a staff member logged.",
        },
        lastContactKind: { type: "select", label: "Last contact", options: [...CONTACT_KINDS] },
        round: {
          type: "number",
          label: "Round",
          internal: true,
          min: 1,
          step: 1,
          description: "Goes up each time a card that ended is opened again.",
        },
        followedStep: {
          type: "text",
          label: "Follow-ups started for",
          internal: true,
          description: "The step and round whose follow-ups were last lined up.",
        },
      },
      stages: {
        field: "step",
        stage: { type: "type", order: "position", group: "pipeline" },
        group: "pipeline",
        closedDate: "closedAt",
        status: "status",
      },
      // One card per person per pipeline, the database's rule (ADR 0502).
      unique: [{ fields: ["person", "pipeline"] }],
      timelineLinks: ["person"],
      indexes: [["step"], ["pipeline", "status"], ["person"], ["owner", "status"]],
    },
    source: {
      label: "Source",
      plural: "Sources",
      icon: "signpost",
      titleField: "name",
      navigation: "settings",
      place: { key: "people" },
      description:
        "How a person arrived (a website form, a walk-in, a phone call) and the step a new " +
        "person from it starts on.",
      fields: {
        name: { type: "text", label: "Name", required: true },
        how: {
          type: "select",
          label: "How people arrive",
          required: true,
          default: "staff",
          options: [
            { value: "staff", label: "Added by staff" },
            { value: "itself", label: "Arrives by itself" },
          ],
        },
        start: {
          type: "relation",
          label: "New people start on",
          to: "pipelines.step",
          description: "Empty: not on a pipeline.",
        },
        position: { type: "number", label: "Order", min: 0, step: 1 },
      },
      unique: [{ fields: ["name"] }],
      seed: SOURCE_SEEDS,
      indexes: [["position"]],
    },
  },
  // How a person arrived: every source they came by (a merge keeps both).
  fields: {
    person: {
      sources: {
        type: "relation",
        label: "Source",
        to: "pipelines.source",
        many: true,
        description: "How this person arrived.",
      },
    },
  },
  recordTabs: {
    personCards: {
      label: "Pipelines",
      on: "person",
      tab: "overview",
      view: {
        type: "table",
        object: "pipelines.card",
        relation: "person",
        columns: ["pipeline", "step", "owner", "stepSince", "note"],
        sort: { field: "stepSince", direction: "desc" },
      },
      order: 30,
    },
  },
  screens: {
    // A pipeline's board: every card on its step, opened to its person (stage 103 step 4).
    board: {
      label: "Pipelines",
      block: "pipelines-board",
      export: "PipelinesBoard",
      width: "wide",
      place: { key: "people", order: 10 },
      opens: ["board", "cardMove"],
    },
    // Reached from a board (no place of their own): a pipeline's set-up, the sources and how
    // messages go out; and what is lined up, sent and not sent (stage 103 step 5).
    setup: {
      label: "Pipeline settings",
      block: "pipelines-setup",
      export: "PipelinesSetup",
      width: "standard",
      opens: ["pipelines", "pipelineSave"],
    },
    followUps: {
      label: "Follow-ups",
      block: "pipelines-setup",
      export: "FollowUpsLog",
      width: "wide",
      opens: ["board", "cardMove"],
    },
  },
  tools: pipelineTools,
  automations: pipelineAutomations,
});
