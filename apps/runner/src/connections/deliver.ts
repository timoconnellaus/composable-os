// The worker's part of connections (stage 73 steps 2 and 3), as jobs on stage 68's queue in the
// client's schema:
//
// - `connection-event`: delivers one inbound event the connections process verified and stored
//   (store.ts, `storeEvent`) to what applies it: a webhook's to the event log stage 5's triggers
//   read (ADR 0113), a payment's to its order (ADR 0429), a text's receipt or reply to its message
//   and number (ADR 0672). Delivery is at least once (a failure is retried with the job's backoff);
//   what applies it is keyed by the provider's id, so a repeat applies once. Reading the stored
//   event needs no credential, so the worker does it on its own.
// - `connection-wake`: a connection's wake-up (a staged connect's expiry, a sync pass), handed to
//   the connections process, which holds the connection's lock for it.
import {
  applyStoredPaymentEvent,
  applyTextEvent,
  errorForLog,
  recordIntegrationEvents,
  recordPaymentEvent,
} from "@composable-os/core";
import type { JobKind } from "@composable-os/core/queue";
import { jsonColumn } from "@composable-os/db";
import { paymentEventDeps } from "../integrations/payments.ts";
import { connectionsOf, connectionsRuntime } from "./client.ts";
import { WAKE_JOB } from "./host.ts";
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
    const done = await applyTextEvent(db.query, payload);
    if (done === "ignored") console.warn("text: a delivered event was not one this host applies");
  } else {
    console.warn(`connections: no delivery for ${row.vendor} events`);
  }
  const now = new Date();
  await db.batch([
    db.query
      .updateTable("core_connection_event")
      .set({ delivered_at: now.toISOString() })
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
