// What a pipeline is built from (stage 103, ADR 1370 as amended 2026-12-22). Nothing here is one
// kind of business's: what moves a card, the templates a business may start a pipeline from and
// the sources people arrive by are records, made by a product's setup or by the business itself
// and changed by the business as it likes. A template is a suggestion: the business names and
// orders every step itself, and may start blank. A template's step may carry the follow-ups the
// screen offers to save with it (the host keeps a step's follow-ups, saved by a person).
import type { DocumentSchema } from "@composable-os/sdk";

/** Days a card may sit on a step with no contact before it is quiet. 0 is never. */
export const QUIET_DAYS = [0, 1, 2, 3, 5, 7, 14] as const;

/** When a follow-up is due, in minutes from the card reaching the step. */
export const FOLLOW_UP_AFTER = [
  { minutes: 0, label: "At once" },
  { minutes: 60, label: "After 1 hour" },
  { minutes: 120, label: "After 2 hours" },
  { minutes: 1440, label: "After 1 day" },
  { minutes: 2880, label: "After 2 days" },
  { minutes: 4320, label: "After 3 days" },
  { minutes: 7200, label: "After 5 days" },
  { minutes: 10080, label: "After 1 week" },
  { minutes: 20160, label: "After 2 weeks" },
  { minutes: 30240, label: "After 3 weeks" },
  { minutes: 43200, label: "After 30 days" },
  { minutes: 64800, label: "After 45 days" },
  { minutes: 86400, label: "After 60 days" },
  { minutes: 129600, label: "After 90 days" },
] as const;

/** A follow-up a template offers with a step. */
export interface TemplateFollowUp {
  after: number;
  kind: "text" | "task";
  words: string;
}

export interface TemplateStep {
  name: string;
  /** The key of what moves a card here (a `pipelines.move`'s `key`); left out, by hand. */
  move?: string;
  quietDays?: number;
  followUps?: readonly TemplateFollowUp[];
  /**
   * The template's suggestion that this step's texts are about the person's own enquiry, quote
   * or job, not offers. Only a person makes it so: the screen asks before it saves.
   */
  ownMatter?: boolean;
}

export interface TemplateEnding {
  name: string;
  move?: string;
  /** `won`: it ended well (shown as Done). `lost`: it did not (Dropped). */
  type: "won" | "lost";
}

/** What a template holds: the steps in order, then where a card ends. */
export interface TemplateOutline {
  /** `record`: a card for each record its first step waits for (a quote). Left out, each person. */
  oneCardFor?: "person" | "record";
  steps: readonly TemplateStep[];
  ends: readonly TemplateEnding[];
}

const NAME = { type: "text", max: 100, min: 1 } as const;
const MOVE = { type: "text", max: 40, optional: true } as const;

/** A template's outline, as its record keeps it (`pipelines.template.outline`). */
export const TEMPLATE_SCHEMA: DocumentSchema = {
  root: {
    type: "object",
    fields: {
      oneCardFor: { type: "choice", options: ["person", "record"], optional: true },
      steps: {
        type: "array",
        min: 1,
        max: 12,
        of: {
          type: "object",
          fields: {
            name: NAME,
            move: MOVE,
            quietDays: { type: "number", integer: true, min: 0, max: 14, optional: true },
            ownMatter: { type: "boolean", optional: true },
            followUps: {
              type: "array",
              max: 8,
              optional: true,
              of: {
                type: "object",
                fields: {
                  after: { type: "number", integer: true, min: 0, max: 129_600 },
                  kind: { type: "choice", options: ["text", "task"] },
                  words: { type: "text", max: 600, min: 1, multiline: true },
                },
              },
            },
          },
        },
      },
      ends: {
        type: "array",
        min: 1,
        max: 6,
        of: {
          type: "object",
          fields: { name: NAME, move: MOVE, type: { type: "choice", options: ["won", "lost"] } },
        },
      },
    },
  },
};

/** The signals that move a card, as a move's record keeps them (`pipelines.move.signals`). */
export const SIGNALS_SCHEMA: DocumentSchema = {
  root: {
    type: "object",
    fields: {
      items: { type: "array", min: 1, max: 12, of: { type: "text", max: 80, min: 3 } },
    },
  },
};

/** A signal's id: `<pack>.<name>`, as the pack that declares it names it. */
export const SIGNAL_ID = /^[a-z][a-z0-9]*\.[a-z][a-zA-Z0-9]{0,39}$/;

/** The key the host keeps a step's follow-ups under (`core_follow_up_plan.key`). */
export const stepPlanKey = (stepId: string) => `pipelines.step:${stepId}`;
/** The key a card's follow-ups are grouped by: a card reopened after it ended is a new round. */
export const cardGroupKey = (cardId: string, round: number) =>
  `pipelines.card:${cardId}:${Math.max(1, Math.floor(round) || 1)}`;
