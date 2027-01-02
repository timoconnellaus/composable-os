import { CompiledQuery } from "kysely";
import { isMinor, personFacts } from "../agreements/due.ts";
import { sortedJson } from "../ai/sorted-json.ts";
import { assertHolderCreatable, holderWrite, spenderWrite } from "../allowance/records.ts";
import { assignOwner, recordAssignment } from "../assignment/index.ts";
import { settleOnWrite } from "../capacity/keeps.ts";
import { counterWrite } from "../capacity/records.ts";
import { foldCodeWords } from "../discounts/words.ts";
import { ForbiddenError } from "../errors.ts";
import { objectTableOf } from "../extensions/schema.ts";
import { getObject, listObjects } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { newId } from "../ids.ts";
import { assertFormQuestions, assertSubmissionByHost } from "../intake/declared.ts";
import { loanValues } from "../lends/index.ts";
import { assertLocationRules } from "../locations/index.ts";
import { assertNeeds } from "../needs/write.ts";
import { type HandlerContext, personsTool } from "../operation.ts";
import { assertMayChangeMustRead } from "../records/acknowledge.ts";
import { assertDocumentRules } from "../records/document-rules.ts";
import { assertMayChangeGatedStages } from "../records/host-facts.ts";
import { applyTransition, callerMover } from "../records/lifecycle.ts";
import { recordFileWrites } from "../records/record-files.ts";
import { redirectWrites, slugsForCreate } from "../records/slug.ts";
import type { StageCache } from "../records/stages.ts";
import { resolveStateRequest } from "../records/states.ts";
import type { Mover } from "../records/transitions.ts";
import { assertUnique, foldUniqueValues } from "../records/unique.ts";
import { assertRuleValues, closureWritten, seriesCreated } from "../recurring/index.ts";
import { repeatMade } from "../repeats/made.ts";
import { type ChangeMarks, CREATED, type MarkSource } from "../routine-mail/marks.ts";
import { assertLengthOfKind, hostRoomFor, openShiftSources } from "../staffing/free.ts";
import {
  assertFollowerRoom,
  assertRosterWrite,
  staffedWritten,
  warningsOf,
} from "../staffing/index.ts";
import { stockCounterInsert } from "../stock/index.ts";
import { assertNoChildJoins } from "../visibility/circle.ts";
import { assertPrivateWriter, isPrivateRecord } from "../visibility/index.ts";
import { adultWithNew } from "./record-adult.ts";
import { applyDefaults, declaredDefaults, settingDefaults, titleOf } from "./record-defaults.ts";
import type { ReferenceCache } from "./record-references.ts";
import { loadRecord } from "./record-shape.ts";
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
  withoutFollowedDefaults,
  withValues,
} from "./record-values.ts";

/**
 * Queues the writes that create one record of an extension object (validation, the object's
 * lifecycle and its history, search, audit) and returns its id. record.create and the record CSV
 * import share it. `by` is who creates it: the caller unless platform code says `host`.
 */
export async function createRecord(
  ctx: HandlerContext,
  object: ObjectDefinition,
  values: Record<string, unknown>,
  options: {
    cache?: StageCache;
    checkReferences?: boolean;
    /** The ids this call already found live (record.createMany's records share one). */
    references?: ReferenceCache;
    assignmentTimeline?: boolean;
    by?: Mover;
    /** A closure's create cancelling records with places taken: their count, confirmed. */
    recurringConfirm?: number | undefined;
    /** Fields the visibility seam itself sets for a customer (`guardians.madeBy`, ADR 0540). */
    seamSet?: ReadonlySet<string>;
    /** Read-only fields the customer's tool sets through the seam (its customerFields). */
    toolSet?: ReadonlySet<string>;
    /** Fields the host copies from other records (ADR 0590): their marks are the sources'. */
    copied?: Record<string, MarkSource[]>;
    /** Fields the host generates itself, not anyone's words (a ticket's code): `default`. */
    generated?: readonly string[];
    /** The record import writes it (`record.import`): someone moving over (issue #281). */
    imported?: boolean;
    /** Whose own word the host acts on: see `TransitionOptions.asks`. */
    asks?: Mover | undefined;
    /** The host makes it for its Person, asked what their own press of Book would be (ADR 2260). */
    asPerson?: boolean;
    /**
     * The record made with it for the adult who comes with a child (ADR 2271): what the host sets on
     * it besides (its price and gear on a paid class), and told its id.
     */
    adult?: { values: Record<string, unknown>; made: (id: string) => void };
  } = {},
): Promise<string> {
  // Only the door makes a submission (ADR 0720), whoever asks and by whatever path.
  assertSubmissionByHost(object, options.by);
  const requester = options.by ?? (object.states?.requests ? callerMover(ctx) : undefined);
  // A move asked for by name (`cancel`) becomes the state the host picks (ADR 0503).
  const asked = requester
    ? await resolveStateRequest(ctx, object, null, values, requester)
    : values;
  // The stages a host fact gates are an admin's, in person (ADR 0750).
  assertMayChangeGatedStages(ctx, object, options.by);
  // Who must read a record staff confirm is a person's choice (ADR 0702).
  if (options.by !== "host") await assertMayChangeMustRead(ctx, object, null, asked, null);
  // What an order line grants, given by a person's tool instead (a pass by hand, ADR 0513): its
  // dates are the host's, as a paid line's are, and an intro offer's one per Person is used.
  const handed =
    options.by !== "host" && personsTool(ctx, object.extension) !== null && isGranted(object)
      ? await (await import("../orders/grants.ts")).handGrantValues(ctx, object, asked)
      : await loanValues(
          ctx,
          object,
          asked,
          options.by ?? callerMover(ctx),
          options.imported === true,
        );
  // A slug left empty is made from the title; one given must be free (ADR 0442).
  const withDefaults = await slugsForCreate(
    ctx,
    object,
    withoutFollowedDefaults(object, handed, await applyDefaults(ctx, object, handed)),
  );
  let prepared = await followedValues(
    ctx,
    object,
    await prepareValues(
      ctx,
      object,
      // A code word is kept folded, long enough and one of its kind (ADR 0940); a folded unique
      // rule's text is trimmed and upper case (ADR 0864).
      await foldCodeWords(
        ctx,
        object,
        null,
        foldUniqueValues(object, foldPlaceValues(object, withDefaults, {})),
      ),
      "create",
      { ...options, defaulted: declaredDefaults(object, handed) },
    ),
  );
  // At most so many shifts follow one record's times (ADR 0751), counted when one is made.
  await assertFollowerRoom(ctx, object, null, valuesOf(prepared));
  assertOneOf(object, valuesOf(prepared));
  assertDiffer(object, valuesOf(prepared));
  // A document's declared rules on its content (ADR 1340).
  assertDocumentRules(object, valuesOf(prepared), null, "write");
  await assertNeeds(ctx.db, object, valuesOf(prepared));
  assertPlaceValues(object, valuesOf(prepared), new Set(Object.keys(valuesOf(prepared))));
  assertRuleValues(object, valuesOf(prepared));
  // A form's questions, with its anonymous flag and destination (ADR 0720).
  assertFormQuestions(object, valuesOf(prepared));
  // No owner given: assignment rules choose one, in this same insert (ADR 0246).
  const ownerField = object.ownerField;
  const assignment =
    ownerField && (withDefaults[ownerField] === undefined || withDefaults[ownerField] === null)
      ? await assignOwner(ctx, object, { get: (field) => valuesOf(prepared)[field] ?? null })
      : null;
  if (ownerField && assignment?.ownerId) {
    prepared = [
      ...prepared.filter((p) => p.field.name !== ownerField),
      ...hostValues(object, { [ownerField]: assignment.ownerId }),
    ];
  }
  assertChoiceRequirements(object, prepared, valuesOf(prepared));
  // A booked shift with no room named takes the first of its kind's rooms free then (ADR 0764).
  await assertLengthOfKind(ctx, object, valuesOf(prepared));
  const room = await hostRoomFor(ctx, object, valuesOf(prepared));
  if (room && object.occupies) {
    const thing = object.occupies.thing;
    prepared = [
      ...prepared.filter((p) => p.field.name !== thing),
      ...hostValues(object, { [thing]: room }),
    ];
  }
  const table = objectTableOf(object.name) as string;
  const id = newId("record");
  const by = options.by ?? callerMover(ctx);
  // Passes and memberships are granted or made by staff, never by a customer (ADR 0494).
  assertHolderCreatable(object, by);
  // A place every week (ADR 2260): of a class that is on, by someone who may set one.
  const repeated = await repeatMade(ctx, object, valuesOf(prepared), by);
  if (Object.keys(repeated).length) {
    prepared = [
      ...prepared.filter((p) => !Object.hasOwn(repeated, p.field.name)),
      ...hostValues(object, repeated),
    ];
  }
  const outcome = await applyTransition(ctx, object, id, null, valuesOf(prepared), {
    by,
    cache: options.cache,
    imported: options.imported,
    asPerson: options.asPerson,
    asks: options.asks,
  });
  // A spender entering a spend state spends a use (ADR 0493): the host's values on it (the
  // holder spent from, what it copies) go in this insert, the use after it.
  const spent = await spenderWrite(ctx, object, id, null, valuesOf(prepared), outcome, by);
  prepared = withHostValues(prepared, withValues(outcome, spent.values), object);
  // One live record per declared key (ADR 0502); the database's index refuses a race.
  await assertUnique(ctx, object, id, valuesOf(prepared));
  // A child is never put in a group whose people chat (ADR 2190), whoever adds them.
  await assertNoChildJoins(ctx.db, object, valuesOf(prepared));
  // Not at a closed location; two paths that agree name one location (ADR 0911). The database's
  // triggers refuse a race.
  await assertLocationRules(ctx, object, id, null, valuesOf(prepared));
  // Who works a shift, or a pattern's person: a rosterer's to say (ADR 0626).
  await assertRosterWrite(ctx, object, null, valuesOf(prepared), by);
  // A shift: never one person on two at once, refused naming the other; its warnings (ADR 0621).
  await staffedWritten(ctx, object, id, null, valuesOf(prepared), { by });
  // A private record is its customer's to make (ADR 2030), or who looks after them's (ADR 2320).
  await assertPrivateWriter(ctx, object, valuesOf(prepared));
  await assertAdult(ctx, object, valuesOf(prepared));
  const own = prepared.filter((p) => p.own);
  const columns = ["id", "created_at", "updated_at", "created_by", ...own.map((p) => p.column)];
  ctx.write(
    CompiledQuery.raw(
      `INSERT INTO ${table} (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`,
      [id, ctx.now, ctx.now, ctx.user.id, ...own.map((p) => p.stored)],
    ),
    ...sideWrites(id, prepared),
    ...outcome.history,
  );
  // Its file fields' uploads attached to it (ADR 0834, amended 2026-12-16).
  ctx.write(...(await recordFileWrites(ctx, object, id, valuesOf(prepared), null)));
  // The record's capacity counter (ADR 0431), after the record it belongs to.
  const counter = await counterWrite(ctx, object, id, valuesOf(prepared), "create");
  if (counter) ctx.write(counter);
  const keeps = await settleOnWrite(ctx, object, id, valuesOf(prepared), "create");
  ctx.write(...keeps.after);
  // A stock record's counter, with nothing on hand: stock comes only by movements (ADR 0680).
  if (object.stock) {
    ctx.write(stockCounterInsert(object.name, id, ctx.now, object.stock.startsOff));
  }
  // A holder's terms, and a spender's use (ADR 0493).
  ctx.write(...(await holderWrite(ctx, object, id, null, valuesOf(prepared))));
  ctx.write(...spent.statements);
  const title = prepared.find((p) => p.field.name === object.titleField)?.value;
  // The search finds no private record.
  if (!isPrivateRecord(object, valuesOf(prepared))) {
    ctx.write(...searchDoc(object.name, id, title == null ? null : String(title)));
  }
  ctx.write(...(await redirectWrites(ctx, object, id, null, valuesOf(prepared))));
  // A new series is due now; a new closure cancels what it covers (ADR 0500).
  seriesCreated(ctx, object, id, valuesOf(prepared));
  await closureWritten(ctx, object, id, null, valuesOf(prepared), options.recurringConfirm);
  const assigned = assignment
    ? recordAssignment(ctx, object, id, assignment, {
        timeline: options.assignmentTimeline !== false,
      })
    : undefined;
  const after = valuesOf(prepared);
  const warnings = warningsOf(ctx, object.name, id);
  ctx.recordChange({
    object: object.name,
    id,
    action: "create",
    after,
    assignment: assigned,
    marks: await createMarks(
      ctx,
      object,
      values,
      withDefaults,
      after,
      by,
      options.copied,
      options.generated,
    ),
    ...(warnings.length ? { warnings } : {}),
  });
  // The adult who comes with a child has theirs in this batch too (ADR 2271).
  await adultWithNew(ctx, object, after, outcome.placeFor ?? null, by, options.adult);
  return id;
}

/**
 * Who stands behind a new record's values (ADR 0590): what the caller gave is the caller's; a
 * title taken from a related record (`titleDefault`) and a moved booking's values (`movedFrom`)
 * carry their sources' marks; a declared default is a default; everything else the host filled
 * (and everything a host write sets) is the host's.
 */
async function createMarks(
  ctx: HandlerContext,
  object: ObjectDefinition,
  given: Record<string, unknown>,
  withDefaults: Record<string, unknown>,
  after: Record<string, unknown>,
  by: Mover,
  copiedIn: Record<string, MarkSource[]> | undefined,
  generated: readonly string[] = [],
): Promise<ChangeMarks> {
  const filled = (v: unknown) => v !== undefined && v !== null && v !== "";
  const copied: Record<string, MarkSource[]> = { ...(copiedIn ?? {}) };
  const titleField = object.titleField;
  if (
    titleField &&
    object.titleDefault &&
    !filled(given[titleField]) &&
    filled(after[titleField])
  ) {
    for (const name of object.titleDefault.from) {
      const to = object.fields.find((f) => f.name === name)?.options?.to;
      const target = to ? getObject(to) : undefined;
      const relatedId = withDefaults[name];
      if (!to || !target || typeof relatedId !== "string" || !relatedId) continue;
      const field = target.titleField ?? (to === "person" ? "displayName" : "name");
      copied[titleField] = [
        { object: to, id: relatedId, field, value: await titleOf(ctx, to, relatedId) },
      ];
      break;
    }
  }
  // A move (ADR 0551): the new record's values that are the old one's carry the old one's marks.
  const moved =
    object.allowance?.kind === "spender" ? object.allowance.movedFrom?.field : undefined;
  const oldId = moved ? after[moved] : undefined;
  if (moved && typeof oldId === "string") {
    const old = await loadRecord(ctx, object, oldId);
    for (const [field, value] of Object.entries(after)) {
      if (field === moved || !old || copied[field]) continue;
      if (sortedJson(old.values[field] ?? null) === sortedJson(value ?? null)) {
        copied[field] = [{ object: object.name, id: oldId, field, value }];
      }
    }
    copied[CREATED] = [{ object: object.name, id: oldId, field: CREATED, value: "" }];
  }
  // A default taken from an extension setting is the setting's writer's: a default only when the
  // setting is one a person approves (ADR 0552), else the host's (an AI may write settings).
  const fromSetting = new Set(await settingDefaults(ctx, object, given, withDefaults));
  const defaulted = Object.keys(after).filter(
    (f) =>
      generated.includes(f) ||
      (!filled(given[f]) &&
        filled(withDefaults[f]) &&
        !copied[f] &&
        !fromSetting.has(f) &&
        by !== "host"),
  );
  const hostFilled = Object.keys(after).filter(
    (f) => (by === "host" || !Object.hasOwn(given, f)) && !copied[f] && !defaulted.includes(f),
  );
  const derived = await openShiftSources(ctx, object, after, by);
  return { copied, derived, hostFilled, defaulted };
}

/** No private record of an object for adults (`customer.adults`, ADR 2320) is made for a child. */
async function assertAdult(
  ctx: HandlerContext,
  object: ObjectDefinition,
  values: Readonly<Record<string, unknown>>,
): Promise<void> {
  if (!object.customer?.adults || !isPrivateRecord(object, values)) return;
  const owner = values[object.customer.field];
  if (typeof owner === "string" && !isMinor(await personFacts(ctx.db, owner, ctx.now))) return;
  throw new ForbiddenError(`${object.plural} are for adults only`, { rule: "adults_only" });
}

/** Whether an object is what some sellable object's paid line grants (ADR 0435). */
function isGranted(object: ObjectDefinition): boolean {
  return listObjects().some((o) => o.sellable?.grants?.object === object.name);
}
