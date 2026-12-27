// What the staff path (pipeline.ts) and the outside path (outside.ts) both work out for a write's
// batch: its object, its timeline activities, its live topics and its marked changes.

import type { CrmDb } from "@composable-os/db";
import { ruleCode } from "@composable-os/db/errors";
import type { Compilable } from "kysely";
import type { FieldDiff } from "../diff.ts";
import { toOperationError } from "../errors.ts";
import { getObject, isCoreObject } from "../fields/index.ts";
import { commitTopics, isLiveTopic } from "../live/topics.ts";
import type { AnyOperation, RecordChange, SystemActivityInput } from "../operation.ts";
import type { Actor, OutsideActor } from "../principals.ts";
import type { MarkedChange } from "../routine-mail/marks.ts";

/** A commit's live topics: its own changes' and the relayed ones, none in test mode. */
export function announcedTopics(
  changes: readonly RecordChange[],
  relayed: readonly string[],
  simulated: boolean,
): string[] {
  if (simulated) return [];
  return [...new Set([...commitTopics(changes), ...relayed.filter(isLiveTopic)])];
}

/** The object an operation reads or writes, for extension permission checks. */
export function operationObject(op: AnyOperation, input: unknown): string | null {
  // state.resolve reads one object's record as the write would (ADR 0507): granted by object.
  // party.* is about the record it names (ADR 1141): granted by its object, as record.* is.
  if (
    op.name.startsWith("record.") ||
    op.name.startsWith("my.") ||
    op.name.startsWith("party.") ||
    // recurring.* changes the series, closure or record it names: granted by its object too.
    op.name.startsWith("recurring.") ||
    // waitlist.* moves, asks and answers for the waiting record it names (ADR 0520).
    op.name.startsWith("waitlist.") ||
    // misses.* is about the object with the cancel rule it names (ADR 2240).
    op.name.startsWith("misses.") ||
    op.name === "state.resolve"
  ) {
    const object = (input as { object?: unknown } | null)?.object;
    return typeof object === "string" ? object : null;
  }
  const prefix = op.name.split(".")[0] ?? "";
  return isCoreObject(prefix) ? prefix : null;
}

export function activityStatements(
  db: CrmDb,
  author: { userId: string | null; actor: Actor | OutsideActor },
  now: string,
  id: string,
  activity: SystemActivityInput,
  /** At a carried clock (ADR 1060): the real time, which the row is created at. */
  realNow?: string,
): Compilable[] {
  const statements: Compilable[] = [
    db.query.insertInto("core_activity").values({
      id,
      type: "system",
      subject: activity.subject,
      body: activity.body ?? null,
      payload: JSON.stringify(activity.payload),
      occurred_at: activity.occurredAt ?? now,
      author_user_id: author.userId,
      // core_activity.author_actor predates the extension actor; extension posts are `system`,
      // and so are posts from a customer's, the public's, a device's or a practitioner's call (no
      // staff user wrote them).
      author_actor:
        author.actor === "extension" ||
        author.actor === "customer" ||
        author.actor === "public" ||
        author.actor === "device" ||
        author.actor === "practitioner"
          ? "system"
          : author.actor,
      created_at: realNow ?? now,
      updated_at: realNow ?? now,
    }),
  ];
  const links = [
    ...new Map(activity.links.map((l) => [`${l.object}:${l.id}`, l] as const)).values(),
  ];
  if (links.length) {
    statements.push(
      db.query
        .insertInto("core_activity_links")
        .values(links.map((l) => ({ activity_id: id, object_type: l.object, record_id: l.id }))),
    );
  }
  return statements;
}

/** Field changes flagged `track: "timeline"` become a system activity on the record. */
export function timelineActivity(
  operation: string,
  change: RecordChange,
  diff: FieldDiff,
): SystemActivityInput | null {
  if (change.action !== "update") return null;
  const object = getObject(change.object);
  if (!object) return null;
  const tracked = object.fields.filter((f) => f.track === "timeline" && f.name in diff);
  if (!tracked.length) return null;
  const labels = tracked.map((f) => f.label);
  const display = change.timeline?.labels ?? {};
  return {
    subject: change.timeline?.subject ?? `${labels.join(", ")} changed`,
    payload: {
      kind: "field_change",
      operation,
      object: change.object,
      recordId: change.id,
      changes: tracked.map((f) => ({
        field: f.name,
        label: f.label,
        before: diff[f.name]?.before ?? null,
        after: diff[f.name]?.after ?? null,
        ...(display[f.name]
          ? {
              beforeLabel: display[f.name]?.before ?? null,
              afterLabel: display[f.name]?.after ?? null,
            }
          : {}),
      })),
    },
    links: change.timeline?.links ?? [{ object: change.object, id: change.id }],
  };
}

/**
 * The database refused an automatic discount's use past its limit (migration 0953, ADR 0693):
 * another order took the last one at the same moment. The buyer typed no code for it, so the
 * call is priced again once rather than refused.
 */
export function isDealTaken(error: unknown): boolean {
  return ruleCode(error) === "core_discount_use_auto_limit";
}

/** A record the call moves, or judged a rule on, was moved by another write before it committed. */
export function isMovedMeanwhile(error: unknown): boolean {
  const { details } = toOperationError(error);
  return (details as { reason?: unknown } | undefined)?.reason === "moved_meanwhile";
}

/**
 * The database refused a booking past one of a Person's limits (migration 2330, ADR 2131): another
 * of theirs committed a moment before. Read again, the refusal says which and how many they have.
 */
export function isLimitPassed(error: unknown): boolean {
  return ruleCode(error)?.startsWith("core_limit_") ?? false;
}

/** A recorded change as its marks need it: each field's value after it. */
export function markedChange(change: RecordChange, diff: FieldDiff): MarkedChange {
  const after = Object.fromEntries(Object.entries(diff).map(([k, v]) => [k, v.after]));
  const before = Object.fromEntries(Object.entries(diff).map(([k, v]) => [k, v.before]));
  return {
    object: change.object,
    id: change.id,
    action: change.action,
    after,
    before,
    marks: change.marks,
  };
}
