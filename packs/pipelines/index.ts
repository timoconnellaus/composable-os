// Pipelines (stage 103, ADR 1370): boards a business names itself. A pipeline has steps and
// endings in an order the business chooses; a card is one person on one pipeline, moved by hand
// or by something another pack says happened to the person (its journey signals: a booking, a
// quote accepted); a source says how a person arrived and where they start. Nothing here is one
// kind of business's: what moves a card, the templates and the sources are records, made by a
// product's setup or by the business, and the business changes them as it likes. The
// `stages` behaviour (ADR 0100) keeps a card's status and closed date and posts every move on
// the card and the person, for every actor.
//
// What a step sends is not here: a step's follow-ups are the host's (`followUp.*`), saved by a
// person and sent by the host; this pack only says which card reached which step.
import { adopt, archetypes, defineExtension } from "@composable-os/sdk";
import { pipelineAutomations } from "./automations.ts";
import { SIGNALS_SCHEMA, TEMPLATE_SCHEMA } from "./starters.ts";
import { pipelineTools } from "./tools.ts";

const STEP_TYPES = [
  { value: "open", label: "Step" },
  { value: "won", label: "Done", color: "green" },
  { value: "lost", label: "Dropped" },
];

/**
 * A card moves through its pipeline's steps as a deal and a job do (the staged archetype, ADR
 * 1920). It may be dropped with no reason given and is always on a pipeline someone chose. The
 * pipeline and the step are this pack's own: they also say what moves a card and when it is quiet.
 */
const staged = archetypes.staged({
  object: "pipelines.card",
  noun: "card",
  stageObject: "step",
  fields: { stage: "step" },
  words: {
    stage: "Step",
    owner: "Looked after by",
    closedAt: "Ended",
    status: [
      { value: "open", label: "Open" },
      { value: "won", label: "Done", color: "green" },
      { value: "lost", label: "Dropped" },
    ],
  },
});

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
    "by hand or when something another pack names happens to them, and the sources people " +
    "arrive from.",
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
      // What installed packs say can happen to a person: what a card may move on.
      "journey.signals",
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
        oneCardFor: {
          type: "select",
          label: "One card for",
          default: "person",
          options: [
            { value: "person", label: "Each person" },
            { value: "record", label: "Each record" },
          ],
          description:
            "Each person: one card however often something happens to them. Each record: a card " +
            "for every quote (or whatever its first step waits for), so one person may have " +
            "several. Such cards are added by themselves, never by hand.",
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
          type: "relation",
          label: "A card moves here",
          to: "pipelines.move",
          description: "What moves a card to this step by itself. Empty: when someone moves it.",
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
    card: adopt(staged, {
      label: "Card",
      plural: "Cards",
      icon: "square-user",
      titleField: "name",
      titleDefault: { from: ["person"] },
      live: ["pipeline"],
      description:
        "One person on one pipeline: the step they are on, who looks after them and the last " +
        "note. A person has one card on a pipeline, or one for each record where the pipeline " +
        "says so; a card that ended and is moved back to a step is open again.",
      fields: {
        name: {
          type: "text",
          label: "Name",
          required: true,
          description: "Left blank, the person's name.",
        },
        person: { type: "relation", label: "Person", to: "person", required: true },
        source: { type: "relation", label: "Source", to: "pipelines.source" },
        note: { type: "longText", label: "Last note" },
        aboutObject: {
          type: "text",
          label: "About (kind)",
          internal: true,
          description: "The kind of record that last moved the card by itself.",
        },
        aboutId: {
          type: "text",
          label: "About",
          internal: true,
          description: "The record that last moved the card by itself.",
        },
        recordKey: {
          type: "text",
          label: "Card for",
          internal: true,
          description: "The one record this card is for, on a pipeline with a card for each.",
        },
        stepSince: {
          type: "datetime",
          label: "On this step since",
          description: "When the card reached its step.",
        },
        movedBy: {
          type: "select",
          label: "Moved by",
          options: [
            { value: "hand", label: "A person" },
            { value: "itself", label: "By itself" },
          ],
          description: "What moved the card to its step: a person, or something that happened.",
        },
        movedWhy: {
          type: "text",
          label: "How it moved",
          description: "What happened, in words: “Quote accepted”.",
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
          description:
            "Goes up each time a card that ended is opened again, or its record is replaced.",
        },
        followedStep: {
          type: "text",
          label: "Follow-ups started for",
          internal: true,
          description: "The step and round whose follow-ups were last lined up.",
        },
      },
      order: [
        "name",
        "person",
        "pipeline",
        "step",
        "status",
        "owner",
        "source",
        "note",
        "aboutObject",
        "aboutId",
        "recordKey",
        "closedAt",
        "stepSince",
        "movedBy",
        "movedWhy",
        "lastContactAt",
        "lastContactKind",
        "round",
        "followedStep",
      ],
      // One card per person per pipeline, or per record where the pipeline has a card for each:
      // the database's rules (ADR 0502).
      unique: [
        { fields: ["person", "pipeline"], whenEmpty: "recordKey" },
        { fields: ["pipeline", "recordKey"] },
      ],
      timelineLinks: ["person"],
      indexes: [["person"], ["owner", "status"]],
    }),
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
      indexes: [["position"]],
    },
    move: {
      label: "What moves a card",
      plural: "What moves a card",
      icon: "zap",
      titleField: "name",
      navigation: "settings",
      place: { key: "people" },
      description:
        "Something that moves a card to a step by itself, in the business's words (“when they " +
        "accept a quote”), and the things installed packs say happen to a person that count as it.",
      fields: {
        name: { type: "text", label: "Name", required: true },
        key: {
          type: "text",
          label: "Key",
          internal: true,
          description: "What a template names it by.",
        },
        signals: {
          type: "document",
          label: "When",
          schema: SIGNALS_SCHEMA,
          required: true,
          description: "The signals (<pack>.<name>) that count, any one of them.",
        },
        position: { type: "number", label: "Order", min: 0, step: 1 },
      },
      indexes: [["position"]],
    },
    template: {
      label: "Pipeline template",
      plural: "Pipeline templates",
      icon: "copy",
      titleField: "name",
      navigation: "settings",
      place: { key: "people" },
      description:
        "A pipeline to start from: its steps and endings, what moves a card to each, and the " +
        "follow-ups offered with a step. Starting from one copies it; the copy is the business's.",
      fields: {
        name: { type: "text", label: "Name", required: true },
        outline: {
          type: "document",
          label: "Steps",
          schema: TEMPLATE_SCHEMA,
          required: true,
        },
        position: { type: "number", label: "Order", min: 0, step: 1 },
      },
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
    // A pipeline's board: every card on its step, opened to its person (stage 103 step 4). It is
    // a card's own page too: a link to a card opens its board with the card open (ADR 1260).
    board: {
      label: "Pipelines",
      block: "pipelines-board",
      export: "PipelinesBoard",
      width: "wide",
      skeleton: "board",
      place: { key: "people", order: 10 },
      opens: ["board", "cardMove"],
      writes: ["pipelines.card"],
      page: { object: "pipelines.card" },
      // A card's next class and what its person asked, where those packs are (ADR 1385).
      usesIfInstalled: ["bookings", "forms"],
    },
    // Reached from a board (no place of their own): a pipeline's set-up, the sources and how
    // messages go out; and what is lined up, sent and not sent (stage 103 step 5).
    setup: {
      label: "Pipeline settings",
      block: "pipelines-setup",
      export: "PipelinesSetup",
      width: "standard",
      skeleton: "list",
      opens: ["pipelines", "pipelineSave"],
    },
    followUps: {
      label: "Follow-ups",
      block: "pipelines-setup",
      export: "FollowUpsLog",
      width: "wide",
      skeleton: "table",
      opens: ["board", "cardMove"],
    },
    // One text written once for the people on a pipeline (stage 103 step 7). The host decides
    // who it may go to; sending is a person's with `texts:send`.
    campaigns: {
      label: "Campaigns",
      block: "pipelines-campaigns",
      export: "PipelinesCampaigns",
      width: "wide",
      skeleton: "table",
      place: { key: "people", order: 20 },
      opens: ["pipelines", "audience"],
    },
  },
  tools: pipelineTools,
  automations: pipelineAutomations,
});
