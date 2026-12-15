// The connections process's rows (stage 73 step 2, migration 1790): a connection's plain state by
// part and key, its sealed credentials, its action journal and its inbound events, in the client's
// schema. Only the connections process writes them; the worker reads an event to deliver it.
import { newId } from "@composable-os/core";
import { JOBS_CHANNEL } from "@composable-os/core/queue";
import type { CrmDb } from "@composable-os/db";
import { jsonColumn, jsonColumnOf } from "@composable-os/db";
import { notifyStatement } from "@composable-os/db/notify";
import { sql } from "kysely";
import type { ActionStatus, InboundEvent, Journal, Secrets, Store } from "./gatekeeper.ts";
import type { SecretKey } from "./seal.ts";

/** The job kind that delivers a stored inbound event (deliver.ts). */
export const EVENT_JOB = "connection-event";

const now = () => new Date().toISOString();

/** A JSON store over core_connection_state for one connection's `part`. */
export function stateStore(db: CrmDb, connectionId: string, part: string): Store {
  return {
    async get<T>(key: string) {
      const row = await db.query
        .selectFrom("core_connection_state")
        .select("value")
        .where("connection_id", "=", connectionId)
        .where("part", "=", part)
        .where("key", "=", key)
        .executeTakeFirst();
      // A bare string is a value too (an id the fake provider keeps): never parsed again.
      return row ? jsonColumnOf<T>(db, row.value) : null;
    },
    async put(key, value) {
      const at = now();
      await db.query
        .insertInto("core_connection_state")
        .values({
          connection_id: connectionId,
          part,
          key,
          value: JSON.stringify(value ?? null),
          updated_at: at,
        })
        .onConflict((oc) =>
          oc
            .columns(["connection_id", "part", "key"])
            .doUpdateSet({ value: (eb) => eb.ref("excluded.value"), updated_at: at }),
        )
        .execute();
    },
    async delete(key) {
      await db.query
        .deleteFrom("core_connection_state")
        .where("connection_id", "=", connectionId)
        .where("part", "=", part)
        .where("key", "=", key)
        .execute();
    },
    async list<T>(prefix = "") {
      let query = db.query
        .selectFrom("core_connection_state")
        .select(["key", "value"])
        .where("connection_id", "=", connectionId)
        .where("part", "=", part);
      if (prefix) query = query.where(sql<boolean>`starts_with(key, ${prefix})`);
      const rows = await query.orderBy("key").execute();
      return rows.map((r) => [r.key, jsonColumnOf<T>(db, r.value)] as [string, T]);
    },
  };
}

/** Moves every key of `from` to `to` (a staged account becoming the account). */
export async function movePart(
  db: CrmDb,
  connectionId: string,
  from: string,
  to: string,
): Promise<void> {
  await db.batch([
    db.query
      .deleteFrom("core_connection_state")
      .where("connection_id", "=", connectionId)
      .where("part", "=", to),
    db.query
      .updateTable("core_connection_state")
      .set({ part: to, updated_at: now() })
      .where("connection_id", "=", connectionId)
      .where("part", "=", from),
  ]);
}

/** Deletes every row a connection has in the connections process's tables. */
export async function forgetConnection(db: CrmDb, connectionId: string): Promise<void> {
  await db.batch([
    db.query.deleteFrom("core_connection_state").where("connection_id", "=", connectionId),
    db.query.deleteFrom("core_connection_secret").where("connection_id", "=", connectionId),
    db.query.deleteFrom("core_connection_action").where("connection_id", "=", connectionId),
    db.query
      .deleteFrom("core_connection_event")
      .where("connection_id", "=", connectionId)
      .where("delivered_at", "is not", null),
  ]);
}

/** Deletes every key of one part. */
export async function forgetPart(db: CrmDb, connectionId: string, part: string): Promise<void> {
  await db.query
    .deleteFrom("core_connection_state")
    .where("connection_id", "=", connectionId)
    .where("part", "=", part)
    .execute();
}

/**
 * A connection's credentials under `prefix` (the account's, or a staged account's), sealed with
 * `key`, bound to the schema's handle, the connection and the name.
 */
export function secretStore(
  db: CrmDb,
  key: SecretKey,
  scope: string,
  connectionId: string,
  prefix: string,
): Secrets {
  const binding = (name: string) => `${scope}:${connectionId}:${name}`;
  return {
    async get(name) {
      const row = await db.query
        .selectFrom("core_connection_secret")
        .select("sealed")
        .where("connection_id", "=", connectionId)
        .where("name", "=", `${prefix}${name}`)
        .executeTakeFirst();
      return row ? key.open(row.sealed, binding(name)) : null;
    },
    async put(name, value) {
      const sealed = await key.seal(value, binding(name));
      const at = now();
      await db.query
        .insertInto("core_connection_secret")
        .values({ connection_id: connectionId, name: `${prefix}${name}`, sealed, updated_at: at })
        .onConflict((oc) =>
          oc.columns(["connection_id", "name"]).doUpdateSet({ sealed, updated_at: at }),
        )
        .execute();
    },
    async delete(name) {
      await db.query
        .deleteFrom("core_connection_secret")
        .where("connection_id", "=", connectionId)
        .where("name", "=", `${prefix}${name}`)
        .execute();
    },
  };
}

/** Renames a staged account's credentials to the account's (the binding is the bare name). */
export async function moveSecrets(
  db: CrmDb,
  connectionId: string,
  from: string,
  to: string,
): Promise<void> {
  const rows = await db.query
    .selectFrom("core_connection_secret")
    .select(["name", "sealed"])
    .where("connection_id", "=", connectionId)
    .where(sql<boolean>`starts_with(name, ${from})`)
    .execute();
  const at = now();
  await db.batch([
    db.query
      .deleteFrom("core_connection_secret")
      .where("connection_id", "=", connectionId)
      .where(sql<boolean>`starts_with(name, ${to})`),
    ...rows.map((row) =>
      db.query
        .updateTable("core_connection_secret")
        .set({ name: `${to}${row.name.slice(from.length)}`, updated_at: at })
        .where("connection_id", "=", connectionId)
        .where("name", "=", row.name),
    ),
  ]);
}

/** One resource's action journal over core_connection_action. */
export function journalOf(db: CrmDb, connectionId: string, resourceKey: string): Journal {
  return {
    async add(body) {
      const at = now();
      // The next number in the resource's journal, taken in the insert itself.
      const row = await sql<{ action: string | number }>`
        INSERT INTO core_connection_action (connection_id, resource_key, action, status, body, created_at, updated_at)
        SELECT ${connectionId}, ${resourceKey},
          COALESCE(MAX(action), 0) + 1, 'pending', ${JSON.stringify(body ?? null)}::jsonb,
          ${at}::timestamptz, ${at}::timestamptz
        FROM core_connection_action
        WHERE connection_id = ${connectionId} AND resource_key = ${resourceKey}
        RETURNING action`.execute(db.query);
      const action = row.rows[0]?.action;
      if (action === undefined) throw new Error("The action could not be journalled");
      return Number(action);
    },
    async get<T>(action: number) {
      const row = await db.query
        .selectFrom("core_connection_action")
        .select(["status", "body"])
        .where("connection_id", "=", connectionId)
        .where("resource_key", "=", resourceKey)
        .where("action", "=", action)
        .executeTakeFirst();
      return row ? { status: row.status as ActionStatus, body: jsonColumn(row.body) as T } : null;
    },
    async set(action, status, body) {
      await db.query
        .updateTable("core_connection_action")
        .set({
          status,
          updated_at: now(),
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        })
        .where("connection_id", "=", connectionId)
        .where("resource_key", "=", resourceKey)
        .where("action", "=", action)
        .execute();
    },
    async list<T>(status?: ActionStatus) {
      let query = db.query
        .selectFrom("core_connection_action")
        .select(["action", "status", "body"])
        .where("connection_id", "=", connectionId)
        .where("resource_key", "=", resourceKey);
      if (status) query = query.where("status", "=", status);
      const rows = await query.orderBy("action").execute();
      return rows.map((r) => ({
        action: Number(r.action),
        status: r.status as ActionStatus,
        body: jsonColumn(r.body) as T,
      }));
    },
  };
}

/**
 * Stores a verified inbound event and queues its delivery in one transaction (ADR 0113): the
 * event's id is the key, so a provider's retry stores nothing and queues nothing. Says whether it
 * was a repeat.
 */
export async function storeEvent(
  db: CrmDb,
  input: {
    scope: string;
    connectionId: string;
    resourceKey: string;
    vendor: string;
    event: InboundEvent;
  },
): Promise<{ duplicate: boolean }> {
  const { connectionId, event } = input;
  const seen = await db.query
    .selectFrom("core_connection_event")
    .select("event_id")
    .where("connection_id", "=", connectionId)
    .where("event_id", "=", event.id)
    .executeTakeFirst();
  if (seen) return { duplicate: true };
  const at = now();
  const job = { connectionId, eventId: event.id };
  // The event and its delivery job in one statement: the job is queued only when the event is new
  // (two deliveries of one id at once store one event and queue one job).
  const insert = sql`
    WITH stored AS (
      INSERT INTO core_connection_event
        (connection_id, event_id, resource_key, vendor, type, payload, received_at, delivered_at)
      VALUES (${connectionId}, ${event.id}, ${input.resourceKey}, ${input.vendor},
        ${event.type.slice(0, 200)}, ${JSON.stringify(event.payload ?? null)}::jsonb,
        ${at}::timestamptz, NULL)
      ON CONFLICT (connection_id, event_id) DO NOTHING
      RETURNING event_id
    )
    INSERT INTO core_jobs (id, kind, key, payload, due_at, attempts, state, created_at)
    SELECT ${newId("queueJob")}, ${EVENT_JOB}, NULL,
      ${JSON.stringify(job)}::jsonb, ${at}::timestamptz, 0, 'waiting', ${at}::timestamptz
    FROM stored`.compile(db.query);
  // The notice that wakes the worker for this client, sent when the batch commits.
  await db.batch([insert, notifyStatement(JOBS_CHANNEL, input.scope)]);
  return { duplicate: false };
}

/** The most recent events of one resource, newest first. */
export async function recentEvents(
  db: CrmDb,
  connectionId: string,
  resourceKey: string,
  limit: number,
): Promise<{ id: string; type: string; payload: unknown }[]> {
  const rows = await db.query
    .selectFrom("core_connection_event")
    .select(["event_id", "type", "payload"])
    .where("connection_id", "=", connectionId)
    .where("resource_key", "=", resourceKey)
    .orderBy("received_at", "desc")
    .limit(limit)
    .execute();
  return rows.map((r) => ({ id: r.event_id, type: r.type, payload: jsonColumn(r.payload) }));
}
