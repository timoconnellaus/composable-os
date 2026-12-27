// Asking staff for a pause (stage 162, ADR 2224): for one of the business's special reasons, with proof
// when it wants some, or on a plan where staff say yes to every pause. One row
// (`core_subscription_pause_ask`); the subscription carries on until staff answer. The reason is about
// somebody's health, so no notice names it: staff read it where they answer.
import type { CoreDatabase, CoreSubscriptionPauseAskTable } from "@composable-os/db";
import type { PauseAnyway } from "@composable-os/sdk";
import { type Kysely, type Selectable, sql } from "kysely";
import { ConflictError, NotFoundError, ValidationError } from "../errors.ts";
import { newId } from "../ids.ts";
import {
  type AfterCommit,
  afterCommit,
  type HandlerContext,
  runAfterCommit,
} from "../operation.ts";
import { attachProof, PAUSE_PROOF } from "../photos/store.ts";
import { loadSubscriptionRow, type SubscriptionRow } from "./events.ts";
import { askedBy, tellManagers } from "./leaving.ts";
import { queueSubscriptionMail } from "./leaving-mail.ts";
import {
  dayIn,
  holdDays,
  judgedFrom,
  type PauseRefusal,
  type PauseStanding,
  pauseStanding,
  refusalOf,
  rulesBroken,
  stateStop,
  suspendedStop,
} from "./pause-standing.ts";
import { type Day, dateOf, dayOf, type PauseTerms, plusUnits } from "./pause-terms.ts";
import { movePause, reasonOf, startPause, termsFor } from "./pausing.ts";

export type PauseAskRow = Selectable<CoreSubscriptionPauseAskTable>;
type Db = Kysely<CoreDatabase>;

export async function openPauseAsk(db: Db, subscriptionId: string): Promise<PauseAskRow | null> {
  return (
    (await db
      .selectFrom("core_subscription_pause_ask")
      .selectAll()
      .where("subscription_id", "=", subscriptionId)
      .where("state", "=", "asked")
      .executeTakeFirst()) ?? null
  );
}

const stop = (row: SubscriptionRow, { rule, message, liftsOn, owed }: PauseRefusal) =>
  new ConflictError(message, {
    subscription: row.id,
    rule,
    ...(liftsOn ? { liftsOn } : {}),
    ...(owed ? { owed } : {}),
  });

/** Why nobody can ask now: what stops any pause, but for the one they are in, which may be longer. */
export function askStop(s: PauseStanding, now: string): PauseRefusal | null {
  return s.running && s.pause && s.terms ? suspendedStop(s) : stateStop(s, now);
}

export interface AskInput {
  special?: string | undefined;
  why?: string | undefined;
  proof?: string | undefined;
  startsOn?: string | undefined;
  backOn?: string | undefined;
}

/** A member asks; staff are told, and answer with `answerPauseAsk`. */
export async function askToPause(
  ctx: HandlerContext,
  row: SubscriptionRow,
  input: AskInput,
): Promise<{ id: string; askId: string; state: "asked" }> {
  const s = await pauseStanding(ctx, row);
  const stopped = askStop(s, ctx.now);
  if (stopped) throw stop(row, stopped);
  if (await openPauseAsk(ctx.db as Db, row.id)) {
    throw new ConflictError("You've asked already. We'll answer you here", {
      subscription: row.id,
      rule: "pause_asked",
    });
  }
  const own = s.terms as PauseTerms;
  const reason = input.special ? reasonOf(s, input.special) : null;
  if (!reason && own.who !== "ask") {
    throw new ValidationError("Choose one of the reasons listed", {
      field: "special",
      rule: "special",
    });
  }
  if (reason?.proof && !input.proof) {
    throw new ValidationError("Add a photo of the proof, so it can be checked", {
      field: "proof",
      rule: "proof",
    });
  }
  const from = input.startsOn ? dayIn(input.startsOn, "startsOn") : s.facts.today;
  const back = input.backOn ? dayIn(input.backOn, "backOn") : null;
  holdDays({ from, back }, s.facts.today, s.running);
  const terms = termsFor(own, reason);
  // The days they would like are held to the rules here, so staff aren't asked for what they can't have.
  // Longer of an ordinary pause is one pause from its first day; a special reason counts from now.
  const judged = s.running && s.pause && !reason ? judgedFrom(s.pause, s.zone) : from;
  const span = {
    from: judged,
    back: back ?? plusUnits(from, terms.unit, Math.max(1, terms.min)),
  };
  const [broken] = rulesBroken(s, terms, span, { running: s.running }).filter(
    (rule) => back !== null || rule !== "pause_length",
  );
  if (broken) throw stop(row, refusalOf(s, terms, span, broken));
  const id = newId("subscriptionPauseAsk");
  if (input.proof) await attachProof(ctx, id, input.proof, PAUSE_PROOF);
  ctx.write(
    ctx.db.insertInto("core_subscription_pause_ask").values({
      id,
      subscription_id: row.id,
      person_id: row.holder_person_id,
      state: "asked",
      asked_at: ctx.now,
      asked_by: askedBy(ctx),
      special_id: reason?.id ?? null,
      special_title: reason?.name ?? null,
      why: input.why ?? null,
      proof_file: input.proof ?? null,
      from_day: dateOf(from),
      until_day: back === null ? null : dateOf(back),
      created_at: ctx.now,
      updated_at: ctx.now,
    }),
  );
  await tellManagers(
    ctx,
    row,
    `pause_asked:${id}`,
    "Someone asked to pause a membership",
    `${row.plan_title}. It carries on until you say yes or no.`,
  );
  return { id: row.id, askId: id, state: "asked" };
}

/** They change their mind before staff answer. */
export async function takeBackPauseAsk(
  ctx: HandlerContext,
  row: SubscriptionRow,
): Promise<{ id: string; askId: string; state: "withdrawn" }> {
  const open = await openPauseAsk(ctx.db as Db, row.id);
  if (!open) {
    throw new ConflictError("Nothing is waiting for an answer", {
      subscription: row.id,
      rule: "pause_not_asked",
    });
  }
  closeAsk(ctx, open.id, { state: "withdrawn" });
  return { id: row.id, askId: open.id, state: "withdrawn" };
}

/** Closes an ask that must still be open: answered or taken back meanwhile, the whole batch fails. */
function closeAsk(ctx: HandlerContext, id: string, set: Partial<PauseAskRow>): void {
  const closed = ctx.db
    .updateTable("core_subscription_pause_ask")
    .set({ ...set, updated_at: ctx.now })
    .where("id", "=", id)
    .where("state", "=", "asked")
    .returning("id");
  // The guard can never hold (a history count is never -1), as in leaving.ts.
  ctx.write(
    sql`WITH closed AS (${closed}) INSERT INTO core_write_guard (kind, object_type, record_id, expected) SELECT 'unmoved', 'subscription_pause_ask', CAST(${id} AS text), -1 WHERE NOT EXISTS (SELECT 1 FROM closed)`.compile(
      ctx.db,
    ),
  );
}

export interface AnswerInput {
  id: string;
  allow: boolean;
  startsOn?: string | undefined;
  backOn?: string | undefined;
  noEnd?: boolean | undefined;
  free?: boolean | undefined;
  answer?: string | undefined;
  anyway?: PauseAnyway | undefined;
}

export interface AnsweredPause {
  id: string;
  state: "agreed" | "declined";
  startsOn: string | null;
  backOn: string | null;
  asked: "sent" | "pending" | "unknown" | null;
}

/** Staff's answer: yes with its days, or no with what they want to say. */
export async function answerPauseAsk(
  ctx: HandlerContext,
  input: AnswerInput,
): Promise<AfterCommit<AnsweredPause>> {
  const ask = await ctx.db
    .selectFrom("core_subscription_pause_ask")
    .selectAll()
    .where("id", "=", input.id)
    .executeTakeFirst();
  if (!ask) throw new NotFoundError("pause", input.id);
  if (ask.state !== "asked") {
    throw new ConflictError("This has been answered already", {
      ask: ask.id,
      state: ask.state,
      rule: "answered",
    });
  }
  const row = await loadSubscriptionRow(ctx.db, ask.subscription_id);
  const decided = {
    decided_by: ctx.user.id,
    decided_at: ctx.now,
    answer: input.answer ?? null,
  };
  if (!input.allow) {
    closeAsk(ctx, ask.id, { ...decided, state: "declined" });
    await queueSubscriptionMail(ctx, row, "pause_declined", ask.id);
    return afterCommit(async () => ({
      id: ask.id,
      state: "declined" as const,
      startsOn: null,
      backOn: null,
      asked: null,
    }));
  }
  const s = await pauseStanding(ctx, row);
  const reason = ask.special_id ? (s.reasons.find((r) => r.id === ask.special_id) ?? null) : null;
  if (ask.special_id && !reason) {
    throw new ConflictError(
      `"${ask.special_title}" is no longer on your list of reasons. Add it again, or say no`,
      { ask: ask.id, rule: "special" },
    );
  }
  // The day they asked for, or today when it has gone by.
  const wanted: Day = Math.max(s.facts.today, ask.from_day ? dayOf(ask.from_day) : s.facts.today);
  const starts = input.startsOn ? dayIn(input.startsOn, "startsOn") : wanted;
  const startsOn = dateOf(starts);
  const noEnd =
    input.noEnd ?? (!input.backOn && !ask.until_day && reason !== null && reason.longest === null);
  const backOn = noEnd
    ? undefined
    : (input.backOn ??
      ask.until_day ??
      (reason?.longest
        ? dateOf(plusUnits(starts, reason.longest.unit, reason.longest.count))
        : undefined));
  const longer = s.running;
  const started = longer
    ? await movePause(ctx, row, { backOn, noEnd, reason, free: input.free, anyway: input.anyway })
    : await startPause(ctx, row, {
        startsOn,
        backOn,
        noEnd,
        special: reason?.id,
        free: input.free,
        anyway: input.anyway,
        reason: "They asked for it",
      });
  closeAsk(ctx, ask.id, { ...decided, state: "agreed" });
  await queueSubscriptionMail(ctx, row, "pause_agreed", ask.id);
  return afterCommit(async () => {
    const done = await runAfterCommit(started as AfterCommit<{ changeId: string; asked: "sent" }>);
    await ctx.db
      .updateTable("core_subscription_pause_ask")
      .set({ change_id: done.changeId })
      .where("id", "=", ask.id)
      .execute();
    return {
      id: ask.id,
      state: "agreed" as const,
      startsOn: longer ? null : startsOn,
      backOn: noEnd ? null : (backOn ?? null),
      asked: done.asked,
    };
  });
}

/** Everybody waiting for staff's answer, the longest first. */
export async function pauseAsks(ctx: HandlerContext) {
  const rows = await ctx.db
    .selectFrom("core_subscription_pause_ask as a")
    .innerJoin("core_subscription as s", "s.id", "a.subscription_id")
    .leftJoin("core_person as p", "p.id", "a.person_id")
    .selectAll("a")
    .select([
      "p.display_name as person_name",
      "s.plan_title",
      "s.currency",
      "s.state as subscription_state",
    ])
    .where("a.state", "=", "asked")
    .orderBy("a.asked_at")
    .orderBy("a.id")
    .limit(100)
    .execute();
  return rows.map((a) => ({
    id: a.id,
    subscriptionId: a.subscription_id,
    personId: a.person_id,
    personName: a.person_name,
    planTitle: a.plan_title,
    currency: a.currency,
    askedAt: a.asked_at,
    special: a.special_title,
    why: a.why,
    proof: a.proof_file,
    startsOn: a.from_day,
    backOn: a.until_day,
    longer: a.subscription_state === "paused",
  }));
}
