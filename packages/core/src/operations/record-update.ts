import { CompiledQuery } from "kysely";
import { sortedJson } from "../ai/sorted-json.ts";
import { followSpenders, holderWrite, spenderWrite } from "../allowance/records.ts";
import { settleOnWrite } from "../capacity/keeps.ts";
import { counterWrite } from "../capacity/records.ts";
import { takenPlaceValues, WAITLIST_FOR } from "../capacity/waitlist.ts";
import { checklistRecordWritten } from "../checklists/writes.ts";
import { foldCodeWords } from "../discounts/words.ts";
import { ConflictError, NotFoundError, type OperationError, ValidationError } from "../errors.ts";
import { objectTableOf } from "../extensions/schema.ts";
import { isCoreObject } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { assertFormQuestions } from "../intake/declared.ts";
import { assertLocationRules, withZoneFollowingMove } from "../locations/index.ts";
import { assertNeeds } from "../needs/write.ts";
import type { HandlerContext, RecordRef } from "../operation.ts";
import { assertMayChangeMustRead } from "../records/acknowledge.ts";
import { assertAuthorOpen } from "../records/authored.ts";
import { assertDocumentRules } from "../records/document-rules.ts";
import {
  FOLLOWERS_MAX,
  type Follower,
  followerBudget,
  followerIds,
  followerLeftGuard,
  followersOf,
} from "../records/follows.ts";
import { assertMayChangeGatedStages } from "../records/host-facts.ts";
import { applyTransition, callerMover } from "../records/lifecycle.ts";
import { leavingPublishWrites } from "../records/publish.ts";
import { recordFileWrites } from "../records/record-files.ts";
import { assertSlugsFree, redirectWrites } from "../records/slug.ts";
import { resolveStateRequest } from "../records/states.ts";
import { queueStillInState, queueUnchangedSince } from "../records/still-in-state.ts";
import { type Mover, type TransitionOutcome, transitionTimeline } from "../records/transitions.ts";
import { guardedStateTools } from "../records/trash-states.ts";
import { assertUnique, foldUniqueValues } from "../records/unique.ts";
import { guardStatement } from "../recurring/bookkeeping.ts";
import {
  assertRuleValues,
  closureWritten,
  generatedRecordEdited,
  seriesChanged,
} from "../recurring/index.ts";
import type { MarkSource } from "../routine-mail/marks.ts";
import {
  assertFollowerRoom,
  assertRosterWrite,
  followersMoved,
  holderWritten,
  staffedWritten,
  warningsOf,
} from "../staffing/index.ts";
import { assertNoChildJoins } from "../visibility/circle.ts";
import { assertPrivateWriter, isPrivateRecord, writesAsCarer } from "../visibility/index.ts";
import { adultWithChange } from "./record-adult.ts";
import { titleOf } from "./record-defaults.ts";
import { loadRecord, requireObject, snapshot } from "./record-shape.ts";
import {
  assertChoiceRequirements,
  assertDiffer,
  assertOneOf,
  assertPlaceValues,
  foldPlaceValues,
  followedValues,
  hostValues,
  prepareValues,
  searchDoc,
  sideWrites,
  valuesOf,
  withHostValues,
  withValues,
} from "./record-values.ts";

/**
 * The timeline post's subject, links and value labels for an update (ADR 0100, ADR 0425): a move
 * reads "Moved to <stage or state>", and posts also go on the records named by the object's
 * timelineLinks.
 */
async function timelineFor(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  outcome: TransitionOutcome,
) {
  const move = transitionTimeline(outcome);
  const tracked = object.fields.filter(
    (f) =>
      f.track === "timeline" &&
      sortedJson(before[f.name] ?? null) !== sortedJson(after[f.name] ?? null),
  );
  if (!tracked.length) return undefined;
  const links: RecordRef[] = [{ object: object.name, id }];
  for (const name of object.timelineLinks ?? []) {
    const to = object.fields.find((f) => f.name === name)?.options?.to;
    const value = after[name];
    if (to && typeof value === "string") links.push({ object: to, id: value });
  }
  const labels: Record<string, { before: string | null; after: string | null }> = {};
  for (const field of tracked) {
    if (move && field.name === move.field) {
      labels[field.name] = move.labels;
      continue;
    }
    if (field.fieldType !== "relation" || field.options?.many) continue;
    labels[field.name] = {
      before: await titleOf(ctx, field.options?.to, before[field.name]),
      after: await titleOf(ctx, field.options?.to, after[field.name]),
    };
  }
  return {
    ...(move ? { subject: move.subject } : {}),
    links,
    labels,
  };
}

/**
 * Queues the writes that update one record (validation, the object's lifecycle and its history,
 * search, audit, the timeline post). Returns false when `values` is empty. record.update and the
 * visibility seam's write helper are a caller's ways in; `updateRecordAsHost` is platform code's.
 */
export async function updateRecord(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  values: Record<string, unknown>,
  options: {
    by?: Mover;
    /** Whose own word the host acts on: see `TransitionOptions.asks`. */
    asks?: Mover | undefined;
    from?: string | undefined;
    /** Write only while the record is still in this state, without moving it (ADR 0865). */
    while?: string | undefined;
    /** Write only on the record as it was read: its `updatedAt` then (ADR 0865, amended). */
    unchangedSince?: string | undefined;
    /** A series or closure change moving or cancelling records with places taken: their count. */
    recurringConfirm?: number | undefined;
    /** A series change applies from this local date (`recurring.change { from }`). */
    recurringFrom?: string | undefined;
    /** A series change is only previewed: refused with what it would do, nothing written. */
    recurringPreview?: boolean | undefined;
    /** Weekdays leaving a series go to this one, made in the batch (`recurring.split`). */
    recurringHandTo?: { id: string; values: Record<string, unknown> } | undefined;
    /** The record this one moves into, made in this batch (`movedFrom`, ADR 0551). */
    movedInto?: string | undefined;
    /** Platform code only: a value names a record made in this same batch (ADR 0560). */
    checkReferences?: boolean;
    /** Fields the host copies from other records (ADR 0590): their marks are the sources'. */
    copied?: Record<string, MarkSource[]>;
    /** The record import writes it (`record.import`): someone moving over (issue #281). */
    imported?: boolean;
    /** Host facts platform code withdraws without moving the record (ADR 0757). */
    withdraws?: readonly string[];
    // Read-only fields the customer's tool lists (its customerFields): set on an update only to
    // empty a message its writer takes back (`takenBack`, judged by the visibility seam), or on a
    // private record (`ownPrivate`, ADR 2030).
    toolSet?: ReadonlySet<string>;
    takenBack?: boolean;
    /** Fields the visibility seam sets itself, as on a create: never what a caller sent. */
    seamSet?: ReadonlySet<string>;
  } = {},
): Promise<boolean> {
  const before = await loadRecord(ctx, object, id);
  if (!before) throw new NotFoundError(object.name, id);
  // A private record is its customer's to change (ADR 2030): a coach who reads it does not, unless
  // the object lets them (ADR 2320), or lets them answer in these fields (ADR 2360).
  const answering = writesAsCarer(ctx, object, Object.keys(values));
  if (!answering) await assertPrivateWriter(ctx, object, before.values);
  const by = options.by ?? callerMover(ctx);
  // A move asked for by name (`cancel`) becomes the state the host picks (ADR 0503).
  // A located record moved takes the new location's zone, unless its zone was set by hand or
  // this write sets one (ADR 0911).
  const asked = await withZoneFollowingMove(
    ctx,
    object,
    before.values,
    await resolveStateRequest(ctx, object, before.values, values, by, id),
  );
  if (options.from !== undefined) assertMovesFrom(object, before.values, asked, options.from);
  if (options.while !== undefined)
    await assertStillIn(ctx, object, id, before.values, asked, options.while);
  if (options.unchangedSince !== undefined)
    assertUnchangedSince(ctx, object, id, before.updatedAt, options.unchangedSince);
  // A field locked in the record's state (ADR 0865) changes only by its extension's own code.
  await assertUnlocked(ctx, object, id, before.values, foldUniqueValues(object, asked), by);
  assertMayChangeGatedStages(ctx, object, by);
  // Who must read a record staff confirm: a person's, and once published a manager's (ADR 0702).
  if (by !== "host") await assertMayChangeMustRead(ctx, object, id, asked, before.values);
  let prepared = await prepareValues(
    ctx,
    object,
    // A code word is kept folded, long enough and one of its kind (ADR 0940); a folded unique
    // rule's text is trimmed and upper case (ADR 0864).
    await foldCodeWords(
      ctx,
      object,
      id,
      foldUniqueValues(object, foldPlaceValues(object, asked, before.values)),
    ),
    "update",
    { ...options, ownPrivate: isPrivateRecord(object, before.values) },
  );
  if (!prepared.length) return false;
  // A withdrawn review is not written again, by its author either (ADR 0810).
  assertAuthorOpen(
    object,
    before.values,
    prepared.map((p) => p.field.name),
    by === "host",
  );
  // Pointed at another record its times follow: they are that record's now (ADR 0751).
  const timesFrom = object.staffed?.timesFrom;
  if (timesFrom && prepared.some((p) => p.field.name === timesFrom)) {
    prepared = await followedValues(ctx, object, prepared);
    await assertFollowerRoom(ctx, object, id, valuesOf(prepared));
  }
  assertRuleValues(object, { ...before.values, ...valuesOf(prepared) });
  assertPlaceValues(
    object,
    { ...before.values, ...valuesOf(prepared) },
    new Set(prepared.map((p) => p.field.name)),
  );
  assertFormQuestions(object, { ...before.values, ...valuesOf(prepared) });
  await assertSlugsFree(ctx, object, id, valuesOf(prepared));
  assertChoiceRequirements(object, prepared, {
    ...before.values,
    ...Object.fromEntries(prepared.map((p) => [p.field.name, p.value])),
  });
  assertOneOf(object, {
    ...before.values,
    ...Object.fromEntries(prepared.map((p) => [p.field.name, p.value])),
  });
  assertDiffer(object, {
    ...before.values,
    ...Object.fromEntries(prepared.map((p) => [p.field.name, p.value])),
  });
  // A document's declared rules, when it or a field a rule depends on is written (ADR 1340).
  assertDocumentRules(
    object,
    { ...before.values, ...Object.fromEntries(prepared.map((p) => [p.field.name, p.value])) },
    new Set(prepared.map((p) => p.field.name)),
    "write",
  );
  // Nor does a record become private, or a private one everyone's.
  if (!answering) {
    await assertPrivateWriter(ctx, object, before.values, {
      ...before.values,
      ...valuesOf(prepared),
    });
  }
  await assertNeeds(
    ctx.db,
    object,
    Object.fromEntries(prepared.map((p) => [p.field.name, p.value])),
  );
  const outcome = await applyTransition(ctx, object, id, before.values, valuesOf(prepared), {
    by,
    asks: options.asks,
    imported: options.imported,
    withdraws: by === "host" ? options.withdraws : undefined,
  });
  const spent = await spenderWrite(
    ctx,
    object,
    id,
    before.values,
    valuesOf(prepared),
    outcome,
    by,
    {
      movedInto: options.movedInto,
    },
  );
  // A waiter who takes a free place themselves, close to the start (ADR 2253).
  const taken = await takenPlaceValues(
    ctx,
    object,
    before.values,
    { ...before.values, ...valuesOf(prepared) },
    by,
  );
  prepared = withHostValues(prepared, withValues(outcome, { ...spent.values, ...taken }), object);
  // A record a series made, changed by anyone but the host: the fields changed are its own, or
  // the whole record when its time or state changed (ADRs 0500 and 0620).
  const edited = await generatedRecordEdited(
    ctx,
    object,
    id,
    before.values,
    { ...before.values, ...valuesOf(prepared) },
    by,
  );
  if (Object.keys(edited).length) {
    prepared = [
      ...prepared.filter((p) => !Object.hasOwn(edited, p.field.name)),
      ...hostValues(object, edited),
    ];
  }
  // One live record per declared key (ADR 0502); the database's index refuses a race.
  if (object.unique)
    await assertUnique(ctx, object, id, { ...before.values, ...valuesOf(prepared) });
  await assertNoChildJoins(ctx.db, object, valuesOf(prepared));
  // Not moved to a closed location; paths that agree still name one location; a room a live
  // record agrees with keeps its location (ADR 0911). The database's triggers refuse a race.
  await assertLocationRules(ctx, object, id, before.values, {
    ...before.values,
    ...valuesOf(prepared),
  });
  // Who works a shift, a pattern's person or a profile's account: a rosterer's to say (ADR 0626).
  await assertRosterWrite(
    ctx,
    object,
    before.values,
    { ...before.values, ...valuesOf(prepared) },
    by,
  );
  // A shift (or the profile holding the account of some): never one person on two shifts at once,
  // refused naming the other; a shift's warnings (ADR 0621, 0622).
  await staffedWritten(
    ctx,
    object,
    id,
    before.values,
    { ...before.values, ...valuesOf(prepared) },
    { by },
  );
  // A shift that has started is cancelled by someone who rosters, and its checklist run marked
  // with who (ADR 0650, the review of PR #298).
  await checklistRecordWritten(
    ctx,
    object,
    id,
    before.values,
    { ...before.values, ...valuesOf(prepared) },
    by,
  );
  await holderWritten(ctx, object, id, before.values, { ...before.values, ...valuesOf(prepared) });
  // Shifts whose times follow this record move with it (ADR 0751): its own statement copies them,
  // after the host has read that none would put its person on two shifts at once.
  // A write that also cancels them (its cascade) writes their new times after the cascade has
  // moved them, so the copy never claims a time for a shift being cancelled (the review of #419).
  const afterCascade = await followersMoved(
    ctx,
    object,
    id,
    before.values,
    { ...before.values, ...valuesOf(prepared) },
    by,
    outcome.moved?.id,
  );
  const later = prepared.filter((p) => p.own && afterCascade.has(p.field.name));
  const own = prepared.filter((p) => p.own && !afterCascade.has(p.field.name));
  if (own.length || !isCoreObject(object.name)) {
    const table = objectTableOf(object.name);
    if (table) {
      ctx.write(
        CompiledQuery.raw(
          `UPDATE ${table} SET ${[...own.map((p) => `${p.column} = ?`), "updated_at = ?", "updated_by = ?"].join(", ")} WHERE id = ? AND deleted_at IS NULL`,
          [...own.map((p) => p.stored), ctx.now, ctx.user.id, id],
        ),
      );
    }
  }
  ctx.write(...sideWrites(id, prepared), ...outcome.history);
  // A file field's new upload attached, the file it held deleted (ADR 0834, amended 2026-12-16).
  ctx.write(
    ...(await recordFileWrites(
      ctx,
      object,
      id,
      Object.fromEntries(prepared.map((p) => [p.field.name, p.value])),
      before.values,
    )),
  );
  const after = {
    ...before.values,
    ...Object.fromEntries(prepared.map((p) => [p.field.name, p.value])),
  };
  // Places or pool changed: the counter follows, and the database refuses places below what is
  // held and taken, with the numbers (ADR 0431).
  const names = prepared.map((p) => p.field.name);
  const counter = await counterWrite(ctx, object, id, after, names);
  // What it keeps back is settled again around it (ADR 2333).
  const keeps = await settleOnWrite(ctx, object, id, after, names);
  ctx.write(...keeps.before, ...(counter ? [counter] : []), ...keeps.after);
  // A holder's terms follow its record; a spender's move spends or gives back a use (ADR 0493).
  ctx.write(...(await holderWrite(ctx, object, id, before.values, after)));
  ctx.write(...spent.statements);
  // Spenders that read their time or copies from this record follow it (a class rescheduled).
  ctx.write(
    ...(await followSpenders(
      ctx,
      object,
      id,
      after,
      prepared.map((p) => p.field.name),
      by,
    )),
  );
  // Records that follow this one's moves move with it, as the host, in this batch (ADR 0507).
  await moveFollowers(ctx, object, id, outcome.moved?.id);
  if (later.length) {
    ctx.write(
      CompiledQuery.raw(
        `UPDATE ${objectTableOf(object.name)} SET ${later.map((p) => `${p.column} = ?`).join(", ")} WHERE id = ? AND deleted_at IS NULL`,
        [...later.map((p) => p.stored), id],
      ),
    );
  }
  // A series' future records follow it; a closure cancels what it covers (ADR 0500).
  await seriesChanged(ctx, object, id, before.values, after, {
    confirm: options.recurringConfirm,
    from: options.recurringFrom,
    preview: options.recurringPreview,
    handTo: options.recurringHandTo,
  });
  await closureWritten(ctx, object, id, before.values, after, options.recurringConfirm);
  // A published record's old address keeps pointing to it (ADR 0442).
  ctx.write(...(await redirectWrites(ctx, object, id, before.values, after)));
  // Moved out of the states it may be published in: unpublished in this batch (ADR 0810).
  ctx.write(...leavingPublishWrites(object, id, valuesOf(prepared)));
  const timeline = await timelineFor(ctx, object, id, before.values, after, outcome);
  if (
    object.titleField &&
    prepared.some((p) => p.field.name === object.titleField) &&
    !isPrivateRecord(object, after)
  ) {
    const title = after[object.titleField];
    ctx.write(...searchDoc(object.name, id, title == null ? null : String(title)));
  }
  const warnings = warningsOf(ctx, object.name, id);
  ctx.recordChange({
    object: object.name,
    id,
    action: "update",
    before: snapshot(before),
    after,
    ...(timeline ? { timeline } : {}),
    // ADR 0590: what the caller wrote is theirs; what the host wrote (a host write, or values it
    // added) is the host's, or its sources' when it copied them.
    marks: {
      copied: options.copied ?? {},
      hostFilled: Object.keys(after).filter(
        (f) => (by === "host" || !Object.hasOwn(values, f)) && !options.copied?.[f],
      ),
    },
    ...(warnings.length ? { warnings } : {}),
  });
  // The adult who comes with a child: their place follows (ADR 2271). One moved to another time is
  // followed by the record made there.
  if (options.movedInto === undefined) {
    await adultWithChange(ctx, object, id, before.values, after, outcome, by, options.asks);
  }
  return true;
}

/**
 * The state cascade (ADR 0507): when `object`'s record `id` moves into a state an object that
 * follows it names, each of that object's live records pointing at it (in its `from` states)
 * moves to the state given, as the host, in this write's batch, with everything that move does
 * (its place given back, its use returned, its time freed). A follower may be in another
 * extension that requires this one's (ADR 0841). More than the call's budget refuses the move.
 */
async function moveFollowers(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  to: string | undefined,
): Promise<void> {
  if (!to) return;
  const following = followersOf(object.name).filter((f) => Object.hasOwn(f.when, to));
  if (!following.length) return;
  // The record's live claims, read before its followers (ADR 0550): a follower made after this
  // read and before the batch commits (a booking of a class being cancelled) would be missed by
  // the cascade, so the batch checks at commit that the record's counter is what this read, less
  // what the cascade gives back, leaves. Read first, so one made between the two reads is moved.
  // Only when a follower claims places on the record: a pool's counter also counts its members'
  // claims, which this read does not see, and a follower that draws none is caught below
  // (ADR 0841).
  const claiming = following.some(
    (f) => f.object.claims?.object === object.name && f.object.claims.on === f.relation,
  );
  const claims =
    object.capacity && claiming && !ctx.simulation
      ? await ctx.db
          .selectFrom("core_capacity_claim")
          .select(["id", "for_type", "for_id", "quantity"])
          .where("object_type", "=", object.name)
          .where("record_id", "=", id)
          .where("state", "in", ["held", "confirmed"])
          .execute()
      : null;
  // Every follower's records first. The limit is on the whole call (ADR 0841): every object
  // that follows this one, every other parent the call moves, and the cascades the followers' own
  // moves start draw on one budget (a timed move's, the minute cron's tick).
  const budget = followerBudget(ctx);
  const allowed = budget.left;
  const moves: { follower: Follower; target: string; ids: string[] }[] = [];
  let total = 0;
  for (const follower of following) {
    const ids = await followerIds(ctx, follower, id, allowed + 1 - total);
    total += ids.length;
    if (total > allowed) {
      const shared = allowed < FOLLOWERS_MAX;
      throw new ConflictError(
        shared
          ? `${object.label}'s move, with the rest of this change, has more than ${FOLLOWERS_MAX} records to move with it: make the change in smaller parts`
          : `${object.label} has more than ${FOLLOWERS_MAX} records to move with it (${(follower.object.plural ?? "records").toLowerCase()} among them)`,
        {
          rule: "follows_too_many",
          object: follower.object.name,
          ...(shared ? { reason: "budget" } : {}),
        },
      );
    }
    moves.push({ follower, target: follower.when[to] as string, ids });
  }
  budget.left -= total;
  const givenBack = new Set<string>();
  for (const { follower, target, ids } of moves) {
    const fc = follower.object.claims;
    if (claims && fc?.object === object.name && fc.on === follower.relation) {
      const keeps = fc.held.includes(target) || fc.confirmed.includes(target);
      const moving = new Set(ids);
      // A follower moved out of its places gives back each claim it holds.
      if (!keeps) {
        for (const c of claims) {
          if (c.for_type === follower.object.name && moving.has(c.for_id)) givenBack.add(c.id);
        }
      }
      // Its waitlist's holds go back with the last waiter (ADR 0520): when waiters move too.
      const waiting = fc.waitlist?.state;
      if (waiting && follower.from.includes(waiting) && ids.length) {
        const waiters = await followerIds(ctx, { ...follower, from: [waiting] }, id);
        if (waiters.length) {
          for (const c of claims) {
            if (c.for_type === WAITLIST_FOR && c.for_id === follower.object.name) {
              givenBack.add(c.id);
            }
          }
        }
      }
    }
    for (const child of ids) {
      await updateRecord(
        ctx,
        follower.object,
        child,
        { [follower.stateField]: target },
        {
          by: "host",
        },
      );
    }
    // None left behind (ADR 0841): a follower made after the read above and committed before
    // this batch fails it, whatever it claims or does not, so a cancelled event never keeps a
    // crew shift open. Asked again, the move reads it and takes it along.
    const left = ctx.simulation ? null : followerLeftGuard(ctx, follower, id, target);
    if (left) ctx.write(left);
  }
  if (claims) {
    const expected = claims
      .filter((c) => !givenBack.has(c.id))
      .reduce((sum, c) => sum + Number(c.quantity), 0);
    ctx.write(guardStatement("claimed", object.name, id, expected));
  }
}

/**
 * `record.update { while }` (ADR 0865): the record is in `state` when it is read, the write does
 * not move it, and the batch fails if it moves before the write commits (the `unmoved` guard).
 */
async function assertStillIn(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  stored: Record<string, unknown>,
  values: Record<string, unknown>,
  state: string,
): Promise<void> {
  const field = object.states?.field;
  if (!field) {
    throw new ValidationError(`${object.label} has no states: "while" names a state`, {
      field: "while",
    });
  }
  const current = stored[field] ?? null;
  if (field in values && values[field] !== current) {
    throw new ValidationError(`With "while", the write leaves the record's state as it is`, {
      field,
    });
  }
  if (current === null || String(current) !== state) {
    throw new ConflictError(
      `${object.label} is no longer ${state}: its state is ${String(current ?? "empty")}. Nothing was changed.`,
      { reason: "not_in_position", field, while: state, current },
    );
  }
  const row = await ctx.db
    .selectFrom("core_transition_history")
    .select((eb) => eb.fn.countAll<number>().as("n"))
    .where("object_type", "=", object.name)
    .where("record_id", "=", id)
    .executeTakeFirst();
  ctx.write(guardStatement("unmoved", object.name, id, Number(row?.n ?? 0)));
  // And a move that committed between the read of `stored` and that count.
  queueStillInState(ctx, object, id, current);
}

function changedMeanwhile(object: ObjectDefinition, updatedAt: string | null): ConflictError {
  return new ConflictError(
    `This ${object.label.toLowerCase()} was changed somewhere else after you opened it, so your change was not saved. Open it again to see what changed.`,
    { reason: "changed_meanwhile", updatedAt },
  );
}

/**
 * What a `record.update { unchangedSince }` refused at commit says: the same as one refused when
 * it read the record. Null when the record is as the caller read it, so something else refused it.
 */
export async function explainUnchangedSince(
  error: OperationError,
  input: { object: string; id: string; unchangedSince?: string | undefined },
  ctx: HandlerContext,
): Promise<OperationError | null> {
  if (input.unchangedSince === undefined) return null;
  if ((error.details as { reason?: unknown } | undefined)?.reason !== "moved_meanwhile")
    return null;
  const object = requireObject(input.object);
  const now = await loadRecord(ctx, object, input.id);
  if (!now) return new NotFoundError(object.name, input.id);
  return now.updatedAt === input.unchangedSince ? null : changedMeanwhile(object, now.updatedAt);
}

/**
 * `record.update { unchangedSince }` (ADR 0865, amended): the record is as it was when the caller
 * read it, now and at commit. For an extension's records: a core record's stamp does not move when
 * only an extension's fields on it are written, so it cannot answer the question.
 */
function assertUnchangedSince(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  updatedAt: string | null,
  since: string,
): void {
  if (isCoreObject(object.name)) {
    throw new ValidationError(`"unchangedSince" is for an extension's records`, {
      field: "unchangedSince",
    });
  }
  if (updatedAt !== since) throw changedMeanwhile(object, updatedAt);
  queueUnchangedSince(ctx, object, id, since);
}

/**
 * The first locked change a write would make (ADR 0865), or null: a field `lockedIn` the record's
 * state, changed by anyone but the host and the field's own extension's code; or the relation a
 * guarded record holds another by (`states.holds`, ADR 0863), changed by anyone but the host while
 * the record is guarded (the extension's own code included: a hold re-pointed lets go). A value
 * written unchanged is not a change. The keyed import's dry run asks it too.
 */
export function lockedChange(
  ctx: Pick<HandlerContext, "extension">,
  object: ObjectDefinition,
  stored: Record<string, unknown>,
  values: Record<string, unknown>,
  by: Mover,
): { field: string; message: string; state: string } | null {
  const stateField = object.states?.field;
  if (!stateField || by === "host") return null;
  const state = stored[stateField];
  if (typeof state !== "string") return null;
  const label =
    object.fields
      .find((f) => f.name === stateField)
      ?.options?.choices?.find((o) => o.value === state)
      ?.label?.toLowerCase() ?? state;
  const held = object.states?.holds;
  const guarded = held !== undefined && guardedStateTools(object, state) !== null;
  for (const field of object.fields) {
    const locked = field.options?.lockedIn?.includes(state) === true;
    const holding = guarded && field.name === held;
    if ((!locked && !holding) || !(field.name in values)) continue;
    const before = stored[field.name] ?? null;
    const after = values[field.name] ?? null;
    if (sortedJson(before) === sortedJson(after)) continue;
    const own = field.extension !== undefined && ctx.extension?.id === field.extension;
    if (own && !holding) continue;
    return {
      field: field.name,
      state,
      message: `${object.label}'s ${field.label.toLowerCase()} does not change while it is ${label}`,
    };
  }
  return null;
}

/**
 * Refuses a locked change (`lockedChange`), and holds a change of a lockable field at commit: a
 * field locked in some state, changed while the record is in another, is written only if the
 * record has not moved meanwhile (the `unmoved` guard), as `while` and the Trash are.
 */
async function assertUnlocked(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  stored: Record<string, unknown>,
  values: Record<string, unknown>,
  by: Mover,
): Promise<void> {
  const locked = lockedChange(ctx, object, stored, values, by);
  if (locked) {
    throw new ValidationError(locked.message, {
      field: locked.field,
      rule: "field_locked",
      state: locked.state,
    });
  }
  if (!object.states || by === "host") return;
  const lockable = object.fields.some(
    (f) =>
      (f.options?.lockedIn?.length || f.name === object.states?.holds) &&
      f.name in values &&
      sortedJson(stored[f.name] ?? null) !== sortedJson(values[f.name] ?? null),
  );
  if (!lockable) return;
  const row = await ctx.db
    .selectFrom("core_transition_history")
    .select((eb) => eb.fn.countAll<number>().as("n"))
    .where("object_type", "=", object.name)
    .where("record_id", "=", id)
    .executeTakeFirst();
  ctx.write(guardStatement("unmoved", object.name, id, Number(row?.n ?? 0)));
  // And a move that committed between the read of `stored` and that count.
  queueStillInState(ctx, object, id, stored[object.states.field]);
}

/**
 * `record.update { from }` (ADR 0437): the write must move the record out of `from`, and the
 * record must still be there when it is read. Refused as a conflict when it has left it. The
 * move itself is then made from this read or not at all (records/transitions.ts), so of two
 * writes that both expect `from`, exactly one moves the record and the other is refused, however
 * close together they are: what checking a ticket in needs.
 */
function assertMovesFrom(
  object: ObjectDefinition,
  stored: Record<string, unknown>,
  values: Record<string, unknown>,
  from: string,
): void {
  const field = object.states?.field ?? object.stages?.field;
  if (!field) {
    throw new ValidationError(`${object.label} has no states or stages, so "from" means nothing`, {
      field: "from",
    });
  }
  const label = object.fields.find((f) => f.name === field)?.label ?? field;
  const to = values[field];
  if (to === undefined || to === null || String(to) === from) {
    throw new ValidationError(`With "from", the write must move ${label} to another value`, {
      field,
    });
  }
  const current = stored[field] ?? null;
  if (current === null || String(current) !== from) {
    throw new ConflictError(
      `${object.label} is no longer ${from}: its ${label.toLowerCase()} is ${String(current ?? "empty")}. Nothing was changed.`,
      { reason: "not_in_position", field, from, current },
    );
  }
}
