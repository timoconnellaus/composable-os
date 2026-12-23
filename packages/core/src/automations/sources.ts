// Trigger sources (ADR 0130): one per queue message kind, each turning a message into run
// candidates for the enabled automations whose trigger it fires. Matching is pure over the message
// and the automations; the consumer (cos-runner) then applies the rails and the conditions.
//
// Stage 6b registers a source for `integration` messages (trigger types `webhook`, `syncEvent`)
// with `registerTriggerSource`; nothing else in the consumer changes.
import type { ValueMatch } from "@composable-os/sdk";
import { sameJson } from "../ai/sorted-json.ts";
import { getObject } from "../fields/index.ts";
import type {
  ApprovalDecidedMessage,
  AutomationDefinition,
  AutomationQueueMessage,
  RecordEventMessage,
  RunCandidate,
  TriggerSource,
} from "./types.ts";

/** Does `value` satisfy a fieldChanged `from` / `to`? Stage types compare the stage's type. */
export function valueMatches(
  match: ValueMatch | undefined,
  value: unknown,
  stageType: unknown,
): boolean {
  if (match === undefined) return true;
  if (match !== null && typeof match === "object") {
    if ("in" in match) return match.in.some((m) => sameJson(m, value));
    return stageType === match.stageType;
  }
  return sameJson(match, value);
}

function usesStageType(match: ValueMatch | undefined): boolean {
  return match !== null && typeof match === "object" && "stageType" in match;
}

/**
 * Records changed: `record` and `fieldChanged` triggers, and `signal` triggers for the journey
 * signals a change was (the trigger record is the signal's Person).
 */
export const recordTriggerSource: TriggerSource<RecordEventMessage> = {
  kind: "record",
  triggerTypes: ["record", "fieldChanged", "signal"],
  match(message, automations) {
    const out: RunCandidate[] = [];
    for (const change of message.changes) {
      for (const automation of automations) {
        const trigger = automation.spec.trigger;
        if (trigger.type === "signal") {
          if (message.origin.imported) continue;
          if (message.origin.bulk && !trigger.includeBulk) continue;
          for (const signal of change.signals ?? []) {
            if (trigger.signals && !trigger.signals.includes(signal.id)) continue;
            out.push({
              automation,
              idempotencyKey: `${message.id}:${change.id}:${signal.id}`,
              record: { object: "person", id: signal.person },
              signal: {
                id: signal.id,
                record: {
                  object: change.object,
                  id: change.id,
                  ...(signal.replaces ? { replaces: signal.replaces } : {}),
                },
                ...(signal.words ? { words: signal.words } : {}),
              },
            });
          }
          continue;
        }
        if (trigger.type !== "record" && trigger.type !== "fieldChanged") continue;
        if (trigger.object !== change.object) continue;
        // One import must not start thousands of runs (cost audit U3).
        if (message.origin.bulk && !trigger.includeBulk) continue;
        // What the import door brings in was done before, elsewhere: it starts nothing (ADR 0470).
        if (message.origin.imported) continue;
        const base = {
          automation,
          idempotencyKey: `${message.id}:${change.id}`,
          record: { object: change.object, id: change.id },
          change: { action: change.action, diff: change.diff ?? {} },
        };
        if (trigger.type === "record") {
          if (trigger.on.includes(change.action)) out.push(base);
          continue;
        }
        if (change.action !== "updated" || !change.diff) continue;
        const diff = change.diff;
        const stageTyped = usesStageType(trigger.from) || usesStageType(trigger.to);
        const statusField = stageTyped ? getObject(change.object)?.stages?.status : undefined;
        const status = statusField ? diff[statusField] : undefined;
        if (!(trigger.field in diff) && !status) continue;
        // A stage move within one stage type leaves the status unchanged: before = after.
        const fieldDiff = diff[trigger.field] ?? { before: undefined, after: undefined };
        if (stageTyped && !status) continue;
        if (!valueMatches(trigger.from, fieldDiff.before, status?.before)) continue;
        if (!valueMatches(trigger.to, fieldDiff.after, status?.after)) continue;
        out.push(base);
      }
    }
    return out;
  },
};

/** A pending action was decided: `approvalDecided` triggers. */
export const approvalTriggerSource: TriggerSource<ApprovalDecidedMessage> = {
  kind: "approval",
  triggerTypes: ["approvalDecided"],
  match(message, automations) {
    if (message.decision !== "approved" && message.decision !== "rejected") return [];
    const decision = message.decision;
    const out: RunCandidate[] = [];
    for (const automation of automations) {
      const trigger = automation.spec.trigger;
      if (trigger.type !== "approvalDecided") continue;
      if (trigger.decision && trigger.decision !== "any" && trigger.decision !== decision) continue;
      if (trigger.operation && trigger.operation !== message.operation) continue;
      if (trigger.object && !message.records.some((r) => r.object === trigger.object)) continue;
      const first = trigger.object
        ? message.records.find((r) => r.object === trigger.object)
        : message.records[0];
      out.push({
        automation,
        idempotencyKey: message.id,
        ...(first ? { record: first } : {}),
        approval: {
          actionId: message.actionId,
          operation: message.operation,
          decision,
          records: message.records,
        },
      });
    }
    return out;
  },
};

const sources = new Map<string, TriggerSource>([
  ["record", recordTriggerSource as TriggerSource],
  ["approval", approvalTriggerSource as TriggerSource],
]);

/** Registers (or replaces) the source for a message kind. Stage 6b: `integration`. */
export function registerTriggerSource<M extends AutomationQueueMessage>(
  source: TriggerSource<M>,
): void {
  sources.set(source.kind, source as unknown as TriggerSource);
}

/** The source for a message kind, if one is registered. */
export function triggerSourceFor(kind: string): TriggerSource | undefined {
  return sources.get(kind);
}

/** The objects a message touches (to narrow the automations loaded for it). */
export function messageObjects(message: AutomationQueueMessage): string[] | undefined {
  if (message.kind === "record") {
    const objects = new Set(message.changes.map((c) => c.object));
    // A `signal` trigger is filed under the Person it is about (registry `triggerObject`).
    if (message.changes.some((c) => c.signals?.length)) objects.add("person");
    return [...objects];
  }
  return undefined;
}

/** Matches one message: its source's candidates, or none when no source handles its kind. */
export function matchMessage(
  message: AutomationQueueMessage,
  automations: readonly AutomationDefinition[],
): RunCandidate[] {
  const source = triggerSourceFor(message.kind);
  return source ? source.match(message, automations) : [];
}
