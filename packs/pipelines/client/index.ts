// The Pipelines pack's headless entry (stage 103, ADR 1370): hooks over the typed client, no
// markup. Its own operations are typed from the pack's tools; the host's follow-up operations it
// reads and presses are typed here as the host answers them.
//
// It holds no rules. Which step a card may move to, whether a text may go and what a follow-up
// waits for are the host's; this reads, sends what a person pressed and words what came back.
import type { ClientHolding, PackClient, UseMutation, UseQuery } from "@composable-os/client";
import {
  fillTextDetails,
  formatDay,
  formatDayTime,
  formatMinor,
  packHooks,
} from "@composable-os/client";
import type { z } from "@composable-os/sdk";
import { FOLLOW_UP_AFTER } from "../starters.ts";
import type {
  audience,
  board,
  card,
  cardAdd,
  cardMove,
  cardsAbout,
  cardUpdate,
  contactLog,
  moveRemove,
  moveSave,
  moves,
  pipelineSave,
  pipelines,
  sourceSave,
  sources,
  stepRemove,
  templates,
} from "../tools.ts";
import { PIPELINES_WORDS, type PipelinesWords } from "../words.ts";

export { FOLLOW_UP_AFTER, QUIET_DAYS, stepPlanKey } from "../starters.ts";
export { PIPELINES_WORDS, type PipelinesWords, pipelinesWords } from "../words.ts";
export * from "./card.ts";

type Tool<T extends { input: z.ZodType; output: z.ZodType }, K extends "query" | "mutation"> = {
  kind: K;
  input: z.input<T["input"]>;
  output: z.output<T["output"]>;
};

/** One thing a step does after a wait: a text, or a task for staff. */
export interface FollowUpItem {
  id: string;
  /** Minutes after the card arrives. */
  after: number;
  kind: "text" | "task";
  words: string;
  assigneeId?: string | null;
}

export interface FollowUpPlan {
  key: string;
  items: FollowUpItem[];
  stopOnReply: boolean;
  /** False: a person said this step's texts are about the person's own matter, not offers. */
  marketing: boolean;
  updatedAt: string | null;
}

/** A follow-up lined up for a card, sent, or not sent with why. */
export interface FollowUp {
  id: string;
  kind: "text" | "task";
  words: string;
  personId: string;
  personName: string;
  /** What `{first name}` is filled with when it goes. */
  firstName: string | null;
  label: string | null;
  about: string | null;
  group: string;
  record: { object: string; id: string } | null;
  dueAt: string;
  waitUntil: string | null;
  status: "due" | "held" | "sending" | "sent" | "done" | "not_sent";
  held: boolean;
  reason: string | null;
  why: string | null;
  /** One stopped by their no to offers: where that no came from, in words. */
  from: string | null;
  settledAt: string | null;
}

export interface FollowUpSettings {
  sendOnOwn: boolean;
  weekLimit: number;
  termsCount: boolean;
  /** The line in the business's terms that says so. */
  termsLine: string;
}

/** Something an installed pack says happens to a person (`journey.signals`). */
export interface Signal {
  id: string;
  label: string;
  description: string | null;
  /** The pack's name. */
  pack: string;
  /** What a message about its record may hold, written `{like this}`, and its heading. */
  blanks: { key: string; group: string }[];
}

/** A person's answer to offers by text, as the register holds it. */
export interface OffersAnswer {
  personId: string;
  /** Null: nobody has asked, which counts as no. */
  answer: "yes" | "no" | null;
  how: string | null;
  /** Where it came from, in words. */
  from: string | null;
  at: string | null;
  wording: string | null;
  /** Their number asked for no texts at all. */
  stopped: boolean;
}

/** One person a campaign names, as the host answers for them before anything is sent. */
export interface CampaignChecked {
  personId: string;
  name: string;
  goes: boolean;
  reason: string | null;
  /** Why they are left out, in words. */
  why: string | null;
  /** The text as they would get it. */
  text: string | null;
  texts: number;
  lastTextAt: string | null;
  /** A text in the last two days: they replied last, or the business texted last. */
  recent: "replied" | "texted" | null;
}

/** A campaign that was sent. */
export interface CampaignSummary {
  id: string;
  name: string;
  words: string;
  sentAt: string;
  sentBy: string | null;
  sent: number;
  /** Still going: sent over the next minutes. */
  pending: number;
  leftOut: number;
  failed: number;
}

export interface CampaignDetail extends CampaignSummary {
  replied: number;
  /** Asked for no texts after it. */
  stopped: number;
  people: {
    personId: string;
    name: string;
    outcome: "pending" | "sent" | "left_out" | "failed";
    reason: string | null;
    why: string | null;
    replied: boolean;
  }[];
}

interface CampaignInput {
  words: string;
  people: string[];
  leaveOut?: string[];
}

/** What a record is called and where it stands. */
export interface RecordFacts {
  object: string;
  id: string;
  /** What the object is called: "Job", "Quote". */
  label: string;
  title: string | null;
  state: { value: string; label: string } | null;
  /** What people call it by: "J-1884". */
  number: string | null;
  /** Its next appointment and who goes; `label` is what it is ("Visit"). */
  next: { label: string; startsAt: string; zone: string | null; who: string[] } | null;
}

/** The few facts a card says about the record that put it there (`record.brief`). */
export interface RecordBrief extends RecordFacts {
  /** A quote's or an invoice's total with tax, in the currency's smallest unit. */
  total: number | null;
  currency: string | null;
  /** The tax in that total by name ("GST"); null for none. */
  tax: string | null;
  sentAt: string | null;
  acceptedAt: string | null;
  validUntil: string | null;
  dueOn: string | null;
  /** What it is for: the job a quote prices, the last job of work that is due (`as`). */
  about:
    | (RecordFacts & {
        as: string | null;
        paid: { total: number; currency: string; at: string | null } | null;
      })
    | null;
}

export interface StaffUser {
  id: string;
  name?: string | null;
}

/** The operations this entry calls, as the generated client types them. */
export type PipelinesOperations = {
  "x.pipelines.pipelines": Tool<typeof pipelines, "query">;
  "x.pipelines.board": Tool<typeof board, "query">;
  "x.pipelines.card": Tool<typeof card, "query">;
  "x.pipelines.cardsAbout": Tool<typeof cardsAbout, "query">;
  "x.pipelines.sources": Tool<typeof sources, "query">;
  "x.pipelines.cardAdd": Tool<typeof cardAdd, "mutation">;
  "x.pipelines.cardMove": Tool<typeof cardMove, "mutation">;
  "x.pipelines.cardUpdate": Tool<typeof cardUpdate, "mutation">;
  "x.pipelines.contactLog": Tool<typeof contactLog, "mutation">;
  "x.pipelines.pipelineSave": Tool<typeof pipelineSave, "mutation">;
  "x.pipelines.sourceSave": Tool<typeof sourceSave, "mutation">;
  "x.pipelines.moves": Tool<typeof moves, "query">;
  "x.pipelines.moveSave": Tool<typeof moveSave, "mutation">;
  "x.pipelines.moveRemove": Tool<typeof moveRemove, "mutation">;
  "x.pipelines.stepRemove": Tool<typeof stepRemove, "mutation">;
  "x.pipelines.templates": Tool<typeof templates, "query">;
  "x.pipelines.audience": Tool<typeof audience, "query">;
  "campaign.check": {
    kind: "query";
    input: CampaignInput;
    output: { people: CampaignChecked[]; goesTo: number; texts: number; quietUntil: string | null };
  };
  "campaign.send": {
    kind: "mutation";
    input: CampaignInput & { name: string };
    output: { id: string; sent: number; pending: number; leftOut: number; failed: number };
  };
  "campaign.list": {
    kind: "query";
    input: Record<string, never>;
    output: { items: CampaignSummary[] };
  };
  "campaign.get": { kind: "query"; input: { id: string }; output: CampaignDetail };
  "journey.signals": {
    kind: "query";
    input: Record<string, never>;
    output: { items: Signal[] };
  };
  "user.list": {
    kind: "query";
    input: { fields?: string[]; limit?: number };
    output: { items: StaffUser[]; nextCursor: string | null };
  };
  "record.brief": {
    kind: "query";
    input: { records: { object: string; id: string }[] };
    output: { items: RecordBrief[] };
  };
  "contact.offers": {
    kind: "query";
    input: { personIds: string[]; stops?: boolean };
    output: { items: OffersAnswer[] };
  };
  "person.contact.record": {
    kind: "mutation";
    input: {
      personId: string;
      choices: { scope: "news_and_offers"; channel: "text"; value: "yes" | "no" }[];
      how: "staff_on_request";
      reason: string;
      wording: string;
    };
    output: unknown;
  };
  "followUp.list": {
    kind: "query";
    input: { tab?: "coming" | "sent" | "not_sent"; group?: string; limit?: number };
    output: { items: FollowUp[]; more: boolean };
  };
  "followUp.skip": { kind: "mutation"; input: { id: string }; output: { stopped: number } };
  "followUp.stopGroup": {
    kind: "mutation";
    input: { group: string };
    output: { stopped: number };
  };
  "followUp.send": {
    kind: "mutation";
    input: { id: string };
    output: { status: "sent" | "not_sent"; why: string | null };
  };
  "followUp.plan.get": { kind: "query"; input: { key: string }; output: FollowUpPlan };
  "followUp.plan.save": {
    kind: "mutation";
    input: { key: string; items: FollowUpItem[]; stopOnReply?: boolean; marketing?: boolean };
    output: FollowUpPlan;
  };
  "followUp.preview": {
    kind: "query";
    input: { words: string; personId?: string };
    output: { text: string; segments: number; tooLong: boolean; missing: string[] };
  };
  "followUp.settings.get": {
    kind: "query";
    input: Record<string, never>;
    output: FollowUpSettings;
  };
  "followUp.settings.update": {
    kind: "mutation";
    input: Partial<FollowUpSettings>;
    output: FollowUpSettings;
  };
};

export type PipelinesClient = PackClient<PipelinesOperations>;

export type Board = PipelinesOperations["x.pipelines.board"]["output"];
export type BoardCard = Board["cards"][number];
export type BoardStep = NonNullable<Board["pipeline"]>["steps"][number];
export type CardDetail = PipelinesOperations["x.pipelines.card"]["output"];
/** Where a record stands on a pipeline that has a card for each one. */
export type RecordCard = PipelinesOperations["x.pipelines.cardsAbout"]["output"]["items"][number];
export type CardHistory = CardDetail["history"][number];
export type PipelineSummary =
  PipelinesOperations["x.pipelines.pipelines"]["output"]["items"][number];
export type PipelineSaveInput = PipelinesOperations["x.pipelines.pipelineSave"]["input"];
export type Source = PipelinesOperations["x.pipelines.sources"]["output"]["items"][number];
export type NewEnquiry = PipelinesOperations["x.pipelines.cardAdd"]["input"];
/** Something that moves a card by itself, in the business's words, with the signals behind it. */
export type Move = PipelinesOperations["x.pipelines.moves"]["output"]["items"][number];
/** A pipeline to start from. */
export type Template = PipelinesOperations["x.pipelines.templates"]["output"]["items"][number];

// --- Words ----------------------------------------------------------------------------------------

const DAY_MS = 86_400_000;

/** "3 days", "1 day". */
export const daysWords = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;

/** How long a card has been on its step: "Today", "1 day", "5 days". */
export function sinceWords(since: string | null, now: string): string {
  if (!since) return "";
  const days = Math.floor((Date.parse(now) - Date.parse(since)) / DAY_MS);
  return days <= 0 ? "Today" : daysWords(days);
}

/** Where a card is and since when: "Quote sent · since today", "Quote sent · for 2 days". */
export function standsWords(step: string | null, since: string | null, now: string): string {
  const words = sinceWords(since, now);
  return [step, words && (words === "Today" ? "since today" : `for ${words}`)]
    .filter(Boolean)
    .join(" · ");
}

export const waitWords = (after: number) =>
  FOLLOW_UP_AFTER.find((w) => w.minutes === after)?.label ?? `After ${after} minutes`;

/** "$2,480.00" for a quote or an invoice; nothing for a record without an amount. */
export const briefTotal = (brief: RecordBrief | undefined) =>
  brief && brief.total !== null && brief.currency ? formatMinor(brief.total, brief.currency) : "";

/** Where a quote or an invoice has got to, when its dates no longer say it. */
const SETTLED = new Set(["declined", "withdrawn", "expired", "paid", "credited", "void"]);

/** "Quote $890.00 including GST · sent Wed 9 Dec · valid until Wed 23 Dec". */
export function briefWords(brief: RecordBrief): string {
  if (brief.total === null) return "";
  const day = (at: string) => formatDay(at, { weekday: "short", year: false });
  const settled =
    brief.state && SETTLED.has(brief.state.value) ? brief.state.label.toLowerCase() : null;
  const waiting = !brief.acceptedAt && !settled;
  return [
    `${brief.label} ${briefTotal(brief)}${brief.tax ? ` including ${brief.tax}` : ""}`,
    brief.acceptedAt
      ? `accepted ${day(brief.acceptedAt)}`
      : brief.sentAt
        ? `sent ${day(brief.sentAt)}`
        : null,
    settled,
    waiting && brief.validUntil ? `valid until ${day(brief.validUntil)}` : null,
    waiting && brief.dueOn ? `due ${day(brief.dueOn)}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** "$2,310.00 · paid Mon 9 Dec 2025", for a record whose invoices are paid. */
export function paidWords(brief: RecordBrief): string {
  const paid = brief.about?.paid;
  if (!paid) return "";
  const amount = formatMinor(paid.total, paid.currency);
  return paid.at ? `${amount} · paid ${formatDay(paid.at, { weekday: "short" })}` : amount;
}

/** "Visit Mon 14 Dec, 8:00 am · Dale Nguyen", for a record with an appointment to come. */
export function nextWords(facts: Pick<RecordFacts, "next">): string {
  const next = facts.next;
  if (!next) return "";
  const at = formatDayTime(next.startsAt, {
    weekday: "short",
    year: false,
    ...(next.zone ? { zone: next.zone } : {}),
  });
  return [`${next.label} ${at}`, next.who.join(", ")].filter(Boolean).join(" · ");
}

/** A follow-up's words with the person's first name filled in. The host fills the other details as it goes. */
export const followUpWords = (item: Pick<FollowUp, "words" | "firstName">) =>
  fillTextDetails(item.words, [{ key: "first name", value: item.firstName }]);

/** Why a follow-up did not go, with a refusal of offers said in the business's own words. */
export const whyWords = (item: Pick<FollowUp, "reason" | "why" | "from">, words: PipelinesWords) =>
  item.reason === "said_no"
    ? [`Said no to ${words.offers}`, item.from].filter(Boolean).join(" · ")
    : item.reason === "no_consent"
      ? `Not asked about ${words.offers}`
      : (item.why ?? "");

/** A word that starts a line: "Marketing" from "marketing". */
export const capital = (words: string) => `${words.charAt(0).toUpperCase()}${words.slice(1)}`;

/** What moves a card when nothing else is named. */
export const BY_HAND = "when someone moves it";

/** What moves a card to a step, as set-up says it: "when they book a class". */
export const movesOnWords = (value: BoardStep["movesOn"], moves: readonly Move[]) =>
  (value ? moves.find((m) => m.id === value)?.name : null) ?? BY_HAND;

/** An ending's kind as a board names it. */
export const endWords = (type: BoardStep["type"], words: PipelinesWords = PIPELINES_WORDS) =>
  type === "won" ? words.won : words.lost;

/** A staff member's initials, for the mark on a card. */
export function initials(name: string | null | undefined): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  return (
    (parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "")
  ).toUpperCase();
}

/** The host's refusal of a call, as the client throws it. */
export interface Refusal {
  code: string;
  message: string;
  details?: unknown;
}

export function refusalOf(error: unknown): Refusal | null {
  if (!error || typeof error !== "object") return null;
  const e = error as { code?: unknown; message?: unknown; details?: unknown };
  if (typeof e.code !== "string") return null;
  return {
    code: e.code,
    message: typeof e.message === "string" ? e.message : "",
    details: e.details,
  };
}

/** The people a new enquiry may already be, when the host refuses it as a possible duplicate. */
export function possibleDuplicates(error: unknown): { id: string; name: string }[] {
  const details = refusalOf(error)?.details as
    | { rule?: unknown; people?: unknown; possible_duplicates?: unknown }
    | undefined;
  const list = Array.isArray(details?.people)
    ? details.people
    : Array.isArray(details?.possible_duplicates)
      ? details.possible_duplicates
      : [];
  return list
    .filter((p): p is Record<string, unknown> => !!p && typeof p === "object")
    .map((p) => ({
      id: String(p.id ?? p.personId ?? ""),
      name: String(p.name ?? p.displayName ?? ""),
    }))
    .filter((p) => p.id);
}

// --- Hooks ----------------------------------------------------------------------------------------

/** The operations each hook calls (ADR 0453). */
export const PIPELINES_HOOKS_CALL = {
  usePipelines: ["x.pipelines.pipelines"],
  useBoard: ["x.pipelines.board"],
  useCard: ["x.pipelines.card"],
  useCardsAbout: ["x.pipelines.cardsAbout"],
  useSources: ["x.pipelines.sources"],
  useStaff: ["user.list"],
  useAddCard: ["x.pipelines.cardAdd"],
  useMoveCard: ["x.pipelines.cardMove"],
  useUpdateCard: ["x.pipelines.cardUpdate"],
  useLogContact: ["x.pipelines.contactLog"],
  useSavePipeline: ["x.pipelines.pipelineSave"],
  useRemoveStep: ["x.pipelines.stepRemove"],
  useSaveSource: ["x.pipelines.sourceSave"],
  useMoves: ["x.pipelines.moves"],
  useSaveMove: ["x.pipelines.moveSave"],
  useRemoveMove: ["x.pipelines.moveRemove"],
  useTemplates: ["x.pipelines.templates"],
  useAudience: ["x.pipelines.audience"],
  useCampaignCheck: ["campaign.check"],
  useSendCampaign: ["campaign.send"],
  useCampaigns: ["campaign.list"],
  useCampaign: ["campaign.get"],
  useSignals: ["journey.signals"],
  useRecordBriefs: ["record.brief"],
  useOffers: ["contact.offers"],
  useRecordOffers: ["person.contact.record"],
  useFollowUps: ["followUp.list"],
  useSkipFollowUp: ["followUp.skip"],
  useStopFollowUps: ["followUp.stopGroup"],
  useSendFollowUp: ["followUp.send"],
  useFollowUpPlan: ["followUp.plan.get"],
  useSaveFollowUpPlan: ["followUp.plan.save"],
  useFollowUpPreview: ["followUp.preview"],
  useFollowUpSettings: ["followUp.settings.get"],
  useUpdateFollowUpSettings: ["followUp.settings.update"],
} as const;

type React = { useQuery: UseQuery; useMutation: UseMutation };

function allPipelinesHooks({ useQuery, useMutation }: React, api: PipelinesClient) {
  return {
    usePipelines: () => useQuery(api.query("x.pipelines.pipelines", {})),
    /** A pipeline's board by the pipeline's id, or by the id of a card on it. */
    useBoard: (pipelineId?: string) =>
      useQuery(api.query("x.pipelines.board", pipelineId ? { pipelineId } : {})),
    useCard: (cardId: string | null) =>
      useQuery({ ...api.query("x.pipelines.card", { cardId: cardId ?? "" }), enabled: !!cardId }),
    /** The cards of records: a job's quotes. */
    useCardsAbout: (records: { object: string; id: string }[]) =>
      useQuery({
        ...api.query("x.pipelines.cardsAbout", { records }),
        enabled: records.length > 0,
      }),
    useSources: () => useQuery(api.query("x.pipelines.sources", {})),
    useStaff: () => useQuery(api.query("user.list", { fields: ["id", "name"], limit: 200 })),
    useAddCard: () => useMutation(api.mutation("x.pipelines.cardAdd")),
    useMoveCard: () => useMutation(api.mutation("x.pipelines.cardMove")),
    useUpdateCard: () => useMutation(api.mutation("x.pipelines.cardUpdate")),
    useLogContact: () => useMutation(api.mutation("x.pipelines.contactLog")),
    useSavePipeline: () => useMutation(api.mutation("x.pipelines.pipelineSave")),
    useRemoveStep: () => useMutation(api.mutation("x.pipelines.stepRemove")),
    useSaveSource: () => useMutation(api.mutation("x.pipelines.sourceSave")),
    useMoves: () => useQuery(api.query("x.pipelines.moves", {})),
    useSaveMove: () => useMutation(api.mutation("x.pipelines.moveSave")),
    useRemoveMove: () => useMutation(api.mutation("x.pipelines.moveRemove")),
    useTemplates: () => useQuery(api.query("x.pipelines.templates", {})),
    useAudience: (input: { pipelineId?: string; stepId?: string }, enabled = true) =>
      useQuery({ ...api.query("x.pipelines.audience", input), enabled }),
    useCampaignCheck: (input: CampaignInput, enabled = true) =>
      useQuery({
        ...api.query("campaign.check", input),
        enabled: enabled && input.people.length > 0 && input.words.trim().length > 0,
      }),
    useSendCampaign: () => useMutation(api.mutation("campaign.send")),
    useCampaigns: () => useQuery(api.query("campaign.list", {})),
    useCampaign: (id: string | null) =>
      useQuery({ ...api.query("campaign.get", { id: id ?? "" }), enabled: !!id }),
    useSignals: () => useQuery(api.query("journey.signals", {})),
    useRecordBriefs: (records: { object: string; id: string }[]) =>
      useQuery({
        ...api.query("record.brief", { records }),
        enabled: records.length > 0,
      }),
    useOffers: (personId: string | null) =>
      useQuery({
        ...api.query("contact.offers", { personIds: personId ? [personId] : [], stops: true }),
        enabled: !!personId,
      }),
    useRecordOffers: () => useMutation(api.mutation("person.contact.record")),
    useFollowUps: (
      input: { tab?: "coming" | "sent" | "not_sent"; group?: string; limit?: number },
      enabled = true,
    ) => useQuery({ ...api.query("followUp.list", input), enabled }),
    useSkipFollowUp: () => useMutation(api.mutation("followUp.skip")),
    useStopFollowUps: () => useMutation(api.mutation("followUp.stopGroup")),
    useSendFollowUp: () => useMutation(api.mutation("followUp.send")),
    useFollowUpPlan: (key: string | null) =>
      // Not kept once closed: a plan changed since is never shown, or saved over, as it was.
      useQuery({
        ...api.query("followUp.plan.get", { key: key ?? "" }),
        enabled: !!key,
        gcTime: 0,
      }),
    useSaveFollowUpPlan: () => useMutation(api.mutation("followUp.plan.save")),
    useFollowUpPreview: (words: string, personId?: string) =>
      useQuery({
        ...api.query("followUp.preview", personId ? { words, personId } : { words }),
        enabled: words.trim().length > 0,
      }),
    useFollowUpSettings: () => useQuery(api.query("followUp.settings.get", {})),
    useUpdateFollowUpSettings: () => useMutation(api.mutation("followUp.settings.update")),
  };
}

/**
 * Hooks for a React staff screen: `const pipelines = createPipelinesHooks({ useQuery,
 * useMutation }, api)`, with the staff client. The hooks it cannot back are not there.
 */
export function createPipelinesHooks<C extends ClientHolding>(react: React, client: C) {
  return packHooks(client, PIPELINES_HOOKS_CALL, (api: PipelinesClient) =>
    allPipelinesHooks(react, api),
  );
}

export type PipelinesHooks = ReturnType<typeof allPipelinesHooks>;

/** What staff record when a person answers the offers question in front of them. */
export const offersRecord = (personId: string, value: "yes" | "no", question: string) => ({
  personId,
  choices: [{ scope: "news_and_offers" as const, channel: "text" as const, value }],
  how: "staff_on_request" as const,
  reason: "Asked by staff",
  wording: question,
});
