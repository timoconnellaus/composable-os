// Live topics (stage 83 step 1, ADR 1030): what a socket listens to, and what a commit announces.
//
// A topic is a record kind's declared live field and a value: `programs.session.person=per_1`.
// The object declares which fields are topics (`live: ["person"]`, a relation to one record or a
// user field); a write announces them with a notice in its own transaction (stage 74, notice.ts),
// from the records it changed, before and after both (a session moved from one person to another
// tells both). No pack hooks a
// write (ADR 0404). A read grants a topic only by naming it in its answer (`ctx.live.watch`), so a
// topic is never something its holder could not read.

import { getObject } from "../fields/index.ts";
import type { RecordChange } from "../operation.ts";

/** At most this many topics in one ticket, and announced by one commit. */
export const LIVE_TOPICS_MAX = 200;
/** The longest topic accepted. */
export const LIVE_TOPIC_MAX_LENGTH = 200;

/** The topic of `object`'s live field `field` holding `value`. */
export function liveTopic(object: string, field: string, value: string): string {
  return `${object}.${field}=${value}`;
}

/**
 * The topic of a screen's showing (stage 83 step 4, ADR 1032): announced when staff or the screen
 * change what it shows, granted only by the screen's own `screen.current`.
 */
export function screenTopic(deviceId: string): string {
  return `screen.device=${deviceId}`;
}

/** The fields `object` declares live (empty for an object that declares none, or unknown). */
export function liveFieldsOf(object: string): readonly string[] {
  return getObject(object)?.live ?? [];
}

/** A topic value: an id or a number as text, never empty, never a record's content. */
function topicValue(value: unknown): string | null {
  if (typeof value === "string") return value.length > 0 && value.length <= 100 ? value : null;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return null;
}

/**
 * Why `ctx.live.watch(object, field, value)` is refused, or null: the field must be one the
 * object declares live, and the value an id (or a number).
 */
export function liveWatchProblem(object: string, field: string, value: unknown): string | null {
  if (!liveFieldsOf(object).includes(field)) {
    return `${object} does not declare ${field} live, so a read cannot watch it`;
  }
  if (topicValue(value) === null) return `A live value is an id: ${object}.${field} was given none`;
  return null;
}

/**
 * The topics a commit announces: each changed record's declared live fields, the value before
 * and the value after. A change kept from the whole staff (`restricted`, ADR 0830) announces
 * nothing, as it starts no automation.
 */
export function commitTopics(changes: readonly RecordChange[]): string[] {
  const topics = new Set<string>();
  for (const change of changes) {
    if (change.restricted) continue;
    const fields = liveFieldsOf(change.object);
    if (!fields.length) continue;
    for (const field of fields) {
      const values = [
        change.before?.[field],
        change.after?.[field],
        change.diff?.[field]?.before,
        change.diff?.[field]?.after,
      ];
      for (const raw of values) {
        const value = topicValue(raw);
        if (value !== null) topics.add(liveTopic(change.object, field, value));
      }
    }
  }
  return [...topics].slice(0, LIVE_TOPICS_MAX);
}

/** Whether `topic` is shaped as a topic (a relayed one, or one a notice names). */
export function isLiveTopic(topic: unknown): topic is string {
  return (
    typeof topic === "string" &&
    topic.length <= LIVE_TOPIC_MAX_LENGTH &&
    /^[a-z][a-zA-Z0-9]*(\.[a-z][a-zA-Z0-9]*)+=[^\s]+$/.test(topic)
  );
}
