// The worker's part of connections (stage 73 steps 2 and 3), as jobs on stage 68's queue in the
// client's schema:
//
// - `connection-event`: delivers one inbound event the connections process verified and stored
//   (store.ts, `storeEvent`) to what applies it: a webhook's to the event log stage 5's triggers
//   read (ADR 0113), a payment's to its order (ADR 0429), a text's receipt or reply to its message
//   and number (ADR 0672), a received email to the host's ingest with its body in the client's
//   part of the bucket (stage 73 step 6). Delivery is at least once (a failure is retried with the job's backoff);
//   what applies it is keyed by the provider's id, so a repeat applies once. Reading the stored
//   event needs no credential, so the worker does it on its own.
// - `connection-wake`: a connection's wake-up (a staged connect's expiry, a sync pass), handed to
//   the connections process, which holds the connection's lock for it.
import {
  applyStoredPaymentEvent,
  applyTextEvent,
  errorForLog,
  followUpsOnReply,
  invoke,
  recordIntegrationEvents,
  recordPaymentEvent,
  SNIPPET_MAX,
  type SyncItem,
} from "@composable-os/core";
import type { JobKind } from "@composable-os/core/queue";
import { jsonColumn } from "@composable-os/db";
import { parseReceived } from "../../../../packages/gatekeeper-email/src/parse.ts";
import { paymentEventDeps } from "../integrations/payments.ts";
import { connectionsOf, connectionsRuntime } from "./client.ts";
import { loadUser, WAKE_JOB } from "./host.ts";
import { INBOUND_MAIL_PREFIX, type ReceivedMailEvent } from "./modules/email.ts";
import { EVENT_JOB } from "./store.ts";

/** Delivered events are kept this long (a provider's retries come within days). */
export const EVENT_KEEP_MS = 30 * 86_400_000;

interface EventJob {
  connectionId: string;
  eventId: string;
}

/** Delivers one stored event; true when there was one to deliver. */
export async function deliverEvent(env: Env, job: EventJob): Promise<boolean> {
  const db = env.DB;
  const row = await db.query
    .selectFrom("core_connection_event")
    .select(["vendor", "type", "payload", "received_at", "delivered_at"])
    .where("connection_id", "=", job.connectionId)
    .where("event_id", "=", job.eventId)
    .executeTakeFirst();
  if (!row || row.delivered_at) return false;
  const payload = jsonColumn(row.payload) as Record<string, unknown> | null;
  if (row.vendor === "webhook") {
    const endpointId = String(payload?.endpointId ?? "");
    await recordIntegrationEvents(db, [
      {
        source: "webhook",
        connectionId: job.connectionId,
        type: row.type,
        externalId: `${endpointId}:${job.eventId}`,
        payload: {
          endpointId,
          scheme: payload?.scheme ?? null,
          payload: payload?.payload ?? null,
          headers: payload?.headers ?? {},
        },
        occurredAt: String(payload?.receivedAt ?? row.received_at),
      },
    ]);
  } else if (row.vendor === "payments") {
    const key = await recordPaymentEvent(db, payload, job.connectionId, new Date().toISOString());
    if (key) {
      try {
        await applyStoredPaymentEvent(paymentEventDeps(env), key);
      } catch (error) {
        // Recorded: the minute's orders step applies it.
        console.error("payments: event stored, not yet applied", key.eventId, errorForLog(error));
      }
    } else {
      console.warn("payments: a delivered event was not one this host understands");
    }
  } else if (row.vendor === "text") {
    // A reply stops what is left of the person's follow-ups (ADR 1370).
    const done = await applyTextEvent(db.query, payload, undefined, (personId, keyword) =>
      followUpsOnReply(db, personId, keyword),
    );
    if (done === "ignored") console.warn("text: a delivered event was not one this host applies");
  } else if (row.vendor === "email") {
    await deliverReceivedMail(env, job.connectionId, payload as ReceivedMailEvent | null);
  } else {
    console.warn(`connections: no delivery for ${row.vendor} events`);
  }
  const now = new Date();
  // A reply's words and the number it came from are the person's history's now (ADR 1320), where
  // an erase reaches them: the stored event keeps neither once the host has applied it.
  const applied =
    row.vendor === "text" && payload?.kind === "reply"
      ? { payload: JSON.stringify({ ...payload, body: "", from: "" }) }
      : {};
  await db.batch([
    db.query
      .updateTable("core_connection_event")
      .set({ delivered_at: now.toISOString(), ...applied })
      .where("connection_id", "=", job.connectionId)
      .where("event_id", "=", job.eventId),
    // What was delivered long ago goes: its id has done its work against a provider's retries.
    db.query
      .deleteFrom("core_connection_event")
      .where("connection_id", "=", job.connectionId)
      .where("delivered_at", "is not", null)
      .where("received_at", "<", new Date(now.getTime() - EVENT_KEEP_MS).toISOString()),
  ]);
  return true;
}

/**
 * A received message, from the deployment's bucket (where SES's receipt rule put it) to the host's
 * ingest as the mailbox's owner, as a synced mailbox's mail is taken in; its body is kept in the
 * client's part of the bucket (`email-bodies/`) when the connection shares in full, and the raw
 * message is then deleted. A message already gone (delivered before) is nothing to do.
 */
async function deliverReceivedMail(
  env: Env,
  connectionId: string,
  event: ReceivedMailEvent | null,
): Promise<void> {
  const key = event?.objectKey;
  if (!event || typeof key !== "string" || !key.startsWith(INBOUND_MAIL_PREFIX)) {
    console.warn("email: a delivered event was not one this host applies");
    return;
  }
  const blobs = env.BLOBS;
  if (!blobs) throw new Error("No bucket to read received mail from");
  const object = await blobs.get(key);
  if (!object) return;
  const connection = await env.DB.query
    .selectFrom("core_integration_connection")
    .select(["owner_user_id", "status"])
    .where("id", "=", connectionId)
    .executeTakeFirst();
  if (connection && connection.status !== "disconnected") {
    const mail = await parseReceived(await object.arrayBuffer());
    const body = mail.text ?? mail.html ?? "";
    const messageId = mail.messageId ?? `${event.sesMessageId}@ses`;
    const item: SyncItem = {
      kind: "email",
      op: "upsert",
      providerId: `${event.mailbox}:${event.sesMessageId}`,
      messageId,
      threadKey: mail.inReplyTo ?? messageId,
      subject: mail.subject.slice(0, 1000),
      snippet: body.slice(0, SNIPPET_MAX),
      hasBody: body !== "",
      from: mail.from ? { email: mail.from.address, name: mail.from.name || null } : null,
      to: mail.to.slice(0, 200).map((a) => ({ email: a.address, name: a.name || null })),
      cc: mail.cc.slice(0, 200).map((a) => ({ email: a.address, name: a.name || null })),
      sentAt: mail.date ?? new Date(event.receivedAt).toISOString(),
    };
    const user = await loadUser(env.DB, connection.owner_user_id);
    const out = await invoke(
      "sync.ingest",
      { connectionId, items: [item] },
      {
        actor: "automation",
        user,
        origin: { surface: "automation", automationId: `mail-in:${connectionId}` },
        db: env.DB,
      },
    );
    for (const stored of out.bodies) await blobs.put(stored.key, body);
  }
  await blobs.delete(key);
}

/** The job kinds the worker runs for connections in `env`'s schema. */
export function connectionJobKinds(env: Env): JobKind<never>[] {
  const events: JobKind<EventJob> = {
    name: EVENT_JOB,
    batchSize: 10,
    // A minute, doubling to about an hour, as the webhook gatekeeper's own delivery queue retried.
    retries: 8,
    retryDelayMs: 60_000,
    async handle(batch) {
      for (const job of batch.jobs) {
        try {
          await deliverEvent(env, job.payload);
          job.ack();
        } catch (error) {
          job.retry({ delayMs: 60_000 * 2 ** Math.min(job.attempts - 1, 6), error });
        }
      }
    },
  };
  const wakes: JobKind<{ connectionId: string }> = {
    name: WAKE_JOB,
    batchSize: 10,
    retries: 3,
    retryDelayMs: 30_000,
    async handle(batch) {
      const binding = connectionsOf(env);
      if (!binding) {
        batch.retryAll({ error: new Error("No connections process is reachable here") });
        return;
      }
      const runtime = connectionsRuntime(env, binding);
      for (const job of batch.jobs) {
        try {
          await runtime.wake({ connectionId: job.payload.connectionId });
          job.ack();
        } catch (error) {
          job.retry({ error });
        }
      }
    },
  };
  return [events as JobKind<never>, wakes as JobKind<never>];
}
