// The Pipelines tools (stage 103, ADR 1370). They become operations x.pipelines.<tool>, run in
// the sandbox and reach records only through ctx.ops. Each call is its own operation, so a tool
// that makes several is written to be run again: it finds what an earlier run made first.
//
// A tool never sends anything and never holds a follow-up's words: it says which card reached
// which step (`followUp.start`, `followUp.stop`), and the host does the rest.
import { defineTool, type ExtensionContext, OpsCallError, z } from "@composable-os/sdk";
import {
  cardGroupKey,
  QUIET_DAYS,
  SIGNAL_ID,
  stepPlanKey,
  type TemplateOutline,
} from "./starters.ts";

export interface Rec {
  id: string;
  title: string | null;
  values: Record<string, unknown>;
  createdAt?: string | null;
  updatedAt?: string | null;
}
interface Page {
  items: Rec[];
  nextCursor: string | null;
}

const PAGE = 200;
/** The most cards a board reads: past it the board says so. */
export const BOARD_MAX = 600;
const DAY_MS = 86_400_000;

const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);
const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : 0);

/** Every record of a list, read a page at a time up to `max`. */
export async function listAll(
  ctx: ExtensionContext,
  object: string,
  filter?: unknown,
  max = BOARD_MAX,
  sort?: { field: string; direction: "asc" | "desc" },
): Promise<{ items: Rec[]; more: boolean }> {
  const items: Rec[] = [];
  let cursor: string | null = null;
  do {
    const page: Page = await ctx.ops.call<Page>("record.list", {
      object,
      ...(filter ? { filter } : {}),
      ...(sort ? { sort } : {}),
      ...(cursor ? { cursor } : {}),
      limit: Math.min(PAGE, max - items.length),
    });
    items.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor && items.length < max);
  return { items, more: cursor !== null };
}

const stepSchema = z.object({
  id: z.string(),
  name: z.string(),
  /** `open`: a step. `won` or `lost`: an ending. */
  type: z.enum(["open", "won", "lost"]),
  position: z.number(),
  /** What moves a card here by itself (a move's id), or null: when someone moves it. */
  movesOn: z.string().nullable(),
  quietDays: z.number(),
});
export type StepOut = z.infer<typeof stepSchema>;

const stepType = (value: unknown): StepOut["type"] =>
  value === "won" || value === "lost" ? value : "open";
/** How a card reached its step: a person moved it, or something that happened did. */
export type MovedBy = "hand" | "itself";
const movedBy = (value: unknown): MovedBy => (value === "itself" ? "itself" : "hand");

export function stepOf(record: Rec): StepOut {
  return {
    id: record.id,
    name: text(record.values.name) ?? "",
    type: stepType(record.values.type),
    position: num(record.values.position),
    movesOn: text(record.values.movesOn),
    quietDays: num(record.values.quietDays),
  };
}

/** Steps first in their order, then the endings in theirs. */
export function inOrder(steps: StepOut[]): StepOut[] {
  const rank = (s: StepOut) => (s.type === "open" ? 0 : 1);
  return [...steps].sort((a, b) => rank(a) - rank(b) || a.position - b.position);
}

export async function stepsOf(ctx: ExtensionContext, pipelineId: string): Promise<StepOut[]> {
  const { items } = await listAll(
    ctx,
    "pipelines.step",
    { field: "pipeline", op: "eq", value: pipelineId },
    PAGE,
  );
  return inOrder(items.map(stepOf));
}

const personSchema = z.object({
  id: z.string(),
  name: z.string(),
  firstName: z.string().nullable(),
  mobile: z.string().nullable(),
  email: z.string().nullable(),
  instagram: z.string().nullable(),
});
export type PersonOut = z.infer<typeof personSchema>;

const firstOf = <T>(value: unknown, pick: (entry: Record<string, unknown>) => T | null) => {
  if (!Array.isArray(value)) return null;
  const entries = value.filter((v): v is Record<string, unknown> => !!v && typeof v === "object");
  const primary = entries.find((e) => e.primary === true);
  for (const entry of primary ? [primary, ...entries] : entries) {
    const found = pick(entry);
    if (found) return found;
  }
  return null;
};

/** A person as `person.get` and `person.list` give one (the list has no phones or profiles). */
export interface PersonShape {
  id: string;
  displayName?: string | null;
  givenName?: string | null;
  primaryEmail?: string | null;
  primaryPhone?: string | null;
  emails?: unknown;
  phones?: unknown;
  socialProfiles?: unknown;
}

export function personOf(person: PersonShape): PersonOut {
  const name = text(person.displayName) ?? "";
  const instagram = firstOf(person.socialProfiles, (e) =>
    String(e.network ?? "").toLowerCase() === "instagram"
      ? (text(e.handle) ??
        text(e.url)?.replace(/^https?:\/\/(www\.)?instagram\.com\//, "@") ??
        null)
      : null,
  );
  return {
    id: person.id,
    name,
    firstName: text(person.givenName) ?? name.split(/\s+/)[0] ?? null,
    mobile: text(person.primaryPhone) ?? firstOf(person.phones, (e) => text(e.number)),
    email:
      text(person.primaryEmail) ??
      firstOf(person.emails, (e) => text(e.email)) ??
      (Array.isArray(person.emails) ? text(person.emails[0]) : null),
    instagram,
  };
}

const PERSON_FIELDS = ["id", "displayName", "givenName", "primaryEmail", "primaryPhone"];

async function peopleById(ctx: ExtensionContext, ids: string[]): Promise<Map<string, PersonOut>> {
  const out = new Map<string, PersonOut>();
  const wanted = [...new Set(ids)];
  for (let i = 0; i < wanted.length; i += PAGE) {
    const page = await ctx.ops.call<{ items: PersonShape[] }>("person.list", {
      filter: { field: "id", op: "in", value: wanted.slice(i, i + PAGE) },
      fields: PERSON_FIELDS,
      limit: PAGE,
    });
    for (const person of page.items) out.set(person.id, personOf(person));
  }
  return out;
}

const cardSchema = z.object({
  id: z.string(),
  person: personSchema,
  pipelineId: z.string(),
  stepId: z.string().nullable(),
  status: z.enum(["open", "won", "lost"]),
  ownerId: z.string().nullable(),
  sourceId: z.string().nullable(),
  source: z.string().nullable(),
  note: z.string().nullable(),
  /** When the card reached its step. */
  stepSince: z.string().nullable(),
  /** What moved it there: `hand`, or a booking or a check-in. */
  movedBy: z.enum(["hand", "itself"]),
  movedWhy: z.string().nullable(),
  /** The last call, email or message a staff member logged. */
  lastContactAt: z.string().nullable(),
  /** The record that last moved it by itself (a quote), for a screen to show; null when none. */
  about: z.object({ object: z.string(), id: z.string() }).nullable(),
  /** The key the host groups this card's follow-ups by. */
  group: z.string(),
  createdAt: z.string().nullable(),
});
export type CardOut = z.infer<typeof cardSchema>;

/** A card as a board shows it: with what the host has lined up for it, and whether it is quiet. */
const boardCardSchema = cardSchema.extend({
  /** The next follow-up still to come, or null. `held`: due, and waiting for a person to send. */
  next: z
    .object({
      id: z.string(),
      kind: z.enum(["text", "task"]),
      dueAt: z.string(),
      held: z.boolean(),
    })
    .nullable(),
  /** The person replied, which stopped the rest of the step's follow-ups. */
  replied: z.boolean(),
  /** Whole days without contact, once past the step's number; null when the card is not quiet. */
  quietDays: z.number().int().nullable(),
});
export type BoardCard = z.infer<typeof boardCardSchema>;

interface FollowUpsRead {
  groups: {
    group: string;
    next: { id: string; kind: "text" | "task"; dueAt: string; held: boolean } | null;
    replied: boolean;
  }[];
  people: { personId: string; lastStaffTextAt: string | null; lastReplyAt: string | null }[];
}

/** Adds each card's next follow-up and whether it is quiet (ADR 1370, decision 14). */
async function onBoard(
  ctx: ExtensionContext,
  cards: CardOut[],
  steps: StepOut[],
  now: string,
): Promise<BoardCard[]> {
  const open = cards.filter((c) => c.status === "open");
  const read: FollowUpsRead = open.length
    ? await ctx.ops.call<FollowUpsRead>("followUp.forGroups", {
        groups: open.map((c) => c.group),
        people: [...new Set(open.map((c) => c.person.id))],
      })
    : { groups: [], people: [] };
  const byGroup = new Map(read.groups.map((g) => [g.group, g]));
  const byPerson = new Map(read.people.map((p) => [p.personId, p]));
  const stepById = new Map(steps.map((s) => [s.id, s]));
  return cards.map((c) => {
    const followUps = byGroup.get(c.group);
    const quiet = quietFor(c, c.stepId ? stepById.get(c.stepId) : undefined, now, {
      ...byPerson.get(c.person.id),
    });
    return {
      ...c,
      next: followUps?.next ?? null,
      replied: followUps?.replied ?? false,
      quietDays: quiet?.days ?? null,
    };
  });
}

function cardOf(
  record: Rec,
  people: Map<string, PersonOut>,
  sources: Map<string, string>,
): CardOut | null {
  const v = record.values;
  const personId = text(v.person);
  const pipelineId = text(v.pipeline);
  if (!personId || !pipelineId) return null;
  const sourceId = text(v.source);
  return {
    id: record.id,
    person: people.get(personId) ?? {
      id: personId,
      name: record.title ?? "",
      firstName: null,
      mobile: null,
      email: null,
      instagram: null,
    },
    pipelineId,
    stepId: text(v.step),
    status: stepType(v.status),
    ownerId: text(v.owner),
    sourceId,
    source: sourceId ? (sources.get(sourceId) ?? null) : null,
    note: text(v.note),
    stepSince: text(v.stepSince) ?? record.createdAt ?? null,
    movedBy: movedBy(v.movedBy),
    movedWhy: text(v.movedWhy),
    lastContactAt: text(v.lastContactAt),
    about:
      text(v.aboutObject) && text(v.aboutId)
        ? { object: text(v.aboutObject) as string, id: text(v.aboutId) as string }
        : null,
    group: cardGroupKey(record.id, num(v.round) || 1),
    createdAt: record.createdAt ?? null,
  };
}

async function sourceNames(ctx: ExtensionContext): Promise<Map<string, string>> {
  const { items } = await listAll(ctx, "pipelines.source", undefined, PAGE);
  return new Map(items.map((s) => [s.id, text(s.values.name) ?? ""]));
}

const pipelineSchema = z.object({
  id: z.string(),
  name: z.string(),
  newCardsGoTo: z.string().nullable(),
  /** `record`: a card for each quote (or other record), added by itself and never by hand. */
  oneCardFor: z.enum(["person", "record"]),
  steps: z.array(stepSchema),
});

/** Whether a pipeline has a card for each person or for each record. */
export const oneCardFor = (pipeline: Rec): "person" | "record" =>
  pipeline.values.oneCardFor === "record" ? "record" : "person";

async function pipelinesList(ctx: ExtensionContext) {
  const { items } = await listAll(ctx, "pipelines.pipeline", undefined, PAGE, {
    field: "position",
    direction: "asc",
  });
  return items;
}

/**
 * Whole days a card has gone without contact, counted from the latest of: it reached its step,
 * a staff member logged a contact, and (when the caller passes them) a staff member's text and
 * the person's reply. Null when the step never marks a card quiet or the days are not up.
 */
export function quietFor(
  card: Pick<CardOut, "stepSince" | "lastContactAt" | "status">,
  step: Pick<StepOut, "quietDays" | "type"> | undefined,
  now: string,
  texts: { lastStaffTextAt?: string | null; lastReplyAt?: string | null } = {},
): { days: number; since: string } | null {
  if (step?.type !== "open" || card.status !== "open" || step.quietDays <= 0) return null;
  const since = [card.stepSince, card.lastContactAt, texts.lastStaffTextAt, texts.lastReplyAt]
    .filter((at): at is string => !!at && !Number.isNaN(Date.parse(at)))
    .sort()
    .pop();
  if (!since) return null;
  const days = Math.floor((Date.parse(now) - Date.parse(since)) / DAY_MS);
  return days >= step.quietDays ? { days, since } : null;
}

// --- Reads -------------------------------------------------------------------------------------

export const pipelines = defineTool({
  description:
    "Lists the business's pipelines in order, each with its steps and endings (what moves a card " +
    "to each, and after how many days without contact a card there is quiet) and how many open " +
    "cards it has, in all and on each step. Read-only.",
  risk: "read",
  input: z.object({}),
  output: z.object({
    items: z.array(
      pipelineSchema.extend({
        open: z.number().int(),
        /** Open cards on each step, by the step's id; a step with none is left out. */
        onSteps: z.record(z.string(), z.number().int()),
      }),
    ),
  }),
  async handler(_input, ctx) {
    const list = await pipelinesList(ctx);
    const items = [];
    for (const pipeline of list) {
      const steps = await stepsOf(ctx, pipeline.id);
      const open = await listAll(
        ctx,
        "pipelines.card",
        {
          and: [
            { field: "pipeline", op: "eq", value: pipeline.id },
            { field: "status", op: "eq", value: "open" },
          ],
        },
        BOARD_MAX,
      );
      const onSteps: Record<string, number> = {};
      for (const one of open.items) {
        const step = text(one.values.step);
        if (step) onSteps[step] = (onSteps[step] ?? 0) + 1;
      }
      items.push({
        id: pipeline.id,
        name: text(pipeline.values.name) ?? "",
        newCardsGoTo: text(pipeline.values.newCardsGoTo),
        oneCardFor: oneCardFor(pipeline),
        steps,
        open: open.items.length,
        onSteps,
      });
    }
    return { items };
  },
});

export const board = defineTool({
  description:
    "One pipeline's board: its steps and endings in order and every card on it, each with the " +
    "person's name and contact details, the step, who looks after it, the last note, its source, " +
    "when it reached the step, what moved it there, its next follow-up, whether the person " +
    "replied, and for how many days it has been quiet (no contact for longer than its step " +
    "allows). Name a pipeline by its id, or by the id of a card on it: openCard then says which " +
    "card. With neither, the first pipeline. Cards that ended more than 30 days ago are left " +
    "out. Read-only.",
  risk: "read",
  input: z.object({
    pipelineId: z
      .string()
      .min(1)
      .max(100)
      .optional()
      .describe("A pipelines.pipeline id, or a pipelines.card id for the board that card is on"),
  }),
  output: z.object({
    pipelines: z.array(z.object({ id: z.string(), name: z.string() })),
    pipeline: pipelineSchema.nullable(),
    cards: z.array(boardCardSchema),
    /** The card the board was asked for by, even one that ended too long ago to be in `cards`. */
    openCard: z.string().nullable(),
    /** There are more cards than a board reads. */
    more: z.boolean(),
    now: z.string(),
  }),
  async handler(input, ctx) {
    const list = await pipelinesList(ctx);
    const names = list.map((p) => ({ id: p.id, name: text(p.values.name) ?? "" }));
    let openCard: string | null = null;
    let chosen = input.pipelineId ? list.find((p) => p.id === input.pipelineId) : list[0];
    if (!chosen && input.pipelineId) {
      const found = await listAll(
        ctx,
        "pipelines.card",
        { field: "id", op: "eq", value: input.pipelineId },
        1,
      );
      const asked = found.items[0];
      chosen = list.find((p) => p.id === text(asked?.values.pipeline));
      openCard = chosen && asked ? asked.id : null;
    }
    const now = new Date().toISOString();
    if (!chosen) {
      if (input.pipelineId) throw new OpsCallError("not_found", "No such pipeline");
      return { pipelines: names, pipeline: null, cards: [], openCard, more: false, now };
    }
    const steps = await stepsOf(ctx, chosen.id);
    const recent = new Date(Date.parse(now) - 30 * DAY_MS).toISOString();
    const found = await listAll(ctx, "pipelines.card", {
      and: [
        { field: "pipeline", op: "eq", value: chosen.id },
        {
          or: [
            { field: "status", op: "eq", value: "open" },
            { field: "closedAt", op: "gte", value: recent },
          ],
        },
      ],
    });
    const [people, sources] = await Promise.all([
      peopleById(
        ctx,
        found.items.map((c) => text(c.values.person)).filter((id): id is string => !!id),
      ),
      sourceNames(ctx),
    ]);
    const cards = found.items
      .map((c) => cardOf(c, people, sources))
      .filter((c): c is CardOut => c !== null);
    return {
      pipelines: names,
      pipeline: {
        id: chosen.id,
        name: text(chosen.values.name) ?? "",
        newCardsGoTo: text(chosen.values.newCardsGoTo),
        oneCardFor: oneCardFor(chosen),
        steps,
      },
      cards: await onBoard(ctx, cards, steps, now),
      openCard,
      more: found.more,
      now,
    };
  },
});

export const cardsAbout = defineTool({
  description:
    "Where records stand on the pipelines that have a card for each record: for each record " +
    "given (an object and an id), its card with the pipeline's and the step's name, since when " +
    "it is there and who looks after it. A record with no card is left out. Read-only.",
  risk: "read",
  live: true,
  input: z.object({
    records: z
      .array(z.object({ object: z.string().min(1).max(100), id: z.string().min(1).max(100) }))
      .min(1)
      .max(50),
  }),
  output: z.object({
    /** In the pipelines' order, the card that moved last first within one. */
    items: z.array(
      z.object({
        id: z.string(),
        pipelineId: z.string(),
        pipeline: z.string(),
        step: z.string().nullable(),
        status: z.enum(["open", "won", "lost"]),
        /** When the card reached its step. */
        stepSince: z.string().nullable(),
        ownerId: z.string().nullable(),
        about: z.object({ object: z.string(), id: z.string() }),
      }),
    ),
    now: z.string(),
  }),
  async handler(input, ctx) {
    const now = new Date().toISOString();
    const list = (await pipelinesList(ctx)).filter((p) => oneCardFor(p) === "record");
    if (!list.length) return { items: [], now };
    // A quote sent from its job makes its card a moment later: the answer is read again then.
    for (const p of list) ctx.live.watch("pipelines.card", "pipeline", p.id);
    const wanted = new Map(input.records.map((r) => [recordKeyOf(r), r]));
    const found = await listAll(ctx, "pipelines.card", {
      and: [
        { field: "pipeline", op: "in", value: list.map((p) => p.id) },
        { field: "recordKey", op: "in", value: [...wanted.keys()] },
      ],
    });
    const stepIds = [...new Set(found.items.flatMap((c) => text(c.values.step) ?? []))];
    const steps = stepIds.length
      ? await listAll(ctx, "pipelines.step", { field: "id", op: "in", value: stepIds }, PAGE)
      : { items: [] };
    const stepNames = new Map(steps.items.map((s) => [s.id, text(s.values.name)]));
    const items = list.flatMap((pipeline) =>
      found.items
        .filter((c) => c.values.pipeline === pipeline.id)
        .flatMap((c) => {
          const about = wanted.get(text(c.values.recordKey) ?? "");
          if (!about) return [];
          return {
            id: c.id,
            pipelineId: pipeline.id,
            pipeline: text(pipeline.values.name) ?? "",
            step: stepNames.get(text(c.values.step) ?? "") ?? null,
            status: stepType(c.values.status),
            stepSince: text(c.values.stepSince) ?? c.createdAt ?? null,
            ownerId: text(c.values.owner),
            about,
          };
        })
        .sort((a, b) => (b.stepSince ?? "").localeCompare(a.stepSince ?? "")),
    );
    return { items, now };
  },
});

const historySchema = z.object({
  id: z.string(),
  /** What kind of line it is: a move, a note, a call, an email, a message. */
  kind: z.enum(["moved", "note", "call", "email", "message", "other"]),
  words: z.string(),
  by: z.string().nullable(),
  at: z.string(),
});

interface ActivityShape {
  id: string;
  type: string;
  subject: string | null;
  body: string | null;
  payload: Record<string, unknown>;
  occurredAt: string;
  authorName: string | null;
}

function historyOf(activity: ActivityShape): z.infer<typeof historySchema> {
  const words = text(activity.subject) ?? text(activity.body) ?? "";
  const kind =
    activity.type === "system"
      ? "moved"
      : activity.type === "note"
        ? "note"
        : activity.type === "call"
          ? "call"
          : activity.type === "email"
            ? "email"
            : activity.type === "chat"
              ? "message"
              : "other";
  return { id: activity.id, kind, words, by: activity.authorName, at: activity.occurredAt };
}

export const card = defineTool({
  description:
    "One card: the person and their contact details, the step, who looks after it, the last " +
    "note, its source, and its history (moves, notes and contacts staff logged), newest first. " +
    "Read-only.",
  risk: "read",
  input: z.object({ cardId: z.string().min(1).max(100) }),
  output: z.object({
    card: boardCardSchema,
    steps: z.array(stepSchema),
    pipeline: z.string(),
    history: z.array(historySchema),
    now: z.string(),
  }),
  async handler(input, ctx) {
    const record = await ctx.ops.call<Rec>("record.get", {
      object: "pipelines.card",
      id: input.cardId,
    });
    const personId = text(record.values.person);
    const pipelineId = text(record.values.pipeline);
    if (!personId || !pipelineId) throw new OpsCallError("not_found", "No such card");
    const [person, sources, steps, pipeline, activities] = await Promise.all([
      ctx.ops.call<PersonShape>("person.get", { id: personId }),
      sourceNames(ctx),
      stepsOf(ctx, pipelineId),
      ctx.ops.call<Rec>("record.get", { object: "pipelines.pipeline", id: pipelineId }),
      ctx.ops.call<{ items: ActivityShape[] }>("activity.listForRecord", {
        object: "pipelines.card",
        recordId: record.id,
        types: ["note", "call", "email", "system"],
        limit: 50,
      }),
    ]);
    const out = cardOf(record, new Map([[personId, personOf(person)]]), sources);
    if (!out) throw new OpsCallError("not_found", "No such card");
    const now = new Date().toISOString();
    const [shown] = await onBoard(ctx, [out], steps, now);
    return {
      card: shown as BoardCard,
      steps,
      pipeline: text(pipeline.values.name) ?? "",
      history: activities.items.map(historyOf).filter((h) => h.words),
      now,
    };
  },
});

// --- Follow-ups: which card reached which step -------------------------------------------------

/**
 * Tells the host a card is on its step: a step's follow-ups are lined up (and what was still due
 * from the last step stopped), an ending stops them. Marked on the card, so a second call for the
 * same step and round does nothing. Returns whether it told the host.
 */
export async function followStep(
  ctx: ExtensionContext,
  cardId: string,
  /**
   * The person made this enquiry themselves and a person on staff added them as new: only then
   * may the step's first text go without a yes to offers by text, and only in the first round.
   */
  enquiry = false,
): Promise<boolean> {
  const record = await ctx.ops.call<Rec>("record.get", { object: "pipelines.card", id: cardId });
  const stepId = text(record.values.step);
  const personId = text(record.values.person);
  const pipelineId = text(record.values.pipeline);
  if (!stepId || !personId || !pipelineId) return false;
  const round = num(record.values.round) || 1;
  const marker = `${stepId}:${round}`;
  if (record.values.followedStep === marker) return false;
  const [step, pipeline] = await Promise.all([
    ctx.ops.call<Rec>("record.get", { object: "pipelines.step", id: stepId }),
    ctx.ops.call<Rec>("record.get", { object: "pipelines.pipeline", id: pipelineId }),
  ]);
  const group = cardGroupKey(record.id, round);
  const label = text(step.values.name) ?? "";
  if (stepType(step.values.type) === "open") {
    await ctx.ops.call("followUp.start", {
      plan: stepPlanKey(stepId),
      group,
      personId,
      label,
      about: text(pipeline.values.name) ?? "",
      ownerId: text(record.values.owner),
      record: { object: "pipelines.card", id: record.id },
      // What the texts may name: the one record the card is for, or the one that just moved it. A
      // card moved by hand still shows its last record, which may be a service booked since.
      subject:
        (text(record.values.recordKey) || movedBy(record.values.movedBy) === "itself") &&
        text(record.values.aboutObject) &&
        text(record.values.aboutId)
          ? { object: text(record.values.aboutObject), id: text(record.values.aboutId) }
          : null,
      enquiry: enquiry && round === 1,
    });
  } else {
    await ctx.ops.call("followUp.stop", { group, reason: "ended", detail: label });
  }
  await ctx.ops.call("record.update", {
    object: "pipelines.card",
    id: record.id,
    values: {
      followedStep: marker,
      ...(text(record.values.stepSince) ? {} : { stepSince: new Date().toISOString() }),
    },
  });
  return true;
}

// --- Writes ------------------------------------------------------------------------------------

const staffName = (ctx: ExtensionContext) =>
  ctx.caller?.kind === "staff" ? (ctx.caller.name ?? null) : null;
const staffId = (ctx: ExtensionContext) =>
  ctx.caller?.kind === "staff" ? ctx.caller.userId : null;

const newPerson = z.object({
  firstName: z.string().trim().min(1).max(100).describe("Their first name"),
  lastName: z.string().trim().max(100).optional().describe("Their last name, if known"),
  mobile: z.string().trim().max(50).optional(),
  email: z.string().trim().toLowerCase().max(320).optional(),
  instagram: z
    .string()
    .trim()
    .max(100)
    .optional()
    .describe("Their Instagram name, with or without the @"),
});

function instagramProfile(name: string) {
  const handle = name.replace(/^@+/, "").trim();
  return {
    network: "instagram",
    url: `https://instagram.com/${encodeURIComponent(handle)}`,
    handle: `@${handle}`,
  };
}

/** What `person.create` and `person.createWith` take for a new person. */
function personValues(person: z.infer<typeof newPerson>) {
  const mobile = text(person.mobile);
  const email = text(person.email);
  const instagram = text(person.instagram);
  if (!mobile && !email && !instagram) {
    throw new OpsCallError(
      "invalid_input",
      "Add one way to reach them: a mobile, an email or Instagram",
      { field: "mobile" },
    );
  }
  return {
    givenName: person.firstName,
    ...(text(person.lastName) ? { familyName: text(person.lastName) } : {}),
    ...(mobile ? { phones: [{ number: mobile, label: "mobile", primary: true }] } : {}),
    ...(email ? { emails: [{ email, primary: true }] } : {}),
    ...(instagram ? { socialProfiles: [instagramProfile(instagram)] } : {}),
  };
}

/** The person who already holds the email a refused write named (rule `person_exists`). */
function holderOf(error: unknown): string | null {
  if (!(error instanceof OpsCallError) || error.code !== "conflict") return null;
  const details = error.details as
    | { rule?: string; people?: { id?: string }[]; taken?: { personId?: string }[] }
    | undefined;
  // `person.createWith` names them under its rule; `person.create` under `taken`.
  if (details?.rule === "person_exists") return details.people?.[0]?.id ?? null;
  return details?.taken?.[0]?.personId ?? null;
}

/** Adds the source to the person's sources, keeping what was there. */
async function addPersonSource(ctx: ExtensionContext, personId: string, sourceId: string) {
  const person = await ctx.ops.call<Rec>("record.get", { object: "person", id: personId });
  const held = person.values["pipelines.sources"];
  const list = Array.isArray(held) ? held.filter((v): v is string => typeof v === "string") : [];
  if (list.includes(sourceId)) return;
  await ctx.ops.call("record.update", {
    object: "person",
    id: personId,
    values: { "pipelines.sources": [...list, sourceId] },
  });
}

/** A record something happened to a person by: the quote they accepted. */
export interface RecordRef {
  object: string;
  id: string;
}
/** How a card names the one record it is for. */
export const recordKeyOf = (record: RecordRef) => `${record.object}:${record.id}`;

/** A pipeline's card for this person, or for this one record. */
export async function cardFor(
  ctx: ExtensionContext,
  pipelineId: string,
  of: { personId: string } | { record: RecordRef },
): Promise<Rec | null> {
  const found = await ctx.ops.call<Page>("record.list", {
    object: "pipelines.card",
    filter: {
      and: [
        { field: "pipeline", op: "eq", value: pipelineId },
        ...("record" in of
          ? [{ field: "recordKey", op: "eq", value: recordKeyOf(of.record) }]
          : [
              { field: "person", op: "eq", value: of.personId },
              { field: "recordKey", op: "is_null" },
            ]),
      ],
    },
    limit: 1,
  });
  return found.items[0] ?? null;
}

/**
 * Puts a card on a step: `existing` moves there, or with none a card is made for the person. A
 * card that ended and comes back to a step starts a new round, so the step's follow-ups go again;
 * so does one whose record another took the place of (`restart`).
 */
export async function placeCard(
  ctx: ExtensionContext,
  input: {
    existing: Rec | null;
    personId: string;
    step: Rec;
    ownerId?: string | null;
    sourceId?: string | null;
    note?: string | null;
    movedBy: MovedBy;
    movedWhy?: string | null;
    /** The record that moved it, for a screen to show. */
    about?: RecordRef | null;
    /** The one record the card is for, on a pipeline with a card for each. */
    record?: RecordRef | null;
    restart?: boolean;
  },
): Promise<{ id: string; created: boolean; from: string | null; moved: boolean }> {
  const pipelineId = text(input.step.values.pipeline);
  if (!pipelineId) throw new OpsCallError("invalid_input", "That step has no pipeline");
  const now = new Date().toISOString();
  const { existing } = input;
  const about = {
    ...(input.about ? { aboutObject: input.about.object, aboutId: input.about.id } : {}),
    ...(input.record ? { recordKey: recordKeyOf(input.record) } : {}),
  };
  if (!existing) {
    let ownerId = input.ownerId ?? null;
    if (!ownerId) {
      const pipeline = await ctx.ops.call<Rec>("record.get", {
        object: "pipelines.pipeline",
        id: pipelineId,
      });
      ownerId = text(pipeline.values.newCardsGoTo) ?? staffId(ctx);
    }
    const made = await ctx.ops.call<Rec>("record.create", {
      object: "pipelines.card",
      values: {
        person: input.personId,
        pipeline: pipelineId,
        step: input.step.id,
        stepSince: now,
        round: 1,
        movedBy: input.movedBy,
        ...about,
        ...(input.movedWhy ? { movedWhy: input.movedWhy } : {}),
        ...(ownerId ? { owner: ownerId } : {}),
        ...(input.sourceId ? { source: input.sourceId } : {}),
        ...(input.note ? { note: input.note } : {}),
      },
    });
    return { id: made.id, created: true, from: null, moved: true };
  }
  const from = text(existing.values.step);
  if (from === input.step.id && !input.restart) {
    return { id: existing.id, created: false, from, moved: false };
  }
  const reopening =
    stepType(existing.values.status) !== "open" && stepType(input.step.values.type) === "open";
  await ctx.ops.call("record.update", {
    object: "pipelines.card",
    id: existing.id,
    // Only from the step it was read on: a move made in the same moment is a conflict, and the
    // caller looks again (`placing`), so a card never goes back over a move it did not see.
    ...(from && from !== input.step.id ? { from } : {}),
    values: {
      step: input.step.id,
      stepSince: now,
      movedBy: input.movedBy,
      movedWhy: input.movedWhy ?? null,
      ...about,
      ...(reopening || input.restart ? { round: (num(existing.values.round) || 1) + 1 } : {}),
      ...(input.note ? { note: input.note } : {}),
    },
  });
  return { id: existing.id, created: false, from, moved: true };
}

const isConflict = (error: unknown) => error instanceof OpsCallError && error.code === "conflict";

/**
 * Runs a move that reads a card and then writes it, again when the card moved or was made in
 * between (the host refuses the write as a conflict): `move` reads afresh each time.
 */
export async function placing<T>(move: () => Promise<T>): Promise<T> {
  for (let tries = 0; ; tries += 1) {
    try {
      return await move();
    } catch (error) {
      if (!isConflict(error) || tries >= 2) throw error;
    }
  }
}

/** Refuses a person's card on a pipeline that has a card for each record. */
const cardsByRecord = (pipeline: Rec, field: string) =>
  new OpsCallError(
    "invalid_input",
    `Cards on ${text(pipeline.values.name) ?? "this pipeline"} are added by themselves`,
    { rule: "cards_by_record", field },
  );

export const cardAdd = defineTool({
  description:
    "Adds an enquiry: puts a person on a pipeline's step. Give an existing person's id, or a " +
    "new person's first name with one way to reach them (a mobile, an email or an Instagram " +
    "name); an email someone already holds is that person, and someone who may already be on " +
    "file (same name, same phone) is refused with the people it may be until confirmNew is " +
    "true. With no step, the source's starting " +
    "step, else the pipeline's first. A person already on that pipeline keeps their one card, " +
    "which moves to the step. Starts the step's follow-ups. Returns the card and the person.",
  risk: "write",
  input: z.object({
    personId: z.string().min(1).max(64).optional().describe("An existing person"),
    person: newPerson.optional().describe("A new person, when personId is not given"),
    pipelineId: z.string().min(1).max(100).optional(),
    stepId: z.string().min(1).max(100).optional(),
    sourceId: z.string().min(1).max(100).optional().describe("A pipelines.source id"),
    note: z.string().trim().max(2000).optional(),
    confirmNew: z
      .boolean()
      .default(false)
      .describe("True once a person has checked the possible duplicates and this is someone new"),
  }),
  output: z.object({
    cardId: z.string().nullable(),
    personId: z.string(),
    /** False when the person was already on file. */
    personCreated: z.boolean(),
    cardCreated: z.boolean(),
    stepId: z.string().nullable(),
    step: z.string().nullable(),
  }),
  async handler(input, ctx) {
    if (!input.personId && !input.person) {
      throw new OpsCallError("invalid_input", "Add their first name", { field: "firstName" });
    }
    // Where they start: the step named, the source's, or the pipeline's first.
    const source = input.sourceId
      ? await ctx.ops.call<Rec>("record.get", { object: "pipelines.source", id: input.sourceId })
      : null;
    let stepId = input.stepId ?? null;
    if (!stepId && input.pipelineId) {
      stepId = (await stepsOf(ctx, input.pipelineId)).find((s) => s.type === "open")?.id ?? null;
      if (!stepId) throw new OpsCallError("invalid_input", "That pipeline has no steps yet");
    }
    if (!stepId && !input.pipelineId) stepId = source ? text(source.values.start) : null;
    const step = stepId
      ? await ctx.ops.call<Rec>("record.get", { object: "pipelines.step", id: stepId })
      : null;
    const pipeline = step
      ? await ctx.ops.call<Rec>("record.get", {
          object: "pipelines.pipeline",
          id: text(step.values.pipeline) ?? "",
        })
      : null;
    if (pipeline && oneCardFor(pipeline) === "record") {
      throw cardsByRecord(pipeline, "stepId");
    }
    const by = staffName(ctx);
    const movedWhy = by ? `Added by ${by}` : null;
    const answer = (
      who: { id: string; created: boolean },
      placed: { id: string; created: boolean } | null,
    ) => ({
      cardId: placed?.id ?? null,
      personId: who.id,
      personCreated: who.created,
      cardCreated: placed?.created ?? false,
      stepId: placed && step ? step.id : null,
      step: placed && step ? text(step.values.name) : null,
    });
    let who: { id: string; created: boolean } | null = input.personId
      ? { id: input.personId, created: false }
      : null;
    if (!who) {
      const person = personValues(input.person as z.infer<typeof newPerson>);
      try {
        if (step && pipeline) {
          // The person and their card in one batch, after the host's duplicate check: a card
          // that is refused leaves no person behind.
          const ownerId = text(pipeline.values.newCardsGoTo) ?? staffId(ctx);
          const made = await ctx.ops.call<{ personId: string; id: string }>("person.createWith", {
            person,
            object: "pipelines.card",
            field: "person",
            values: {
              pipeline: pipeline.id,
              step: step.id,
              stepSince: new Date().toISOString(),
              round: 1,
              movedBy: "hand",
              ...(movedWhy ? { movedWhy } : {}),
              ...(ownerId ? { owner: ownerId } : {}),
              ...(source ? { source: source.id } : {}),
              ...(input.note ? { note: input.note } : {}),
            },
            allowDuplicates: input.confirmNew,
          });
          if (source) await addPersonSource(ctx, made.personId, source.id);
          // A new person a staff member adds is their enquiry: the one card that may get the
          // step's first text without a yes. Someone already on file needs one (below).
          await followStep(ctx, made.id, ctx.caller?.kind === "staff");
          return answer({ id: made.personId, created: true }, { id: made.id, created: true });
        }
        const made = await ctx.ops.call<{
          id: string;
          possibleDuplicates?: { id: string }[];
        }>("person.create", person);
        who = { id: made.id, created: true };
      } catch (error) {
        // An email someone already holds is that person: the enquiry is theirs.
        const holder = holderOf(error);
        if (!holder) throw error;
        who = { id: holder, created: false };
      }
    }
    if (source) await addPersonSource(ctx, who.id, source.id);
    // Not on a pipeline: the person is on file with their source, and that is all.
    if (!step || !pipeline) return answer(who, null);
    const person = who.id;
    const placed = await placing(async () =>
      placeCard(ctx, {
        existing: await cardFor(ctx, pipeline.id, { personId: person }),
        personId: person,
        step,
        sourceId: source?.id ?? null,
        note: input.note ?? null,
        movedBy: "hand",
        movedWhy,
      }),
    );
    await followStep(ctx, placed.id);
    return answer(who, placed);
  },
});

export const cardMove = defineTool({
  description:
    "Moves a card to another step or ending of its pipeline, by hand. What was still due from " +
    "the step it leaves is stopped and the new step's follow-ups are lined up; an ending closes " +
    "the card. Returns the step it came from, so the move can be undone by moving it back.",
  risk: "write",
  input: z.object({
    cardId: z.string().min(1).max(100),
    stepId: z.string().min(1).max(100).describe("A step or ending of the card's pipeline"),
  }),
  output: z.object({
    cardId: z.string(),
    from: z.string().nullable(),
    to: z.string(),
    step: z.string(),
    moved: z.boolean(),
  }),
  async handler(input, ctx) {
    const [record, step] = await Promise.all([
      ctx.ops.call<Rec>("record.get", { object: "pipelines.card", id: input.cardId }),
      ctx.ops.call<Rec>("record.get", { object: "pipelines.step", id: input.stepId }),
    ]);
    if (text(step.values.pipeline) !== text(record.values.pipeline)) {
      throw new OpsCallError("invalid_input", "That step is on another pipeline", {
        field: "stepId",
      });
    }
    const personId = text(record.values.person);
    if (!personId) throw new OpsCallError("not_found", "No such card");
    const by = staffName(ctx);
    const placed = await placing(async () =>
      placeCard(ctx, {
        existing: await ctx.ops.call<Rec>("record.get", {
          object: "pipelines.card",
          id: record.id,
        }),
        personId,
        step,
        movedBy: "hand",
        movedWhy: by ? `Moved by ${by}` : null,
      }),
    );
    if (placed.moved) await followStep(ctx, placed.id);
    return {
      cardId: placed.id,
      from: placed.from,
      to: step.id,
      step: text(step.values.name) ?? "",
      moved: placed.moved,
    };
  },
});

export const cardUpdate = defineTool({
  description:
    "Changes who looks after a card, or adds a note to it. A note becomes the card's last note " +
    "and a line in the card's and the person's history.",
  risk: "write",
  input: z.object({
    cardId: z.string().min(1).max(100),
    ownerId: z.string().min(1).max(64).nullable().optional().describe("A staff user, or null"),
    note: z.string().trim().min(1).max(2000).optional(),
  }),
  output: z.object({ cardId: z.string() }),
  async handler(input, ctx) {
    const record = await ctx.ops.call<Rec>("record.get", {
      object: "pipelines.card",
      id: input.cardId,
    });
    const values: Record<string, unknown> = {};
    if (input.ownerId !== undefined) values.owner = input.ownerId;
    if (input.note) values.note = input.note;
    if (!Object.keys(values).length) return { cardId: record.id };
    await ctx.ops.call("record.update", { object: "pipelines.card", id: record.id, values });
    if (input.note) {
      await ctx.ops.call("activity.log", {
        type: "note",
        body: input.note,
        links: [{ object: "pipelines.card", id: record.id }],
      });
    }
    return { cardId: record.id };
  },
});

const CONTACT_WORDS = {
  call: "Called",
  email: "Emailed",
  message: "Messaged on Instagram",
} as const;

export const contactLog = defineTool({
  description:
    "Records that a staff member contacted the person on a card by a call, an email or an " +
    "Instagram message: a line in the card's history, and the card is no longer quiet. A text is " +
    "not logged here: texts are sent from the conversation and kept there.",
  risk: "write",
  input: z.object({
    cardId: z.string().min(1).max(100),
    kind: z.enum(["call", "email", "message"]),
    words: z.string().trim().max(500).optional().describe("What was said, in a few words"),
  }),
  output: z.object({ cardId: z.string(), at: z.string() }),
  async handler(input, ctx) {
    const record = await ctx.ops.call<Rec>("record.get", {
      object: "pipelines.card",
      id: input.cardId,
    });
    const at = new Date().toISOString();
    const subject = input.words
      ? `${CONTACT_WORDS[input.kind]}: ${input.words}`
      : CONTACT_WORDS[input.kind];
    await ctx.ops.call("activity.log", {
      type: input.kind === "call" ? "call" : "note",
      ...(input.kind === "call"
        ? { subject, payload: { direction: "outbound" } }
        : { body: subject }),
      links: [{ object: "pipelines.card", id: record.id }],
    });
    await ctx.ops.call("record.update", {
      object: "pipelines.card",
      id: record.id,
      values: { lastContactAt: at, lastContactKind: input.kind },
    });
    return { cardId: record.id, at };
  },
});

// --- Set-up ------------------------------------------------------------------------------------

const stepIn = z.object({
  id: z.string().min(1).max(100).optional().describe("An existing step; left out, a new one"),
  name: z.string().trim().min(1).max(100),
  movesOn: z
    .string()
    .min(1)
    .max(100)
    .nullable()
    .default(null)
    .describe("What moves a card here by itself (a move's id); null: when someone moves it"),
  quietDays: z
    .number()
    .int()
    .refine((n) => (QUIET_DAYS as readonly number[]).includes(n), "Not one of the choices")
    .default(0),
});
const endIn = stepIn.omit({ quietDays: true }).extend({
  type: z.enum(["won", "lost"]).default("lost"),
});

export const pipelineSave = defineTool({
  description:
    "Saves a pipeline as a whole: its name, its steps in order and where a card ends, each with " +
    "what moves a card there (and, for a step, after how many days without contact a card is " +
    "quiet), and who new cards go to. With no id, a new pipeline. A step left out is removed, " +
    "which is refused while cards are on it (a person removes one with stepRemove, which does " +
    "not wait for approval). Returns the pipeline with its steps' ids.",
  risk: "write",
  input: z.object({
    id: z.string().min(1).max(100).optional(),
    name: z.string().trim().min(1).max(100),
    steps: z.array(stepIn).min(1).max(12),
    ends: z.array(endIn).min(1).max(6),
    newCardsGoTo: z.string().min(1).max(64).nullable().optional(),
    oneCardFor: z
      .enum(["person", "record"])
      .optional()
      .describe("A new pipeline only: a card for each person, or for each record (a quote)"),
  }),
  output: pipelineSchema,
  async handler(input, ctx) {
    let pipelineId = input.id ?? null;
    if (pipelineId && input.oneCardFor) {
      const saved = await ctx.ops.call<Rec>("record.get", {
        object: "pipelines.pipeline",
        id: pipelineId,
      });
      if (oneCardFor(saved) !== input.oneCardFor) {
        throw new OpsCallError(
          "invalid_input",
          "What a pipeline has a card for is chosen when it is made",
          { field: "oneCardFor" },
        );
      }
    }
    const before = pipelineId ? await stepsOf(ctx, pipelineId) : [];
    const kept = new Set([...input.steps, ...input.ends].map((s) => s.id).filter(Boolean));
    const unknown = [...kept].find((id) => !before.some((s) => s.id === id));
    if (unknown) {
      throw new OpsCallError("invalid_input", "A step named here is not on this pipeline", {
        stepId: unknown,
      });
    }
    // Nothing is removed from under a card: checked before anything is written.
    const removed = before.filter((s) => !kept.has(s.id));
    for (const gone of removed) {
      const on = await ctx.ops.call<Page>("record.list", {
        object: "pipelines.card",
        filter: { field: "step", op: "eq", value: gone.id },
        limit: 1,
      });
      if (on.items.length) {
        throw new OpsCallError("conflict", `Move the cards on ${gone.name} to another step first`, {
          rule: "step_in_use",
          stepId: gone.id,
        });
      }
    }
    const values = {
      name: input.name,
      ...(input.newCardsGoTo !== undefined ? { newCardsGoTo: input.newCardsGoTo } : {}),
    };
    if (pipelineId) {
      await ctx.ops.call("record.update", {
        object: "pipelines.pipeline",
        id: pipelineId,
        values,
      });
    } else {
      const others = await pipelinesList(ctx);
      const made = await ctx.ops.call<Rec>("record.create", {
        object: "pipelines.pipeline",
        values: {
          ...values,
          oneCardFor: input.oneCardFor ?? "person",
          position: others.length + 1,
        },
      });
      pipelineId = made.id;
    }
    const write = async (
      step: { id?: string | undefined; name: string; movesOn: string | null },
      extra: Record<string, unknown>,
    ) => {
      const stepValues = { name: step.name, movesOn: step.movesOn, ...extra };
      if (step.id) {
        await ctx.ops.call("record.update", {
          object: "pipelines.step",
          id: step.id,
          values: stepValues,
        });
      } else {
        await ctx.ops.call("record.create", {
          object: "pipelines.step",
          values: { ...stepValues, pipeline: pipelineId },
        });
      }
    };
    for (const [i, step] of input.steps.entries()) {
      await write(step, { type: "open", position: i + 1, quietDays: step.quietDays });
    }
    for (const [i, end] of input.ends.entries()) {
      await write(end, { type: end.type, position: 100 + i + 1, quietDays: 0 });
    }
    for (const gone of removed) {
      await ctx.ops.call("record.delete", { object: "pipelines.step", id: gone.id });
    }
    const pipeline = await ctx.ops.call<Rec>("record.get", {
      object: "pipelines.pipeline",
      id: pipelineId,
    });
    return {
      id: pipeline.id,
      name: text(pipeline.values.name) ?? "",
      newCardsGoTo: text(pipeline.values.newCardsGoTo),
      oneCardFor: oneCardFor(pipeline),
      steps: await stepsOf(ctx, pipeline.id),
    };
  },
});

/**
 * Removing is a person's act (ADR 0552): a person on the staff removes at once, and anyone else's
 * call (the assistant, an MCP client, an automation) waits for a person to approve it.
 */
const SETUP_PERMISSION = "pipelines:setup";
const BY_A_PERSON = { personApproves: true, permission: SETUP_PERMISSION } as const;

/** The most cards removing a step moves; past it, they are moved first. */
const REMOVE_MAX = 100;

export const stepRemove = defineTool({
  description:
    "Removes a step or an ending from its pipeline. Cards on it move to moveCardsTo, another step " +
    "of that pipeline (for an ending, another ending); without it, refused while cards are on " +
    "it. Its follow-ups stop with it.",
  risk: "destructive",
  ...BY_A_PERSON,
  input: z.object({
    stepId: z.string().min(1).max(100),
    moveCardsTo: z
      .string()
      .min(1)
      .max(100)
      .optional()
      .describe("The step its cards move to, when it has any"),
  }),
  output: z.object({ removed: z.boolean(), moved: z.number().int() }),
  async handler(input, ctx) {
    const step = await ctx.ops.call<Rec>("record.get", {
      object: "pipelines.step",
      id: input.stepId,
    });
    const name = text(step.values.name) ?? "this step";
    const on = await listAll(
      ctx,
      "pipelines.card",
      { field: "step", op: "eq", value: input.stepId },
      REMOVE_MAX,
    );
    const target =
      input.moveCardsTo && on.items.length
        ? await ctx.ops.call<Rec>("record.get", {
            object: "pipelines.step",
            id: input.moveCardsTo,
          })
        : null;
    if (on.items.length && (!target || on.more)) {
      throw new OpsCallError("conflict", `Move the cards on ${name} to another step first`, {
        rule: "step_in_use",
        stepId: input.stepId,
      });
    }
    if (target) {
      const ending = stepType(step.values.type) !== "open";
      if (
        target.id === step.id ||
        text(target.values.pipeline) !== text(step.values.pipeline) ||
        // A card that ended stays ended: it is not opened again by tidying the endings.
        (ending && stepType(target.values.type) === "open")
      ) {
        throw new OpsCallError(
          "invalid_input",
          ending ? "Move its cards to another ending" : "Move its cards to another of its steps",
          { field: "moveCardsTo" },
        );
      }
      const by = staffName(ctx);
      for (const one of on.items) {
        const personId = text(one.values.person);
        if (!personId) continue;
        const placed = await placing(async () => {
          const now = await ctx.ops.call<Rec>("record.get", {
            object: "pipelines.card",
            id: one.id,
          });
          // Moved off it by someone else in the meantime: left where they put it.
          if (text(now.values.step) !== step.id) return null;
          return placeCard(ctx, {
            existing: now,
            personId,
            step: target,
            movedBy: "hand",
            movedWhy: by ? `${name} removed by ${by}` : `${name} removed`,
          });
        });
        if (placed?.moved) await followStep(ctx, placed.id);
      }
    }
    // One that came while the others were moving: the step stays, to be removed again.
    if (on.items.length) {
      const late = await ctx.ops.call<Page>("record.list", {
        object: "pipelines.card",
        filter: { field: "step", op: "eq", value: input.stepId },
        limit: 1,
      });
      if (late.items.length) {
        throw new OpsCallError("conflict", `Another card reached ${name}. Remove it again`, {
          rule: "step_in_use",
          stepId: input.stepId,
        });
      }
    }
    await ctx.ops.call("record.delete", { object: "pipelines.step", id: input.stepId });
    return { removed: true, moved: on.items.length };
  },
});

const sourceSchema = z.object({
  id: z.string(),
  name: z.string(),
  how: z.enum(["staff", "itself"]),
  /** The step a new person from it starts on, or null: not on a pipeline. */
  startStepId: z.string().nullable(),
  /** People who arrived by it this month. */
  thisMonth: z.number().int(),
});

export const sources = defineTool({
  description:
    "Lists the sources people arrive from (a website form, a walk-in, a phone call), each with " +
    "whether staff add people from it or they arrive by themselves, the step a new person " +
    "starts on, and how many cards came from it in the last 30 days. Read-only.",
  risk: "read",
  input: z.object({}),
  output: z.object({ items: z.array(sourceSchema) }),
  async handler(_input, ctx) {
    const { items } = await listAll(ctx, "pipelines.source", undefined, PAGE, {
      field: "position",
      direction: "asc",
    });
    const since = new Date(Date.now() - 30 * DAY_MS).toISOString();
    const recent = await listAll(ctx, "pipelines.card", {
      field: "createdAt",
      op: "gte",
      value: since,
    });
    const counts = new Map<string, number>();
    for (const made of recent.items) {
      const sourceId = text(made.values.source);
      if (sourceId) counts.set(sourceId, (counts.get(sourceId) ?? 0) + 1);
    }
    return {
      items: items.map((s) => ({
        id: s.id,
        name: text(s.values.name) ?? "",
        how: s.values.how === "itself" ? ("itself" as const) : ("staff" as const),
        startStepId: text(s.values.start),
        thisMonth: counts.get(s.id) ?? 0,
      })),
    };
  },
});

export const sourceSave = defineTool({
  description:
    "Adds a source staff pick when they add a person, or changes a source's name or the step a " +
    "new person from it starts on (null: not on a pipeline).",
  risk: "write",
  input: z.object({
    id: z.string().min(1).max(100).optional(),
    name: z.string().trim().min(1).max(100).optional(),
    startStepId: z.string().min(1).max(100).nullable().optional(),
  }),
  output: z.object({ id: z.string() }),
  async handler(input, ctx) {
    if (input.startStepId) {
      const start = await ctx.ops.call<Rec>("record.get", {
        object: "pipelines.step",
        id: input.startStepId,
      });
      const pipeline = await ctx.ops.call<Rec>("record.get", {
        object: "pipelines.pipeline",
        id: text(start.values.pipeline) ?? "",
      });
      if (oneCardFor(pipeline) === "record") throw cardsByRecord(pipeline, "startStepId");
    }
    const values = {
      ...(input.name ? { name: input.name } : {}),
      ...(input.startStepId !== undefined ? { start: input.startStepId } : {}),
    };
    if (input.id) {
      await ctx.ops.call("record.update", { object: "pipelines.source", id: input.id, values });
      return { id: input.id };
    }
    if (!input.name) throw new OpsCallError("invalid_input", "Name the source", { field: "name" });
    const others = await listAll(ctx, "pipelines.source", undefined, PAGE);
    const made = await ctx.ops.call<Rec>("record.create", {
      object: "pipelines.source",
      values: { ...values, how: "staff", position: others.items.length + 1 },
    });
    return { id: made.id };
  },
});

// --- What moves a card, and templates ------------------------------------------------------------

const moveSchema = z.object({
  id: z.string(),
  name: z.string(),
  key: z.string().nullable(),
  /** The signals that count, any one of them: `<pack>.<name>`. */
  signals: z.array(z.string()),
});
export type MoveOut = z.infer<typeof moveSchema>;

const signalsOf = (value: unknown): string[] => {
  const items = (value as { items?: unknown } | null)?.items;
  return Array.isArray(items) ? items.filter((s): s is string => typeof s === "string") : [];
};

export function moveOf(record: Rec): MoveOut {
  return {
    id: record.id,
    name: text(record.values.name) ?? "",
    key: text(record.values.key),
    signals: signalsOf(record.values.signals),
  };
}

export async function movesList(ctx: ExtensionContext): Promise<MoveOut[]> {
  const { items } = await listAll(ctx, "pipelines.move", undefined, PAGE, {
    field: "position",
    direction: "asc",
  });
  return items.map(moveOf);
}

export const moves = defineTool({
  description:
    "Lists what moves a card to a step by itself, in the business's words (“when they accept a " +
    "quote”), each with the signals that count as it. A signal is something an installed pack " +
    "says happens to a person (journey.signals lists them). Read-only.",
  risk: "read",
  input: z.object({}),
  output: z.object({ items: z.array(moveSchema) }),
  async handler(_input, ctx) {
    return { items: await movesList(ctx) };
  },
});

export const moveSave = defineTool({
  description:
    "Adds something that moves a card by itself, or changes its name or the signals that count " +
    "as it (each <pack>.<name>, from journey.signals; any one of them moves the card). Steps " +
    "that use it follow the change.",
  risk: "write",
  input: z.object({
    id: z.string().min(1).max(100).optional(),
    name: z.string().trim().min(1).max(100),
    signals: z.array(z.string().regex(SIGNAL_ID)).min(1).max(12),
  }),
  output: z.object({ id: z.string() }),
  async handler(input, ctx) {
    const values = { name: input.name, signals: { items: [...new Set(input.signals)] } };
    if (input.id) {
      await ctx.ops.call("record.update", { object: "pipelines.move", id: input.id, values });
      return { id: input.id };
    }
    const others = await movesList(ctx);
    const made = await ctx.ops.call<Rec>("record.create", {
      object: "pipelines.move",
      values: { ...values, position: others.length + 1 },
    });
    return { id: made.id };
  },
});

export const moveRemove = defineTool({
  description:
    "Removes something that moves a card by itself. Refused while a step uses it: choose " +
    "another for that step first.",
  risk: "destructive",
  ...BY_A_PERSON,
  input: z.object({ id: z.string().min(1).max(100) }),
  output: z.object({ removed: z.boolean() }),
  async handler(input, ctx) {
    const used = await ctx.ops.call<Page>("record.list", {
      object: "pipelines.step",
      filter: { field: "movesOn", op: "eq", value: input.id },
      limit: 1,
    });
    const step = used.items[0];
    if (step) {
      throw new OpsCallError(
        "conflict",
        `The step ${text(step.values.name) ?? ""} uses it: choose another for that step first`,
        { rule: "move_in_use", stepId: step.id },
      );
    }
    await ctx.ops.call("record.delete", { object: "pipelines.move", id: input.id });
    return { removed: true };
  },
});

const templateStep = z.object({
  name: z.string(),
  move: z.string().optional(),
  quietDays: z.number().optional(),
  ownMatter: z.boolean().optional(),
  followUps: z
    .array(z.object({ after: z.number(), kind: z.enum(["text", "task"]), words: z.string() }))
    .optional(),
});
const templateSchema = z.object({
  id: z.string(),
  name: z.string(),
  oneCardFor: z.enum(["person", "record"]).default("person"),
  steps: z.array(templateStep),
  ends: z.array(
    z.object({ name: z.string(), move: z.string().optional(), type: z.enum(["won", "lost"]) }),
  ),
});

export const templates = defineTool({
  description:
    "Lists the templates a pipeline can be started from: each one's steps and endings, the key " +
    "of what moves a card to each (a move's key) and the follow-ups offered with a step. " +
    "Read-only.",
  risk: "read",
  input: z.object({}),
  output: z.object({ items: z.array(templateSchema) }),
  async handler(_input, ctx) {
    const { items } = await listAll(ctx, "pipelines.template", undefined, PAGE, {
      field: "position",
      direction: "asc",
    });
    return {
      items: items.flatMap((record) => {
        const outline = record.values.outline as TemplateOutline | null;
        const parsed = templateSchema.safeParse({
          id: record.id,
          name: text(record.values.name) ?? "",
          oneCardFor: outline?.oneCardFor ?? "person",
          steps: outline?.steps ?? [],
          ends: outline?.ends ?? [],
        });
        return parsed.success ? [parsed.data] : [];
      }),
    };
  },
});

/** The most people one campaign is worked out for. */
export const AUDIENCE_MAX = 400;

export const audience = defineTool({
  description:
    "Works out who a campaign would go to: the people with an open card on a pipeline (and, if " +
    "given, on one step of it), narrowed to one source if given. Each comes with what they are " +
    "on (“Enquiries: New”). It only lists people: the host decides, person by person, who may " +
    "be sent to. Read-only.",
  risk: "read",
  input: z.object({
    pipelineId: z.string().min(1).max(100).optional(),
    stepId: z.string().min(1).max(100).optional(),
    sourceId: z.string().min(1).max(100).optional(),
  }),
  output: z.object({
    people: z.array(personSchema.extend({ about: z.string() })),
    /** More people match than one campaign takes. */
    more: z.boolean(),
  }),
  async handler(input, ctx) {
    const conditions: unknown[] = [{ field: "status", op: "eq", value: "open" }];
    if (input.pipelineId) {
      conditions.push({ field: "pipeline", op: "eq", value: input.pipelineId });
    }
    if (input.stepId) conditions.push({ field: "step", op: "eq", value: input.stepId });
    if (input.sourceId) conditions.push({ field: "source", op: "eq", value: input.sourceId });
    const found = await listAll(ctx, "pipelines.card", { and: conditions }, AUDIENCE_MAX);
    const [list, stepList] = await Promise.all([
      pipelinesList(ctx),
      listAll(ctx, "pipelines.step", undefined, BOARD_MAX),
    ]);
    const pipelineName = new Map(list.map((p) => [p.id, text(p.values.name) ?? ""]));
    const stepName = new Map(stepList.items.map((s) => [s.id, text(s.values.name) ?? ""]));
    const about = new Map<string, string>();
    for (const one of found.items) {
      const personId = text(one.values.person);
      if (!personId || about.has(personId)) continue;
      const pipeline = pipelineName.get(text(one.values.pipeline) ?? "") ?? "";
      const step = stepName.get(text(one.values.step) ?? "") ?? "";
      about.set(personId, step ? `${pipeline}: ${step}` : pipeline);
    }
    const people = await peopleById(ctx, [...about.keys()]);
    return {
      people: [...about.entries()]
        .map(([id, words]) => {
          const person = people.get(id);
          return person ? { ...person, about: words } : null;
        })
        .filter((p): p is PersonOut & { about: string } => p !== null)
        .sort((a, b) => a.name.localeCompare(b.name)),
      more: found.more,
    };
  },
});

export const pipelineTools = {
  pipelines,
  board,
  card,
  cardsAbout,
  cardAdd,
  cardMove,
  cardUpdate,
  contactLog,
  pipelineSave,
  stepRemove,
  sources,
  sourceSave,
  moves,
  moveSave,
  moveRemove,
  templates,
  audience,
};
