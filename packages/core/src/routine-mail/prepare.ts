import { flag, jsonColumn } from "@composable-os/db";
import {
  ROUTINE_ABOUT_ORDER,
  type RoutineMailKindManifest,
  type RoutineMessageManifest,
} from "@composable-os/sdk";
import { z } from "zod";
import { ADJUDICATOR_PRINCIPAL } from "../adjudicator/review.ts";
import { ForbiddenError, NotFoundError, ValidationError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import { inProductWords } from "../product.ts";
import { extensionSettingValues } from "../records/windows.ts";
import { HOST_KINDS_EXTENSION, hostRoutineKind } from "./host-kinds.ts";
import { type ChannelReach, HOST_REACH } from "./reach.ts";
import { type Db, Records, text, type Values } from "./records.ts";
import { prepareRows } from "./rows.ts";
import { loadRoutineMailSettings } from "./settings.ts";

// ---------------------------------------------------------------------------------------------
// Preparing a send

const sendInput = z
  .object({
    kind: z.string().regex(/^[a-z][a-zA-Z0-9]{0,39}$/),
    record: z.string().min(1).max(64),
    message: z
      .string()
      .regex(/^[a-z][a-zA-Z0-9]{0,39}$/)
      .optional(),
    values: z
      .record(z.string().max(40), z.union([z.string().max(64), z.number(), z.boolean()]))
      .optional(),
  })
  .strict();

/** Triggers whose runs may send routine mail: what happened to a record, or the clock. */
const ROUTINE_TRIGGERS = new Set(["record", "fieldChanged", "dateRelative", "schedule"]);

const AI_ACTORS = new Set(["assistant", "mcp"]);

export interface PreparedRoutineMail {
  kind: string;
  off: boolean;
  /** Email rows to hand the integration host now (`ready`, or `sending` after a crash). */
  toSend: { id: string; routine: boolean }[];
  /** Email rows a retried step had already decided. */
  done: { id: string; status: string; routine: boolean }[];
  /**
   * Text and push rows (ADR 0670): sent by their gatekeepers' glue, never by the email path. A
   * `waiting` one waits for quiet hours to end (`releaseWaitingRoutineMessages`).
   */
  phone: { id: string; channel: "text" | "push"; status: string; routine: boolean }[];
  none: boolean;
}

/** Whether a person decided a pending action: a human account, not the adjudicator or code. */
const PERSON_DECIDED = (decidedBy: string | null, kind: string | null) =>
  decidedBy !== null && decidedBy !== ADJUDICATOR_PRINCIPAL && kind === "human";

/** What started the run: the change's actor, or the clock. */
async function startedBy(
  db: Db,
  rootEventId: string | null,
): Promise<{ actor: string; userId: string | null; approved: boolean } | null> {
  if (!rootEventId) return null;
  const audit = await db
    .selectFrom("core_audit as a")
    .leftJoin("core_pending_action as p", "p.id", "a.pending_action_id")
    .leftJoin("core_user as u", "u.id", "p.decided_by")
    .select(["a.actor", "a.user_id", "p.decided_by", "u.kind"])
    .where("a.id", "=", rootEventId)
    .executeTakeFirst();
  if (!audit) return null;
  // Approved by a person: a human account decided it, never the adjudicator (F1).
  return {
    actor: audit.actor,
    userId: audit.user_id,
    approved: PERSON_DECIDED(audit.decided_by, audit.kind ?? null),
  };
}

/**
 * Whether `named` is the run's record, points at it (a class's booking, an order's drop-in), or
 * is a record of the same object pointing, by a relation to one of the extension's own objects,
 * at the same record as the run's (another booking of the same class: a place free to the
 * waiting list). Sharing a class type, a pass or a person is not enough: a read-only relation (a
 * value the host copied, like a booking's class type) never ties, even to one of the extension's
 * own objects (the class type is Bookings' own since stage 78, ADR 0980).
 */
function tiedToTrigger(
  extensionId: string,
  named: { object: string; values: Values },
  trigger: { object: string; id: string; values: Values | null },
): boolean {
  if (named.object === trigger.object && named.values.id === trigger.id) return true;
  if (Object.entries(named.values).some(([k, v]) => k !== "id" && v === trigger.id)) return true;
  if (!trigger.values || named.object !== trigger.object) return false;
  const values = trigger.values;
  return (getObject(named.object)?.fields ?? []).some((f) => {
    const to = f.options?.to;
    const value = named.values[f.name];
    return (
      typeof to === "string" &&
      !f.readOnly &&
      to.startsWith(`${extensionId}.`) &&
      to !== named.object &&
      typeof value === "string" &&
      value === values[f.name]
    );
  });
}

export interface PrepareRoutineMailInput {
  extensionId: string;
  automationId: string;
  runId: string;
  /** The email-send connection the automation's slot is bound to (the person's consent). */
  connectionId: string;
  send: unknown;
  now?: string;
  /** How a Person is reached by text and push (default: nobody is yet, ADR 0670). */
  reach?: ChannelReach;
}

/** A kind's message, by the name a send gives or its only one. */
function messageOf(
  kindId: string,
  spec: RoutineMailKindManifest,
  name: string | undefined,
): { messageName: string; message: RoutineMessageManifest } {
  const names = Object.keys(spec.messages);
  const messageName = name ?? (names.length === 1 ? names[0] : undefined);
  const message = messageName ? spec.messages[messageName] : undefined;
  if (!messageName || !message) {
    throw new ValidationError(`Name one of ${kindId}'s messages: ${names.join(", ")}`);
  }
  return { messageName, message };
}

/** What the host reads from the record (a title, a time, a link) is never the caller's to say. */
function checkSendValues(
  kindId: string,
  spec: RoutineMailKindManifest,
  values: Record<string, unknown> | undefined,
) {
  for (const key of Object.keys(values ?? {})) {
    const slot = spec.slots[key];
    if (!slot) throw new ValidationError(`${kindId} has no slot "${key}"`);
    if (
      "field" in slot ||
      "link" in slot ||
      "each" in slot ||
      "formLink" in slot ||
      "bring" in slot ||
      "business" in slot ||
      "staff" in slot ||
      "setting" in slot
    ) {
      throw new ValidationError(`${kindId}'s slot "${key}" is filled by the host`, { slot: key });
    }
  }
}

/**
 * Decides one routine send and writes its rows (one per recipient and channel). Throws a
 * ForbiddenError for a caller that may not send routine mail at all (not a shipped extension's
 * automation run, a kind it does not declare, a record the run is not about) and a
 * ValidationError for a pack's mistake.
 */
export async function prepareRoutineMail(
  db: Db,
  input: PrepareRoutineMailInput,
): Promise<PreparedRoutineMail> {
  const now = input.now ?? new Date().toISOString();
  const parsed = sendInput.safeParse(input.send);
  if (!parsed.success) {
    throw new ValidationError(`Invalid routine mail: ${z.prettifyError(parsed.error)}`);
  }
  const send = parsed.data;

  // Who is asking: a shipped, active extension, in a run of one of its own automations.
  const extension = await db
    .selectFrom("core_extensions")
    .select(["source", "status", "manifest"])
    .where("id", "=", input.extensionId)
    .executeTakeFirst();
  if (extension?.source !== "shipped" || extension.status !== "active") {
    throw new ForbiddenError("Only a shipped extension sends routine mail", {
      extension: input.extensionId,
    });
  }
  const manifest = inProductWords(jsonColumn(extension.manifest)) as {
    automations?: Record<string, unknown>;
    routineMail?: Record<string, RoutineMailKindManifest>;
  };
  const prefix = `${input.extensionId}.`;
  const automationName = input.automationId.startsWith(prefix)
    ? input.automationId.slice(prefix.length)
    : null;
  if (!automationName || !manifest.automations?.[automationName]) {
    throw new ForbiddenError("Routine mail is sent only by the extension's own automations");
  }
  const run = await db
    .selectFrom("core_automation_runs")
    .select([
      "automation_id",
      "extension_id",
      "trigger",
      "record_object",
      "record_id",
      "root_event_id",
      "replay_of",
      "test",
    ])
    .where("id", "=", input.runId)
    .executeTakeFirst();
  if (
    !run ||
    run.automation_id !== input.automationId ||
    run.extension_id !== input.extensionId ||
    flag(run.test)
  ) {
    throw new ForbiddenError("Routine mail is sent only from a recorded run of the automation");
  }
  const spec = inProductWords(manifest.routineMail?.[send.kind]);
  if (!spec) {
    throw new ForbiddenError(`${input.extensionId} declares no routine mail "${send.kind}"`, {
      kind: send.kind,
    });
  }
  const kindId = `${input.extensionId}.${send.kind}`;
  const { messageName, message } = messageOf(kindId, spec, send.message);
  checkSendValues(kindId, spec, send.values);

  // The record: of the kind's object, live, and what the run is about.
  const object =
    spec.about === ROUTINE_ABOUT_ORDER ? "order" : `${input.extensionId}.${spec.about}`;
  const records = new Records(db);
  const record = await records.get(object, send.record);
  if (!record) throw new NotFoundError(object, send.record);
  if (run.record_object && run.record_id) {
    const trigger = {
      object: run.record_object,
      id: run.record_id,
      values: await records.get(run.record_object, run.record_id),
    };
    if (!tiedToTrigger(input.extensionId, { object, values: record }, trigger)) {
      throw new ForbiddenError(
        `${send.record} is not a record this run is about (${run.record_object} ${run.record_id})`,
      );
    }
  }

  let trigger: { type?: string; originalRunId?: string; manual?: unknown } = {};
  try {
    trigger = jsonColumn(run.trigger) as typeof trigger;
  } catch {}
  const chain = text(trigger.originalRunId) ?? input.runId;
  const settings = await loadRoutineMailSettings(db);
  const on = settings.kinds[kindId] ?? spec.on !== false;
  // The first decision: until a human admin turns the extension's routine email on, its emails are ordinary sends.
  const packOn = settings.packs[input.extensionId] === true;

  // Why the whole send waits for a person, whoever it goes to.
  const held: string[] = [];
  // A run started by hand (a manual trigger) or replayed (automation.replay, which an AI may call:
  // it would send again) is never routine.
  const triggerType = trigger.manual ? "manual" : (text(trigger.type) ?? "unknown");
  if (!ROUTINE_TRIGGERS.has(triggerType)) held.push(`the run was started by ${triggerType}`);
  if (run.replay_of) held.push("the run is a replay");
  const by = await startedBy(db, run.root_event_id);
  if (by && AI_ACTORS.has(by.actor) && !by.approved) {
    held.push("an AI made the change that started it, and no person approved it");
  }

  return prepareRows(db, {
    now,
    record: send.record,
    values: send.values,
    kindId,
    extensionId: input.extensionId,
    spec,
    messageName,
    message,
    object,
    records,
    recordValues: record,
    held,
    by,
    triggerType,
    keyPrefix: chain,
    automationId: input.automationId,
    runId: input.runId,
    connectionId: input.connectionId,
    settings,
    on,
    packOn,
    packSettings: await extensionSettingValues(db, input.extensionId),
    reach: input.reach ?? HOST_REACH,
  });
}

export interface PrepareHostRoutineMailInput {
  /** A kind the host declares (`paymentFailed`; its id is `core.paymentFailed`). */
  kind: string;
  /** The record it is about, of the kind's object. */
  record: string;
  message?: string;
  values?: Record<string, string | number | boolean>;
  /**
   * What this send is for (a provider event's id, a failure's first date): the same occasion
   * sends nothing twice, a new one sends again.
   */
  occasion: string;
  /** The org email connection Settings → Notification delivery names, or null when none is set. */
  connectionId: string | null;
  now?: string;
  reach?: ChannelReach;
}

/**
 * A host kind's send (ADR 0670): asked for by host code (subscriptions' payment messages), never an
 * automation, a tool, the assistant or MCP; there is no operation. Everything after the caller is
 * the same as a pack's: the recipient from the record, the words of the declaration, every value
 * checked by its mark, the caps, the switches, quiet hours. Host code is the cause, so the run's
 * checks (a manual trigger, a replay, an AI's change) do not apply; what an AI wrote still holds it.
 */
export async function prepareHostRoutineMail(
  db: Db,
  input: PrepareHostRoutineMailInput,
): Promise<PreparedRoutineMail> {
  const now = input.now ?? new Date().toISOString();
  const spec = hostRoutineKind(input.kind);
  if (!spec) throw new ForbiddenError(`The host declares no routine message "${input.kind}"`);
  const kindId = `${HOST_KINDS_EXTENSION}.${input.kind}`;
  if (!/^[\w:.-]{1,120}$/.test(input.occasion)) {
    throw new ValidationError("A host kind's send names its occasion (letters, digits, : . _ -)");
  }
  const { messageName, message } = messageOf(kindId, spec, input.message);
  checkSendValues(kindId, spec, input.values);
  if (spec.about !== ROUTINE_ABOUT_ORDER) {
    throw new ValidationError(`A host kind is about a record the host reads: ${spec.about} is not`);
  }
  const object = ROUTINE_ABOUT_ORDER;
  const records = new Records(db);
  const record = await records.get(object, input.record);
  if (!record) throw new NotFoundError(object, input.record);
  const settings = await loadRoutineMailSettings(db);
  return prepareRows(db, {
    now,
    record: input.record,
    values: input.values,
    kindId,
    extensionId: HOST_KINDS_EXTENSION,
    spec,
    messageName,
    message,
    object,
    records,
    recordValues: record,
    held: [],
    by: null,
    triggerType: "host",
    keyPrefix: `host:${input.occasion}`,
    automationId: null,
    runId: null,
    connectionId: input.connectionId,
    settings,
    // Off until a human admin turns it on (ADR 0670); there is no pack to turn on.
    on: settings.kinds[kindId] === true,
    packOn: true,
    packSettings: {},
    reach: input.reach ?? HOST_REACH,
  });
}
