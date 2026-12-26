// Members' files (stage 150, ADR 2100): the rows of core_member_file, and every path that attaches,
// opens or deletes one. A picture or a private file a member adds from their phone, or a picture
// staff add to what members read. Beside the staff's record files (records/files.ts), never among
// them.
//
// Who may be shown one is decided here, once, for every operation:
//
//   shared    whoever may read the record it is on, now, through the visibility seam, while its
//             field still holds it and nobody in it has asked for it to be taken down
//   private   the person it belongs to or their live guardian, while the record is live; and staff
//             who may read the record and hold the permission the field names
//             (a proof for leaving, ADR 2212: staff who hold `subscriptions:manage`)
//   profile   the person, their live guardian, and staff who may read the person. Nobody else, until
//             a person can say what others see of them
import type { CoreDatabase } from "@composable-os/db";
import { type CompiledQuery, type Kysely, sql } from "kysely";
import { isMinor, personFacts } from "../agreements/due.ts";
import { ForbiddenError, RateLimitedError, ValidationError } from "../errors.ts";
import { objectTableOf } from "../extensions/schema.ts";
import { getObject, listObjects } from "../fields/index.ts";
import type { FieldDefinition, ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import { loadRecord } from "../operations/record-shape.ts";
import { holdsPermission } from "../principals.ts";
import { jsonList } from "../records/common.ts";
import { FILE_PURGE_BATCH, FILE_PURGE_ROUNDS, STAGED_FILE_HOURS } from "../records/files.ts";
import { isLiveDependant } from "../visibility/guardians.ts";
import { orgReader, readyCircle } from "../visibility/index.ts";

export const MEMBER_FILE_USES = ["shared", "private", "profile"] as const;
export type MemberFileUse = (typeof MEMBER_FILE_USES)[number];

/** Where members' files are kept in the bucket: their own prefix. */
export const MEMBER_FILES_PREFIX = "photos/";
/** The most files a member's account sends in one of the business's days. */
export const MEMBER_FILES_PER_DAY = 30;
/** The most pictures an account may have made in a day, the refused ones counted. */
export const MEMBER_PICTURE_TRIES_PER_DAY = 60;
/** A turn never given back (the host stopped) lapses after this: longer than a full queue takes. */
const TURN_LAPSES_MS = 5 * 60_000;
/** The most a member's files take, both sizes of each counted. */
export const MEMBER_FILES_MAX_BYTES = 500 * 1024 * 1024;

/** The setting that says whether a child's account may share pictures (core_settings). */
export const MEMBER_PHOTOS_SETTING = "member_photos";

export interface MemberFileRow {
  id: string;
  use: MemberFileUse;
  person_id: string | null;
  customer_id: string | null;
  user_id: string | null;
  type: "image/jpeg" | "application/pdf";
  key: string;
  bytes: number;
  width: number | null;
  height: number | null;
  small_key: string | null;
  small_bytes: number;
  object_type: string | null;
  record_id: string | null;
  field: string | null;
  attached_at: string | null;
  hidden_at: string | null;
  asked_at: string | null;
  asked_by: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export async function memberFile(
  db: Kysely<CoreDatabase>,
  id: string,
): Promise<MemberFileRow | undefined> {
  return (await db
    .selectFrom("core_member_file")
    .selectAll()
    .where("id", "=", id)
    .executeTakeFirst()) as MemberFileRow | undefined;
}

/** The field of `object` that holds members' files of this use, by name. */
function memberField(
  row: MemberFileRow,
): { object: ObjectDefinition; field: FieldDefinition } | null {
  const object = row.object_type ? getObject(row.object_type) : undefined;
  const field = object?.fields.find((f) => f.name === row.field && f.fieldType === "file");
  return object && field && field.options?.members === row.use ? { object, field } : null;
}

/** Whether the caller is, or acts now for, this Person. */
export async function actsFor(ctx: HandlerContext, personId: string): Promise<boolean> {
  const caller = ctx.principal;
  if (caller.kind !== "customer") return false;
  return caller.personId === personId || isLiveDependant(ctx.db, caller.personId, personId);
}

/**
 * Whether the caller may be shown this file now (the rule at the top of this module). `checking`:
 * for staff who check what was asked to be taken down, a hidden picture too.
 */
export async function mayOpen(
  ctx: HandlerContext,
  row: MemberFileRow,
  { checking = false }: { checking?: boolean } = {},
): Promise<boolean> {
  const caller = ctx.principal;
  if (caller.kind !== "staff" && caller.kind !== "customer") return false;
  if (row.use === "profile") {
    const person = getObject("person");
    if (!row.person_id || !person) return false;
    if (caller.kind === "customer") return actsFor(ctx, row.person_id);
    return (await loadRecord(ctx, person, row.person_id)) !== null;
  }
  if (row.use === "private" && row.object_type === LEAVING_PROOF) return mayOpenProof(ctx, row);
  const at = memberField(row);
  if (!at || !row.record_id) return false;
  const holds = (record: { values: Record<string, unknown> } | null) =>
    record?.values[at.field.name] === row.id;
  if (row.use === "shared") {
    if (row.hidden_at !== null && !(checking && caller.kind === "staff")) return false;
    // A post somebody else made (ADR 2090) is read by whoever takes part in its circle, so ask that
    // first: unasked, only the post's own author would be shown its picture.
    await readyCircle(ctx, at.object);
    return holds(await loadRecord(ctx, at.object, row.record_id));
  }
  if (caller.kind === "customer") {
    if (!row.person_id || !(await actsFor(ctx, row.person_id))) return false;
    // Theirs whatever else they may read, as long as its record is live and still holds it.
    return holds(await loadRecord(orgReader(ctx.db), at.object, row.record_id));
  }
  // A restricted permission of the pack (ADR 0625): an admin's, or one an admin granted.
  const readers = at.field.options?.readers;
  const named =
    readers !== undefined &&
    (ctx.user.role === "admin" || (ctx.permissionGrants ?? []).includes(readers));
  if (!named) return false;
  return holds(await loadRecord(ctx, at.object, row.record_id));
}

/** Where a private file that proves why somebody leaves is kept (ADR 2212): a core row, no pack's. */
export const LEAVING_PROOF = "subscription_leaving";

/** The rule for a proof: the person it belongs to, and staff who look after subscriptions. */
async function mayOpenProof(ctx: HandlerContext, row: MemberFileRow): Promise<boolean> {
  const held = await ctx.db
    .selectFrom("core_subscription_leaving")
    .select("id")
    .where("id", "=", row.record_id ?? "")
    .where("proof_file", "=", row.id)
    .executeTakeFirst();
  if (!held) return false;
  if (ctx.principal.kind === "customer") {
    return row.person_id !== null && (await actsFor(ctx, row.person_id));
  }
  return holdsPermission(ctx.user, ctx.permissionGrants, "subscriptions:manage");
}

/** Puts a private file the caller sent on the leaving it proves, in the calling batch. */
export async function attachProof(
  ctx: HandlerContext,
  leavingId: string,
  file: string,
): Promise<void> {
  const caller = ctx.principal;
  const mine =
    caller.kind === "customer"
      ? sql`customer_id = ${caller.customerId}`
      : sql`user_id = ${ctx.user.id}`;
  const waiting = sql<boolean>`id = ${file} AND use = 'private' AND attached_at IS NULL AND ${mine} AND created_at >= ${waitingSince(ctx.now)}`;
  const found = await ctx.db
    .selectFrom("core_member_file")
    .select("id")
    .where(waiting)
    .executeTakeFirst();
  if (!found) {
    throw new ValidationError("That photo is no longer waiting to be added. Send it again", {
      field: "proof",
      rule: "file_not_found",
    });
  }
  ctx.write(
    memberFileGuard(
      ctx.db,
      "attach",
      sql`(SELECT count(*) = 1 FROM core_member_file WHERE ${waiting})`,
    ),
    ctx.db
      .updateTable("core_member_file")
      .set({
        object_type: LEAVING_PROOF,
        record_id: leavingId,
        field: "proof_file",
        attached_at: ctx.now,
      })
      .where(waiting)
      .compile(),
  );
}

/** Whether children's accounts may share pictures: off until a human admin turns it on. */
export async function childrenMayShare(db: Kysely<CoreDatabase>): Promise<boolean> {
  const { rows } = await sql<{ on: boolean | null }>`
    SELECT (value ->> 'childrenMayShare') = 'true' AS "on" FROM core_settings
    WHERE key = ${MEMBER_PHOTOS_SETTING}`.execute(db);
  return rows[0]?.on === true;
}

/** Refuses a shared picture from a child's account while children may not share. */
export async function assertMayShare(ctx: HandlerContext, personId: string): Promise<void> {
  const { db } = ctx;
  // The host's one answer to who is a child (ADR 2040): marked by staff, or by their date of birth,
  // or with none held, somebody's live dependant.
  const child = isMinor(await personFacts(db, personId, ctx.now));
  if (child && !(await childrenMayShare(db))) {
    throw new ForbiddenError("You can't share photos here yet.", {
      rule: "child_no_sharing",
    });
  }
}

// --- Turns ---------------------------------------------------------------------------------------

/**
 * Runs `make` in this account's turn: one picture at a time for each account, and so many a day,
 * whatever came of them. All the host's clients share the thread that makes them, so no one account
 * may fill its queue. The turn is taken and given back outside the operation's own batch: a refused
 * upload keeps nothing, and its try must still count.
 */
export async function inPictureTurn<T>(
  ctx: HandlerContext,
  day: string,
  make: () => Promise<T>,
): Promise<T> {
  const customer = ctx.principal.kind === "customer" ? ctx.principal.customerId : null;
  const account = customer ?? ctx.user.id;
  // Staff are held to one at a time only, as they are to no daily number of photos.
  const most = customer ? MEMBER_PICTURE_TRIES_PER_DAY : Number.MAX_SAFE_INTEGER;
  const lapsed = new Date(Date.parse(ctx.now) - TURN_LAPSES_MS).toISOString();
  const { rows } = await sql<{ account: string }>`
    INSERT INTO core_member_file_turn AS t (account, day, tries, tried_at, making_at)
    VALUES (${account}, ${day}, 1, ${ctx.now}, ${ctx.now})
    ON CONFLICT (account) DO UPDATE SET day = excluded.day, tried_at = excluded.tried_at,
      making_at = excluded.making_at,
      tries = CASE WHEN t.day = excluded.day THEN t.tries + 1 ELSE 1 END
    WHERE (t.making_at IS NULL OR t.making_at < ${lapsed})
      AND (t.day <> excluded.day OR t.tries < ${most})
    RETURNING account`.execute(ctx.db);
  if (!rows.length) {
    const turn = await ctx.db
      .selectFrom("core_member_file_turn")
      .select(["day", "tries"])
      .where("account", "=", account)
      .executeTakeFirst();
    if (turn?.day === day && Number(turn.tries) >= most) {
      throw new ValidationError("You've tried a lot of photos today. You can add more tomorrow.", {
        reason: "day_full",
        max: most,
      });
    }
    throw new RateLimitedError("Your last photo is still being added. Try again in a moment.", {
      reason: "busy",
    });
  }
  try {
    return await make();
  } finally {
    await ctx.db
      .updateTable("core_member_file_turn")
      .set({ making_at: null })
      .where("account", "=", account)
      .where("making_at", "=", ctx.now)
      .execute();
  }
}

// --- Attaching -----------------------------------------------------------------------------------

const waitingSince = (now: string) =>
  new Date(Date.parse(now) - STAGED_FILE_HOURS * 3_600_000).toISOString();

/** A guard row for the batch: it fails whole, naming `rule`, when `ok` is false at commit. */
export function memberFileGuard(
  db: Kysely<CoreDatabase>,
  rule: "cap" | "day" | "person" | "attach" | "waiting",
  ok: ReturnType<typeof sql>,
): CompiledQuery {
  return sql`INSERT INTO core_member_file_guard (rule, ok) SELECT ${rule}, ${ok}`.compile(db);
}

/**
 * The statements that put a member's file on a record's field, in the record's own batch: the
 * caller's own upload, of the use the field takes, waiting (sent within the day, on nothing yet).
 * A private one goes only on a record of the person it belongs to. Anything else is refused the
 * same way, whatever the reason; the batch fails whole if it was taken or deleted meanwhile.
 */
export async function attachMemberFile(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  field: FieldDefinition,
  file: string,
  sender: { customer: string; person: string } | { user: string },
  record: Readonly<Record<string, unknown>>,
): Promise<CompiledQuery[]> {
  const use = field.options?.members as "shared" | "private";
  const mine =
    "customer" in sender ? sql`customer_id = ${sender.customer}` : sql`user_id = ${sender.user}`;
  const waiting = sql<boolean>`id = ${file} AND use = ${use} AND attached_at IS NULL AND ${mine} AND created_at >= ${waitingSince(ctx.now)}`;
  const found = await ctx.db
    .selectFrom("core_member_file")
    .select(["id", "person_id"])
    .where(waiting)
    .executeTakeFirst();
  const owner = object.customer ? record[object.customer.field] : undefined;
  if (!found || (use === "private" && found.person_id !== owner)) {
    throw new ValidationError(
      `${object.name}.${field.name}: no file of yours is waiting to be added: send it again`,
      { field: field.name, rule: "file_not_found" },
    );
  }
  if (use === "shared" && "customer" in sender) await assertMayShare(ctx, sender.person);
  return [
    memberFileGuard(
      ctx.db,
      "attach",
      sql`(SELECT count(*) = 1 FROM core_member_file WHERE ${waiting})`,
    ),
    ctx.db
      .updateTable("core_member_file")
      .set({ object_type: object.name, record_id: id, field: field.name, attached_at: ctx.now })
      .where(waiting)
      .compile(),
  ];
}

// --- Deleting ------------------------------------------------------------------------------------
//
// Every delete of a row queues both its stored sizes (migration 2300, by trigger), drained after
// the commit and by the 10-minute cron.

/** The statements an erase adds: the People's own files, and their name off what they asked down. */
export function eraseMemberFiles(ctx: HandlerContext, personIds: readonly string[]): void {
  const people = jsonList(personIds);
  ctx.write(
    ctx.db.deleteFrom("core_member_file").where("person_id", "in", people),
    sql`UPDATE core_member_file SET asked_by = NULL WHERE asked_by IN
      (SELECT id FROM core_customer WHERE person_id IN ${people})`.compile(ctx.db),
  );
}

/**
 * Whether a customer may delete this file: one their account sent, or one whose account is gone (a
 * merge deletes one of two) that is now theirs or their child's. One that somebody else's account
 * sent about them, as a parent does, stays its sender's to delete.
 */
export async function mayDelete(ctx: HandlerContext, row: MemberFileRow): Promise<boolean> {
  const caller = ctx.principal;
  if (caller.kind !== "customer" || !row.customer_id) return false;
  if (row.customer_id === caller.customerId) return true;
  if (!row.person_id || !(await actsFor(ctx, row.person_id))) return false;
  const sender = await ctx.db
    .selectFrom("core_customer")
    .select("id")
    .where("id", "=", row.customer_id)
    .executeTakeFirst();
  return sender === undefined;
}

/** A merge: the duplicate's files are the survivor's, but for a second profile picture. */
export function mergeMemberFiles(ctx: HandlerContext, survivorId: string, mergedId: string): void {
  ctx.write(
    sql`DELETE FROM core_member_file WHERE use = 'profile' AND person_id = ${mergedId}
      AND EXISTS (SELECT 1 FROM core_member_file k WHERE k.use = 'profile' AND k.person_id = ${survivorId})`.compile(
      ctx.db,
    ),
    ctx.db
      .updateTable("core_member_file")
      .set({ person_id: survivorId })
      .where("person_id", "=", mergedId),
  );
}

/**
 * The daily purge: files nothing took within the day, and those of a record that has been in the
 * Trash for a day (they stopped opening the moment it went there) or is gone. A bounded number a
 * round; what is left waits for the next day.
 */
export async function purgeMemberFiles(
  db: Kysely<CoreDatabase>,
  now: Date = new Date(),
): Promise<{ deleted: number }> {
  const before = waitingSince(now.toISOString());
  const due: ReturnType<typeof sql>[] = [sql`f.attached_at IS NULL AND f.created_at < ${before}`];
  for (const object of listObjects()) {
    const table = object.fields.some((f) => f.options?.members) && objectTableOf(object.name);
    if (!table) continue;
    due.push(sql`f.object_type = ${object.name} AND NOT EXISTS (SELECT 1 FROM ${sql.table(table)} r
      WHERE r.id = f.record_id AND (r.deleted_at IS NULL OR r.deleted_at >= ${before}))`);
  }
  await db.deleteFrom("core_member_file_turn").where("tried_at", "<", before).execute();
  let deleted = 0;
  for (const where of due) {
    for (let round = 0; round < FILE_PURGE_ROUNDS; round++) {
      const { rows } = await sql<{ id: string }>`
        DELETE FROM core_member_file WHERE id IN
          (SELECT f.id FROM core_member_file f WHERE ${where} ORDER BY f.created_at LIMIT ${FILE_PURGE_BATCH})
        RETURNING id`.execute(db);
      deleted += rows.length;
      if (rows.length < FILE_PURGE_BATCH) break;
    }
  }
  return { deleted };
}
