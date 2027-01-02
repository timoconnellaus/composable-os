// Automation events (ADR 0130; jobs since stage 68 step 8). The pipeline turns an operation's record
// changes into event messages, enqueued as jobs in the change's own batch, the changes chunked (at most
// EVENT_CHANGES_PER_MESSAGE per message and QUEUE_MESSAGE_MAX_BYTES per message), message ids
// `<auditId>:<chunk>` so a redelivery is recognisable, and every message tagged with its origin
// (cascade depth, chain, bulk). Reads, refusals, failures and test-mode calls emit nothing.

import type { CrmDb } from "@composable-os/db";
import type { RecordEventType } from "@composable-os/sdk";
import { capValue } from "../approvals/caps.ts";
import { diffRecords, type FieldDiff } from "../diff.ts";
import { signalsOf } from "../journeys/signals.ts";
import { liveNoticeStatements } from "../live/notice.ts";
import type { RecordChange } from "../operation.ts";
import type { Actor, Origin, OutsideActor } from "../principals.ts";
import { AUTOMATION_EVENT_RULES, enqueueStatements } from "../queue/jobs.ts";
import {
  type ApprovalDecidedMessage,
  type AutomationQueueMessage,
  EVENT_CHANGES_PER_MESSAGE,
  type EventOrigin,
  type EventSink,
  QUEUE_MESSAGE_MAX_BYTES,
  type RecordEventChange,
  type RecordEventMessage,
} from "./types.ts";

const ACTIONS: Partial<Record<RecordChange["action"], RecordEventType>> = {
  create: "created",
  update: "updated",
  delete: "deleted",
  restore: "restored",
  // A merge keeps the winner (updated); the loser's delete is recorded as its own change.
  merge: "updated",
  // erase: the record is gone for good; nothing can run against it.
};

/** The record event of one change, or null when it emits none. Diff values are capped. */
export function recordEventChange(change: RecordChange): RecordEventChange | null {
  // A note kept from the whole staff is nothing an automation hears of (stage 56, ADR 0830).
  // What it was for a Person is heard all the same, with nothing of the record's own.
  if (change.restricted) {
    if (!change.signals?.length) return null;
    const { signals } = change;
    return {
      object: change.object,
      id: change.id,
      action: "updated",
      ...signalled({ ...change, signals }),
    };
  }
  let action = ACTIONS[change.action];
  if (!action) return null;
  if (action === "updated") {
    const diff = change.diff ?? diffRecords(change.before, change.after);
    // A soft delete recorded as an update of deletedAt is a delete.
    const deletedAt = diff.deletedAt;
    if (deletedAt?.after) action = "deleted";
    else if (deletedAt?.before && !deletedAt.after) action = "restored";
    const capped: FieldDiff = {};
    for (const [field, values] of Object.entries(diff)) {
      capped[field] = { before: capValue(values.before), after: capValue(values.after) };
    }
    return { object: change.object, id: change.id, action, diff: capped, ...signalled(change) };
  }
  return { object: change.object, id: change.id, action, ...signalled(change) };
}

/** The journey signals a change was, for `signal` triggers; nothing when it was none. */
function signalled(change: RecordChange): Pick<RecordEventChange, "signals"> {
  const signals = signalsOf([change]).map((row) => ({
    id: row.signal,
    person: row.person,
    ...(row.replaces ? { replaces: row.replaces } : {}),
    ...(row.words ? { words: row.words } : {}),
  }));
  return signals.length ? { signals } : {};
}

/** Is this operation a bulk one (imports, *Many, backfills): its events skip most automations. */
export function isBulkOperation(name: string, bulkSize: number): boolean {
  return (
    bulkSize > 1 || name.endsWith("Many") || name.startsWith("import.") || isImportOperation(name)
  );
}

/**
 * Is this the import door (`record.import`, ADR 0470; `person.import` and `organisation.import`,
 * ADR 1760): what it writes was done before, elsewhere,
 * so its events start no automation (not even one that takes bulk changes) and send no message. A
 * demo's history (`demo.records`) is the same: it never happened, so nobody is told of it.
 */
export function isImportOperation(name: string): boolean {
  return (
    name === "record.import" ||
    name === "person.import" ||
    name === "organisation.import" ||
    name === "demo.records"
  );
}

export function eventOriginOf(input: {
  actor: Actor | OutsideActor;
  userId: string;
  origin: Origin;
  operation: string;
  auditId: string;
  bulk: boolean;
}): EventOrigin {
  const o = input.origin;
  return {
    actor: input.actor,
    userId: input.userId,
    surface: o.surface,
    operation: input.operation,
    rootEventId: o.rootEventId ?? input.auditId,
    depth: o.depth ?? 0,
    chain: o.chain ?? [],
    ...(o.automationId ? { automationId: o.automationId } : {}),
    ...(o.runId ? { runId: o.runId } : {}),
    ...(o.sessionId ? { sessionId: o.sessionId } : {}),
    bulk: input.bulk,
    ...(isImportOperation(input.operation) ? { imported: true as const } : {}),
  };
}

/**
 * One operation's changes as record messages: at most EVENT_CHANGES_PER_MESSAGE changes and
 * QUEUE_MESSAGE_MAX_BYTES per message, in order.
 */
export function recordEventMessages(
  auditId: string,
  at: string,
  origin: EventOrigin,
  changes: readonly RecordChange[],
): RecordEventMessage[] {
  const events = changes.map(recordEventChange).filter((c): c is RecordEventChange => c !== null);
  const messages: RecordEventMessage[] = [];
  const base = JSON.stringify({ v: 1, kind: "record", id: `${auditId}:000`, at, origin }).length;
  let chunk: RecordEventChange[] = [];
  let bytes = base;
  const flush = () => {
    if (!chunk.length) return;
    messages.push({
      v: 1,
      kind: "record",
      id: `${auditId}:${messages.length}`,
      at,
      origin,
      changes: chunk,
    });
    chunk = [];
    bytes = base;
  };
  for (const event of events) {
    const size = JSON.stringify(event).length + 1;
    if (
      chunk.length >= EVENT_CHANGES_PER_MESSAGE ||
      (chunk.length && bytes + size > QUEUE_MESSAGE_MAX_BYTES)
    ) {
      flush();
    }
    // A single change larger than a message keeps only what matters for matching: the fields.
    chunk.push(
      size > QUEUE_MESSAGE_MAX_BYTES
        ? {
            ...event,
            diff: Object.fromEntries(
              Object.keys(event.diff ?? {}).map((f) => [f, { before: null, after: null }]),
            ),
          }
        : event,
    );
    bytes += Math.min(size, QUEUE_MESSAGE_MAX_BYTES);
  }
  flush();
  return messages;
}

/** Approval decision messages, one per decided action. */
export function approvalDecidedMessages(
  at: string,
  origin: EventOrigin,
  decisions: readonly {
    actionId: string;
    changeSetId: string;
    operation: string;
    decision: ApprovalDecidedMessage["decision"];
    decidedBy: string | null;
    records: { object: string; id: string }[];
    actionOrigin: Origin;
  }[],
): ApprovalDecidedMessage[] {
  return decisions.map((d) => ({
    v: 1,
    kind: "approval",
    id: `${d.actionId}:${d.decision}`,
    at,
    actionId: d.actionId,
    changeSetId: d.changeSetId,
    operation: d.operation,
    decision: d.decision,
    decidedBy: d.decidedBy,
    records: d.records.slice(0, 100),
    actionOrigin: d.actionOrigin,
    origin,
  }));
}

/** The job kind an automation event is enqueued as (the queue's AUTOMATION_EVENT_RULES). */
export const AUTOMATION_EVENT_KIND = AUTOMATION_EVENT_RULES.name;

/**
 * The client's queue as an EventSink: one `automation-event` job per message in the caller's
 * batch, and the notice that wakes the worker for `scope` (the client's, `jobScopeOf`) on commit;
 * and a commit's live topics as notices for `scope` (stage 74), in the same batch.
 */
export function jobsEventSink(scope: string): EventSink {
  return {
    announce: (topics) => liveNoticeStatements(scope, topics),
    statements(db, messages, now) {
      return enqueueStatements(
        db,
        messages.map((message) => ({ kind: AUTOMATION_EVENT_KIND, payload: message })),
        { clientId: scope, now: new Date(now) },
      );
    },
  };
}

/** A sink for tests: enqueues nothing, and keeps every message once its batch committed. */
export function memoryEventSink(): EventSink & {
  messages: AutomationQueueMessage[];
  sends: number;
  committed(messages: readonly AutomationQueueMessage[]): void;
} {
  const sink = {
    messages: [] as AutomationQueueMessage[],
    sends: 0,
    statements: () => [],
    committed(messages: readonly AutomationQueueMessage[]) {
      sink.sends += 1;
      sink.messages.push(...messages);
    },
  };
  return sink;
}

/**
 * Enqueues events decided outside a change's batch (an approval's decision, an expiry) in a batch
 * of their own. Never fails the caller: what decided them is committed; a lost event is logged.
 */
export async function emitEvents(
  db: CrmDb,
  sink: EventSink | undefined,
  messages: AutomationQueueMessage[],
  now: string = new Date().toISOString(),
): Promise<void> {
  if (!sink || !messages.length) return;
  try {
    const statements = sink.statements(db, messages, now);
    if (statements.length) await db.batch(statements);
    sink.committed?.(messages);
  } catch (error) {
    console.error("automation events: enqueue failed", messages[0]?.id, error);
  }
}
