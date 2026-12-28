// The connection to the business's lock company (stage 190, ADR 2500), as the host calls it: always
// through `callAsHost` with purpose `doors`, the only queue its gatekeeper takes. There is one a
// host, and none until an admin adds it. Nothing here can lock a door.

import type { CoreLinkedDoorTable } from "@composable-os/db";
import { type CoreDatabase, flag, jsonColumn } from "@composable-os/db";
import type { Kysely, Selectable } from "kysely";
import { ConflictError, OperationError } from "../errors.ts";
import type { IntegrationRuntime } from "../integrations/runtime.ts";
import type { DoorFor } from "./may.ts";
import { planKey } from "./settings.ts";

type Db = Kysely<CoreDatabase>;

/** The gatekeeper's one resource (its module repeats it). */
export const DOORS_URL = "doors://site";

export interface DoorsTarget {
  connectionId: string;
  resource: string;
}

/** The lock company's connection, or null when none is set up. */
export async function doorsTarget(db: Db): Promise<DoorsTarget | null> {
  const rows = await db
    .selectFrom("core_integration_connection")
    .select(["id", "resources"])
    .where("vendor", "=", "doors")
    .where("scope", "=", "org")
    .where("status", "=", "active")
    .orderBy("created_at")
    .limit(5)
    .execute();
  for (const row of rows) {
    const bound = jsonColumn<{ key?: unknown; pattern?: unknown }[]>(row.resources);
    const site = Array.isArray(bound) ? bound.find((r) => r.pattern === DOORS_URL) : undefined;
    if (typeof site?.key === "string") return { connectionId: row.id, resource: site.key };
  }
  return null;
}

/** From a moment until another; the door closes by itself at `until`. */
export interface DoorTime {
  from: string;
  until: string;
}

export interface DoorKeyRef {
  id: string;
  kind: "card" | "code";
}

export interface CompanyDoor {
  id: string;
  name: string;
  reached: boolean;
  /** Only a way out: nobody is given entry to it. */
  out: boolean;
  counts: boolean;
}

export interface CompanyEvent {
  id: string;
  door: string;
  at: string;
  what: "opened" | "refused";
  person: string | null;
  key: string | null;
  ref: string | null;
  people: number | null;
}

/** When one door opens for a person, and with which of their keys. */
export interface DoorTimes {
  door: string;
  kinds: DoorKeyRef["kind"][];
  times: DoorTime[];
}

/** What the gatekeeper's session answers (packages/gatekeeper-doors/src/types.d.ts), as core asks. */
export interface DoorsLink {
  doors(): Promise<{ company: string; mark: string; doors: CompanyDoor[] }>;
  keepKey(key: DoorKeyRef & { value: string }): Promise<unknown>;
  dropKey(key: { id: string }): Promise<unknown>;
  put(
    entries: {
      person: string;
      rev: number;
      keys: DoorKeyRef[];
      doors: DoorTimes[];
    }[],
  ): Promise<{
    taken: number;
    /** Not taken: the connection has a newer entry of theirs, by this count. */
    older: { person: string; rev: number }[];
    missing: string[];
  }>;
  open(input: { door: string; ref: string }): Promise<unknown>;
  events(input: {
    after: string | null;
  }): Promise<{ events: CompanyEvent[]; after: string | null }>;
}

export function doorsLink(
  integrations: IntegrationRuntime | undefined,
  target: DoorsTarget,
): DoorsLink {
  const call =
    (method: keyof DoorsLink) =>
    async (...args: unknown[]) => {
      if (!integrations?.callAsHost) {
        throw new OperationError("config", "Doors can't be reached from here");
      }
      const { value } = await integrations.callAsHost({
        ...target,
        method,
        args,
        purpose: "doors",
      });
      return value;
    };
  return {
    doors: call("doors"),
    keepKey: call("keepKey"),
    dropKey: call("dropKey"),
    put: call("put"),
    open: call("open"),
    events: call("events"),
  } as DoorsLink;
}

/** What someone is told when the lock company does not answer. */
export const notReached = () =>
  new ConflictError("The door can't be reached right now. Try again in a minute.", {
    rule: "door_not_reached",
  });

/** The link, for an operation that needs one now. */
export async function requireLink(ctx: {
  db: Db;
  integrations?: IntegrationRuntime | undefined;
}): Promise<{ target: DoorsTarget; link: DoorsLink }> {
  const target = await doorsTarget(ctx.db);
  if (!target) {
    throw new ConflictError("Connect a lock company first.", { rule: "no_lock_company" });
  }
  return { target, link: doorsLink(ctx.integrations, target) };
}

// --- The doors, as the host keeps them -----------------------------------------------------------

export type DoorRow = Selectable<CoreLinkedDoorTable>;

export interface HostDoor {
  row: DoorRow;
  live: boolean;
  tablet: boolean;
  /** The plans or people it is for, by `planKey`. */
  named: string[];
  /** Null: anyone who may come in at its location. */
  for: DoorFor | null;
}

/** The doors of a connection, or those by id, with who each is for. */
export async function hostDoors(
  db: Db,
  only: { connection: string } | { ids: readonly string[] },
): Promise<HostDoor[]> {
  let query = db.selectFrom("core_linked_door").selectAll();
  query =
    "connection" in only
      ? query.where("connection_id", "=", only.connection)
      : query.where("id", "in", [...only.ids, ""]);
  const rows = await query.orderBy("name").orderBy("id").execute();
  if (!rows.length) return [];
  const who = await db
    .selectFrom("core_linked_door_who")
    .selectAll()
    .where(
      "door_id",
      "in",
      rows.map((r) => r.id),
    )
    .orderBy("object_type")
    .orderBy("record_id")
    .execute();
  return rows.map((row) => {
    const mine = who.filter((w) => w.door_id === row.id);
    return {
      row,
      live: flag(row.live),
      tablet: flag(row.tablet),
      named: mine.map((w) => planKey(w.object_type, w.record_id)),
      for: doorFor(row, mine),
    };
  });
}

function doorFor(
  row: DoorRow,
  who: readonly { object_type: string; record_id: string }[],
): DoorFor | null {
  if (row.who === "plans") {
    return { who: "plans", plans: new Set(who.map((w) => planKey(w.object_type, w.record_id))) };
  }
  if (row.who === "people") {
    return { who: "people", people: new Set(who.map((w) => w.record_id)) };
  }
  if (row.who === "booked" && row.room_object && row.room_id) {
    return { who: "booked", room: { object: row.room_object, id: row.room_id } };
  }
  return null;
}
