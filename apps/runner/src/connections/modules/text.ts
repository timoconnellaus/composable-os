// The text gatekeeper as a module of the connections process (stage 73 step 5, ADR 0672 and ADR
// 1310 decision 17). Texts go through the business's own text provider account. One resource, the
// business's sender number (`text://sender`), and only the host's own queues may use its session:
//
// - its routine messages (`routine-mail`): one row's text, the `text.routine` kind when the host
//   decided it routine and it has routine shape (applied by the host's decision, as routine
//   email), else `text.send`, which a person reviews with the number partly masked;
// - its phone check (`phone-check`): a code sent to a member's own number, and checked;
// - a staff member's text to one person (`person-text`, ADR 1320): the host's `text.send` decided
//   it (consent, quiet hours, limits) before it came here, so it is sent at once and recorded.
//
// Every other caller is refused, not reviewed: a text has no free path. Sends waiting for a
// decision are held to one pool of 500; a full pool refuses the send and the host's row stays
// ready (back-pressure, never a drop). The provider code (the interface, the fake provider, the
// webhook's route, the words' rules) is packages/gatekeeper-text's.
//
// What the Worker kept in its Durable Objects is here rows in the client's schema, under the sender
// resource's own keys (core_connection_state): the delivery ids seen (`seen:`), each sent text's
// host key by the provider's reference (`ref:`), the numbers that replied STOP and when HELP was
// last answered (`stop:` and `help:`, a SHA-256 under the connection's own salt, never the number),
// the codes a number had today (`codes:`), the idempotency keys (`idem:`) and the business's name.
// A reply's words are not kept here: they go to the host with the event, which keeps them on the
// person's history (ADR 1320).
// A verified receipt or reply is stored once under its id with the `connection-event` job that
// applies it to its row and number (deliver.ts); sends are journalled in core_connection_action.

import { clientOf } from "@composable-os/db/client-environment";
import {
  buildDescription,
  sanitizeTitle,
} from "../../../../../packages/gatekeeper-payments/src/description.ts";
import { applyOutcomeTag } from "../../../../../packages/gatekeeper-payments/src/errors.ts";
import {
  ActionApplyError,
  ActionOutcomeUnknownError,
} from "../../../../../packages/gatekeeper-text/src/errors.ts";
import {
  MAX_PENDING_TEXTS,
  ROUTINE_KIND,
  SEND_KIND,
  SENDER_URL,
} from "../../../../../packages/gatekeeper-text/src/kinds.ts";
import {
  type ProviderEvent,
  providerFor,
  providerModule,
  senderNumber,
  type TextEnv,
} from "../../../../../packages/gatekeeper-text/src/provider.ts";
import {
  hostRoutine,
  queueClassOf,
  REFUSED,
  type TextQueueClass,
} from "../../../../../packages/gatekeeper-text/src/queue-class.ts";
import { handleRequest } from "../../../../../packages/gatekeeper-text/src/routes.ts";
import {
  helpAnswer,
  isRoutineShaped,
  keywordOf,
  maskNumber,
  type ParsedText,
  parseNumber,
  parseText,
  segmentsOf,
} from "../../../../../packages/gatekeeper-text/src/text.ts";
import type {
  TextEvent,
  TextMessage,
  TextReceipt,
} from "../../../../../packages/gatekeeper-text/src/types.js";
import TYPES_CODE from "../../../../../packages/gatekeeper-text/src/types.txt";
import type {
  AccountContext,
  ApprovalQueue,
  Gatekeeper,
  ResourceContext,
  Session,
  SessionContext,
} from "../gatekeeper.ts";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Delivery ids remembered for replay dedupe, this long. */
const SEEN_KEEP_MS = 30 * DAY_MS;
/** Sent texts' references kept for their receipts, this long. */
const REF_KEEP_MS = 14 * DAY_MS;
/** Idempotency keys kept this long (the host's retries come within days). */
const IDEMPOTENCY_KEEP_MS = 30 * DAY_MS;
/** Codes sent to one number in a day (ADR 0673). */
const CODES_PER_NUMBER_DAY = 3;
/** The most of a reply's words passed to the host. */
const REPLY_MAX = 2000;
/** Half of an emoji: a high surrogate with no low one after it, or a low one with none before. */
const LONE_SURROGATE = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g;
const IDEMPOTENCY_KEY = /^[A-Za-z0-9_.:-]{1,200}$/;

const TOO_MANY_PENDING =
  "Too many pending actions; approve or reject some in the approval queue first.";
const STOPPED = "Refused: this number replied STOP, so it is not texted.";
const UNKNOWN_OUTCOME =
  "The text provider may have sent this before the call was cut off: check before asking again.";

/** What the journal keeps of one send. */
type StoredText = {
  message: ParsedText;
  key: string | null;
  kind: "sendRoutine" | "send";
  /** Taken before the provider is called: a claim found later means the outcome is unknown. */
  claimed?: boolean;
  /** A terminal failure: every later apply answers with it, and calls no provider. */
  failed?: { outcome: "refused" | "unknown"; message: string };
};

/** The tag core reads off an apply failure (packages/core/src/integrations/outcome.ts). */
function tagged(error: unknown): Error {
  const outcome =
    error instanceof ActionApplyError
      ? "refused"
      : error instanceof ActionOutcomeUnknownError
        ? "unknown"
        : "retryable";
  return new Error(
    `${applyOutcomeTag(outcome)}${error instanceof Error ? error.message : String(error)}`,
  );
}

/**
 * The process's text settings a client may read: on a host of one business, its own (product.ts's
 * provider and sender number, the fake's secret); on a host of many, none, so no text goes on the
 * operator's account (the text gatekeeper is not offered there, ADR 0616).
 */
function textEnv(account: AccountContext): TextEnv {
  const vars = clientOf(account.vars) === null ? account.vars : {};
  return {
    TEXT_PROVIDER: vars.TEXT_PROVIDER,
    TEXT_SENDER_NUMBER: vars.TEXT_SENDER_NUMBER,
    BASE_URL: account.baseUrl,
    FAKE_WEBHOOK_SECRET: vars.TEXT_FAKE_WEBHOOK_SECRET,
  };
}

// =======================================================================================
// The sender's own keys.

/** The connection's salt for number hashes, made once. */
async function saltOf(resource: ResourceContext): Promise<string> {
  let salt = await resource.state.get<string>("salt");
  if (!salt) {
    salt = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("hex");
    await resource.state.put("salt", salt);
  }
  return salt;
}

/** A number as this gatekeeper keeps it: SHA-256 under the connection's salt, never the number. */
export async function numberHash(salt: string, number: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`${salt}:${number}`),
  );
  return Buffer.from(digest).toString("hex");
}

async function hashOf(resource: ResourceContext, number: string): Promise<string> {
  return numberHash(await saltOf(resource), number);
}

/** Whether `number` replied STOP (and not START since). */
async function isStopped(resource: ResourceContext, number: string): Promise<boolean> {
  return (await resource.state.get(`stop:${await hashOf(resource, number)}`)) !== null;
}

/** A key stamped with when it was written, so old ones can be told apart and dropped. */
type Stamped<T> = { at: number; value: T };

async function stamped<T>(
  resource: ResourceContext,
  key: string,
  keepMs: number,
): Promise<T | null> {
  const row = await resource.state.get<Stamped<T>>(key);
  if (!row || Date.now() - row.at > keepMs) return null;
  return row.value;
}

/**
 * Drops what has outlived its use under `prefix`: one sweep a day per prefix, so a receive or a
 * send never reads the whole set.
 */
async function sweep(resource: ResourceContext, prefix: string, keepMs: number): Promise<void> {
  const mark = `swept:${prefix}`;
  const last = await resource.state.get<number>(mark);
  if (last !== null && Date.now() - last < DAY_MS) return;
  await resource.state.put(mark, Date.now());
  for (const [key, row] of await resource.state.list<Stamped<unknown>>(prefix)) {
    if (!row || typeof row.at !== "number" || Date.now() - row.at > keepMs) {
      await resource.state.delete(key);
    }
  }
}

/** Counts a code to `number` today; false when it has had its day's codes. */
async function countCode(resource: ResourceContext, number: string): Promise<boolean> {
  const slot = `codes:${await hashOf(resource, number)}`;
  const now = Date.now();
  const recent = ((await resource.state.get<number[]>(slot)) ?? []).filter(
    (at) => now - at < DAY_MS,
  );
  if (recent.length >= CODES_PER_NUMBER_DAY) return false;
  await resource.state.put(slot, [...recent, now]);
  return true;
}

/** HELP's fixed answer, once a day per number; its segments, or undefined when none went. */
async function answerHelp(
  resource: ResourceContext,
  from: string,
  hash: string,
): Promise<number | undefined> {
  const now = Date.now();
  const last = await resource.state.get<number>(`help:${hash}`);
  if (last !== null && now - last < DAY_MS) return undefined;
  const env = textEnv(resource);
  const text = helpAnswer((await resource.state.get<string>("business")) ?? null);
  try {
    await providerFor(env).send({ from: senderNumber(env), to: from, text });
  } catch {
    // Not answered (no provider, or it refused): asked again, it is tried again.
    return undefined;
  }
  await resource.state.put(`help:${hash}`, now);
  return segmentsOf(text);
}

/**
 * Records one verified delivery: dedupes on the provider's id, applies STOP and START here too,
 * answers HELP, and stores what the host must know, each with the job that delivers it. Every
 * reply is passed on with its words, for the person's history (ADR 1320).
 */
export async function receiveText(
  resource: ResourceContext,
  provider: string,
  eventId: string,
  events: ProviderEvent[],
): Promise<{ duplicate: boolean; stored: number }> {
  if ((await stamped<true>(resource, `seen:${eventId}`, SEEN_KEEP_MS)) !== null) {
    return { duplicate: true, stored: 0 };
  }
  const out: TextEvent[] = [];
  for (const [index, e] of events.entries()) {
    const id = events.length === 1 ? eventId : `${eventId}#${index}`;
    if (e.type === "receipt") {
      const ref = await stamped<string>(resource, `ref:${e.providerRef}`, REF_KEEP_MS);
      out.push({
        kind: "receipt",
        eventId: id,
        provider,
        ref,
        providerRef: e.providerRef,
        status: e.status,
        at: e.at,
        ...(e.costMinor !== undefined ? { costMinor: e.costMinor } : {}),
      });
      continue;
    }
    const keyword = keywordOf(e.body);
    // Not from a number: nothing the host could match to a person.
    if (!/^\+[1-9]\d{7,14}$/.test(e.from)) continue;
    // No NUL and no half of an emoji (a lone surrogate, as sent or as the cut leaves it): the
    // host's database stores neither, and one would fail the reply on every try.
    const words =
      typeof e.body === "string"
        ? e.body.replaceAll("\u0000", "").slice(0, REPLY_MAX).replace(LONE_SURROGATE, "\ufffd")
        : "";
    // Every reply goes to the host with its words (ADR 1320); one with none is nothing to keep.
    if (!keyword && !words.trim()) continue;
    const hash = await hashOf(resource, e.from);
    if (keyword === "stop") await resource.state.put(`stop:${hash}`, Date.now());
    else if (keyword === "start") await resource.state.delete(`stop:${hash}`);
    const answeredSegments =
      keyword === "help" ? await answerHelp(resource, e.from, hash) : undefined;
    out.push({
      kind: "reply",
      eventId: id,
      provider,
      from: e.from,
      keyword,
      body: words,
      at: e.at,
      ...(answeredSegments ? { answeredSegments } : {}),
    });
  }
  let stored = 0;
  for (const event of out) {
    const { duplicate } = await resource.storeEvent({
      id: event.eventId,
      type: event.kind,
      payload: event,
    });
    if (!duplicate) stored += 1;
  }
  // Seen only once everything is stored: a store that failed leaves the delivery to the
  // provider's retry, and what was stored before it is not stored twice (each event has its id).
  await resource.state.put(`seen:${eventId}`, { at: Date.now(), value: true });
  await sweep(resource, "seen:", SEEN_KEEP_MS);
  return { duplicate: false, stored };
}

// =======================================================================================
// Delivering an approved text.

async function deliver(resource: ResourceContext, text: StoredText): Promise<void> {
  const { message } = text;
  const env = textEnv(resource);
  let provider: ReturnType<typeof providerFor>;
  try {
    provider = providerFor(env);
    // A number that replied STOP is never texted, whatever the host asked (ADR 0672).
    if (await isStopped(resource, message.to)) throw new Error(STOPPED);
  } catch (error) {
    // Checked before anything is sent, so the text is known not to have gone.
    throw new ActionApplyError(error instanceof Error ? error.message : String(error));
  }
  let providerRef: string;
  try {
    ({ providerRef } = await provider.send({
      from: senderNumber(env),
      to: message.to,
      text: message.text,
    }));
  } catch (error) {
    if (error instanceof ActionApplyError || error instanceof ActionOutcomeUnknownError) {
      throw error;
    }
    throw new ActionOutcomeUnknownError(
      `The text provider failed while sending, so the text may or may not have gone: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
  try {
    if (text.key) {
      await resource.state.put(`ref:${providerRef}`, { at: Date.now(), value: text.key });
      await sweep(resource, "ref:", REF_KEEP_MS);
    }
    if (message.business && (await resource.state.get("business")) !== message.business) {
      await resource.state.put("business", message.business);
    }
  } catch (error) {
    // Sent: only its receipt will not name its row.
    console.warn(
      "text: sent, its reference not kept",
      error instanceof Error ? error.message : error,
    );
  }
}

// =======================================================================================
// The session.

function describeText(message: ParsedText) {
  const segments = `${message.segments} ${message.segments === 1 ? "segment" : "segments"}`;
  return {
    title: sanitizeTitle(`Send a text to ${maskNumber(message.to)}`),
    ...buildDescription(`Sends a text of ${segments} from the business's number.`)
      .inline("To", maskNumber(message.to))
      .verbatim("Words", message.text)
      .finish(),
  };
}

function idempotencyKeyOf(input: unknown): { key: string | null; rest: unknown } {
  if (!input || typeof input !== "object" || !("idempotencyKey" in input)) {
    return { key: null, rest: input };
  }
  const { idempotencyKey, ...rest } = input as { idempotencyKey?: unknown };
  if (typeof idempotencyKey !== "string" || !IDEMPOTENCY_KEY.test(idempotencyKey)) {
    throw new TypeError(
      "Invalid text: idempotencyKey must be 1 to 200 letters, digits or . _ : -.",
    );
  }
  return { key: idempotencyKey, rest };
}

async function requireClass(queue: ApprovalQueue, cls: TextQueueClass): Promise<void> {
  if ((await queueClassOf(queue)) !== cls) throw new Error(REFUSED);
}

async function pending(context: ResourceContext): Promise<number> {
  return (await context.journal.list("pending")).filter((a) => a.status === "pending").length;
}

/** The send a key already made, "busy" while one is being made. */
async function recall(context: ResourceContext, key: string): Promise<number | "busy" | null> {
  const value = await stamped<number | "busy">(context, `idem:routine:${key}`, IDEMPOTENCY_KEEP_MS);
  if (value === null) return null;
  if (value !== "busy") return value;
  const row = await context.state.get<Stamped<unknown>>(`idem:routine:${key}`);
  // A send being made, unless it was left so by a crash long enough ago to try again.
  return row && Date.now() - row.at < 300_000 ? "busy" : null;
}

async function remember(
  context: ResourceContext,
  key: string,
  id: number | "busy" | null,
): Promise<void> {
  const slot = `idem:routine:${key}`;
  if (id === null) await context.state.delete(slot);
  else await context.state.put(slot, { at: Date.now(), value: id });
}

async function wasApplied(context: ResourceContext, id: number): Promise<boolean> {
  return (await context.journal.get(id))?.status === "applied";
}

function textSession(context: SessionContext): Session {
  const queue = context.queue;
  const session = {
    /** Validates one routine text and queues it: the host's routine messages only. */
    async send(message: TextMessage): Promise<TextReceipt> {
      await requireClass(queue, "routine");
      const { key, rest } = idempotencyKeyOf(message);
      const parsed = parseText(rest);
      const routine = await hostRoutine(queue);
      const kind: StoredText["kind"] =
        routine && isRoutineShaped(parsed, routine.siteOrigin) ? "sendRoutine" : "send";
      if (key) {
        const known = await recall(context, key);
        if (known === "busy") throw new Error("A send with this idempotency key is in progress.");
        if (known !== null) {
          return {
            status: (await wasApplied(context, known)) ? "sent" : "pending",
            id: known,
            segments: parsed.segments,
          };
        }
      }
      if ((await pending(context)) >= MAX_PENDING_TEXTS) throw new Error(TOO_MANY_PENDING);
      if (key) await remember(context, key, "busy");
      let id: number;
      try {
        const body: StoredText = { message: parsed, key, kind };
        id = await context.journal.add(body);
        try {
          const actionKind = kind === "sendRoutine" ? ROUTINE_KIND : SEND_KIND;
          await queue.submitAction(id, {
            ...describeText(parsed),
            implementsRevert: false,
            // The host's decision applies a routine text (its `routineMail` submission); a held
            // one waits for a person. Neither is an admin's auto-approve switch.
            autoApprovable: false,
            actionKind,
          });
        } catch (error) {
          // Refused by the host: never queued, and nothing to apply.
          await context.journal.set(id, "rejected");
          throw error;
        }
      } catch (error) {
        if (key) await remember(context, key, null);
        throw error;
      }
      if (key) {
        await remember(context, key, id);
        await sweep(context, "idem:", IDEMPOTENCY_KEEP_MS);
      }
      return {
        status: (await wasApplied(context, id)) ? "sent" : "pending",
        id,
        segments: parsed.segments,
      };
    },

    /**
     * Sends one text a staff member wrote to one person (ADR 1320 decision 12): the host's
     * `person-text` queue only. Checked here again (the number, plain words, two texts at most,
     * this gatekeeper's own STOP list), recorded, and given to the provider once per key.
     */
    async sendPerson(message: {
      to: string;
      text: string;
      idempotencyKey: string;
    }): Promise<{ status: "sent"; segments: number }> {
      await requireClass(queue, "person");
      const { key, rest } = idempotencyKeyOf(message);
      if (!key) throw new TypeError("Invalid text: idempotencyKey is required.");
      const parsed = parseText(rest);
      if (parsed.business) throw new TypeError("Invalid text: unknown field business.");
      const slot = `idem:person:${key}`;
      const known = await stamped<"busy" | "sent">(context, slot, IDEMPOTENCY_KEEP_MS);
      if (known === "sent") return { status: "sent", segments: parsed.segments };
      if (known === "busy") {
        // Given to the provider and not recorded since: it may have gone, so it is not sent again.
        throw new Error(UNKNOWN_OUTCOME);
      }
      const env = textEnv(context);
      const provider = providerFor(env);
      if (await isStopped(context, parsed.to)) throw new Error(STOPPED);
      await queue.authorizeObservation({
        title: "Send a text",
        description: `A staff member sent a text of ${parsed.segments} ${
          parsed.segments === 1 ? "segment" : "segments"
        } to ${maskNumber(parsed.to)} from the business's number.`,
      } as never);
      await context.state.put(slot, { at: Date.now(), value: "busy" });
      let providerRef: string;
      try {
        ({ providerRef } = await provider.send({
          from: senderNumber(env),
          to: parsed.to,
          text: parsed.text,
        }));
      } catch (error) {
        if (error instanceof ActionApplyError) {
          // Refused before anything was sent: it may be asked again.
          await context.state.delete(slot);
          throw new Error(`Refused: ${error.message}`);
        }
        throw new Error(UNKNOWN_OUTCOME);
      }
      await context.state.put(slot, { at: Date.now(), value: "sent" });
      try {
        await context.state.put(`ref:${providerRef}`, { at: Date.now(), value: key });
        await sweep(context, "ref:", REF_KEEP_MS);
        await sweep(context, "idem:", IDEMPOTENCY_KEEP_MS);
      } catch (error) {
        // Sent: only its receipt will not name its row.
        console.warn(
          "text: sent, its reference not kept",
          error instanceof Error ? error.message : error,
        );
      }
      return { status: "sent", segments: parsed.segments };
    },

    /** Sends a checking code: the host's phone check only, three a day per number. */
    async startCheck(input: { to: string }): Promise<{ started: true }> {
      await requireClass(queue, "check");
      const to = parseNumber(input?.to);
      const env = textEnv(context);
      const provider = providerFor(env);
      if (await isStopped(context, to)) throw new Error(STOPPED);
      if (!(await countCode(context, to))) {
        throw new Error("Refused: this number has had its codes for today.");
      }
      await queue.authorizeObservation({
        title: "Send a checking code",
        description: `Sent a checking code to ${maskNumber(to)} from the business's number.`,
      } as never);
      await provider.startCheck({ from: senderNumber(env), to });
      return { started: true };
    },

    /** Checks a code the member typed: the host's phone check only. */
    async check(input: { to: string; code: string }): Promise<{ checked: boolean }> {
      await requireClass(queue, "check");
      const to = parseNumber(input?.to);
      const code = input?.code;
      if (typeof code !== "string" || !/^\d{4,10}$/.test(code)) return { checked: false };
      const checked = await providerFor(textEnv(context)).check({ to, code });
      await queue.authorizeObservation({
        title: "Check a code",
        description: `Checked a code for ${maskNumber(to)}: ${checked ? "it matched" : "it did not match"}.`,
      } as never);
      return { checked };
    },

    /**
     * Kept for agents written to it, and still the host's text events only: a bound sender already
     * delivers every verified receipt and reply to the host (deliver.ts), so there is no hook.
     */
    async subscribe(): Promise<void> {
      await requireClass(queue, "events");
    },
  };
  return session as unknown as Session;
}

// =======================================================================================
// The gatekeeper.

export const textGatekeeper: Gatekeeper = {
  vendor: "text",

  describe() {
    return { displayName: "Text messages", autoProvisionsAccount: true };
  },

  types() {
    return TYPES_CODE;
  },

  async provision() {
    // Nothing to make: the provider and the sender number are the deployment's settings.
  },

  async describeAccount() {
    return { label: "Text messages" };
  },

  /** Nothing to revoke: the account holds no credentials; the keys belong to the deployment. */
  async revoke() {},

  async supportedResources() {
    return [
      {
        urlPattern: SENDER_URL,
        title: "Sender number",
        description:
          "Send the host's routine texts and checking codes from the business's own number, " +
          "through its own text provider account. Nothing else can send a text.",
        grantable: false,
      },
    ];
  },

  /** The sender, once this deployment has a provider and a sender number set up. */
  async bind(account, url) {
    if (url !== SENDER_URL) throw new Error(`Not a text resource: ${String(url).slice(0, 200)}`);
    const found = providerModule(textEnv(account));
    if ("problem" in found) throw new Error(found.problem);
    return {
      url: SENDER_URL,
      pattern: SENDER_URL,
      title: "Texts from the business's number",
      tsType: "TextSession",
      bindingName: "TEXT",
      hookTsType: "TextEventHook",
    };
  },

  session: textSession,

  /**
   * Sends an approved text, exactly once. A failure is thrown with what came of it in front of its
   * message (`[apply-outcome:<outcome>] `), as the payments module's.
   */
  async apply(context, action) {
    const entry = await context.journal.get<StoredText>(action);
    if (!entry) throw tagged(new Error(`Unknown pending action: ${action}`));
    if (entry.status === "applied") return;
    const body = entry.body;
    if (body.failed) {
      throw tagged(
        body.failed.outcome === "refused"
          ? new ActionApplyError(body.failed.message)
          : new ActionOutcomeUnknownError(body.failed.message),
      );
    }
    if (entry.status === "rejected") {
      throw tagged(new ActionApplyError(`Action ${action} is no longer pending.`));
    }
    if (body.claimed) {
      await context.journal.set(action, "rejected", {
        ...body,
        claimed: false,
        failed: { outcome: "unknown", message: UNKNOWN_OUTCOME },
      });
      throw tagged(new ActionOutcomeUnknownError(UNKNOWN_OUTCOME));
    }
    // A crash between handing the text to the provider and recording it must not send it twice.
    await context.journal.set(action, "pending", { ...body, claimed: true });
    try {
      await deliver(context, body);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (error instanceof ActionApplyError || error instanceof ActionOutcomeUnknownError) {
        await context.journal.set(action, "rejected", {
          ...body,
          claimed: false,
          failed: { outcome: error instanceof ActionApplyError ? "refused" : "unknown", message },
        });
      } else {
        await context.journal.set(action, "pending", { ...body, claimed: false });
      }
      throw tagged(error);
    }
    await context.journal.set(action, "applied", { ...body, claimed: false });
  },

  /** Drops a rejected text; it is never sent. */
  async reject(context, action) {
    const entry = await context.journal.get<StoredText>(action);
    if (!entry) return undefined;
    if (entry.status === "applied") throw new Error(`Action ${action} is no longer pending.`);
    if (entry.status === "pending") await context.journal.set(action, "rejected");
    return undefined;
  },

  async inbound(context, request) {
    const vars = clientOf(context.vars) === null ? context.vars : {};
    const env: TextEnv = {
      TEXT_PROVIDER: vars.TEXT_PROVIDER,
      TEXT_SENDER_NUMBER: vars.TEXT_SENDER_NUMBER,
      BASE_URL: context.baseUrl,
      FAKE_WEBHOOK_SECRET: vars.TEXT_FAKE_WEBHOOK_SECRET,
    };
    return handleRequest(request, env, async (provider, eventId, events) => {
      const resource = await context.resourceByUrl(SENDER_URL);
      // No bound sender: nothing here texts, so nothing is kept of a delivery.
      if (!resource) return { duplicate: false };
      return receiveText(resource, provider, eventId, events);
    });
  },
};
