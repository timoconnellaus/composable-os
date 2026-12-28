// The one door code (stage 169, ADR 2292). It is kept encrypted under the host's own secret and
// read here only, for two operations: a person on the staff who sets it, and a member who may come
// in now. It is in no other answer, and in no log, audit row, email, alert, search or AI's answer.
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import { adminNotice } from "../agreements/copy.ts";
import { ConflictError, OperationError } from "../errors.ts";
import { newId } from "../ids.ts";
import type { HandlerContext } from "../operation.ts";
import type { PersonCodeKeys } from "../people-codes/keys.ts";

type Db = Kysely<CoreDatabase>;

/** What a keypad takes: digits, with a star or hash. */
export const DOOR_CODE_RE = /^[0-9A-D*#]{3,12}$/i;

/** How long a code stays on a phone before the app asks again. */
export const SHOWN_SECONDS = 30;

/** What happens at the door is kept this long. */
export const DOOR_EVENT_DAYS = 90;

/** A screen left open is one showing: asked again within this, its row says until when. */
export const SAME_EVENT_MS = 5 * 60_000;

export function doorKeys(ctx: HandlerContext): PersonCodeKeys {
  if (!ctx.personCodes) {
    throw new OperationError("config", "A door code needs the host's auth secret");
  }
  return ctx.personCodes;
}

export async function sealCode(ctx: HandlerContext, code: string): Promise<string> {
  return doorKeys(ctx).encrypt(new TextEncoder().encode(code));
}

/** The code at `location`. Whoever calls this has decided that its reader may have it. */
export async function readCode(ctx: HandlerContext, location: string): Promise<string> {
  const row = await ctx.db
    .selectFrom("core_door")
    .select("code_enc")
    .where("location_id", "=", location)
    .executeTakeFirst();
  if (!row?.code_enc) throw new ConflictError("No door code is set.", { rule: "no_door_code" });
  return new TextDecoder().decode(await doorKeys(ctx).decrypt(row.code_enc));
}

export type DoorEventKind = "shown" | "stopped";

/**
 * Writes down what happened at the door. The same thing again within a few minutes (a screen that
 * asks every half minute) is the same row, with a later `last_at`.
 */
export async function queueDoorEvent(
  ctx: HandlerContext,
  event: {
    location: string;
    personId: string;
    deviceId?: string | null;
    what: DoorEventKind;
    reason?: string | null;
  },
): Promise<void> {
  const last = await ctx.db
    .selectFrom("core_door_event")
    .select(["id", "what", "reason", "last_at"])
    .where("person_id", "=", event.personId)
    .where("location_id", "=", event.location)
    .orderBy("at", "desc")
    .orderBy("id", "desc")
    .limit(1)
    .executeTakeFirst();
  if (
    last &&
    last.what === event.what &&
    last.reason === (event.reason ?? null) &&
    Date.parse(ctx.now) - Date.parse(last.last_at) < SAME_EVENT_MS
  ) {
    ctx.write(
      ctx.db.updateTable("core_door_event").set({ last_at: ctx.now }).where("id", "=", last.id),
    );
    return;
  }
  ctx.write(
    ctx.db.insertInto("core_door_event").values({
      id: newId("doorEvent"),
      location_id: event.location,
      person_id: event.personId,
      device_id: event.deviceId ?? null,
      what: event.what,
      reason: event.reason ?? null,
      at: ctx.now,
      last_at: ctx.now,
    }),
  );
}

/** Deletes what is older than the days it is kept. */
export async function purgeDoorEvents(db: Db, now: string): Promise<number> {
  const before = new Date(Date.parse(now) - DOOR_EVENT_DAYS * 86_400_000).toISOString();
  const { numDeletedRows } = await db
    .deleteFrom("core_door_event")
    .where("at", "<", before)
    .executeTakeFirst();
  const linked = await db
    .deleteFrom("core_linked_door_event")
    .where("at", "<", before)
    .executeTakeFirst();
  return Number(numDeletedRows ?? 0) + Number(linked.numDeletedRows ?? 0);
}

/**
 * Tells admins when a code has not been changed for as many weeks as the business said, and again
 * each time as many have gone by. It names the place and never the code.
 */
export async function remindDoorCodes(db: Db, now: string): Promise<number> {
  const rows = await db
    .selectFrom("core_door as d")
    .innerJoin("core_location as l", "l.id", "d.location_id")
    .select(["d.location_id", "d.code_set_at", "d.remind_weeks", "l.name"])
    .where("d.way", "=", "code")
    .where("d.linked", "=", 0)
    .where("d.code_set_at", "is not", null)
    .where("d.remind_weeks", "is not", null)
    .execute();
  let told = 0;
  for (const row of rows) {
    if (!row.code_set_at || row.remind_weeks === null) continue;
    const weeks = Number(row.remind_weeks);
    const turn = Math.floor(
      (Date.parse(now) - Date.parse(row.code_set_at)) / (weeks * 7 * 86_400_000),
    );
    if (turn < 1) continue;
    const old = turn * weeks;
    await adminNotice(db, now, {
      title: "Time to change the door code",
      body:
        `The door code at ${row.name} has been the same for ${old} ${old === 1 ? "week" : "weeks"}. ` +
        "Change it on the door, then in Settings, Getting in. People who may come in see the new one straight away.",
      dedupeKey: `door.code:${row.location_id}:${row.code_set_at}:${old}`,
    });
    told++;
  }
  return told;
}
