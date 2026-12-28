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
//             who may read the record and hold the permission the field names. A picture of a card
//             sent as proof (ADR 2301) is one: its staff are those with proof:check. So is a proof
//             for leaving (ADR 2212): staff who hold `subscriptions:manage`. On an object whose
//             every record is private (ADR 2320), who may read the record: it names nobody
//   a letter  a private file sent for a health check (stage 177): who sent it, and the staff who
//             read health answers
//   profile   the person, their live guardian, and staff who may read the person; and, to look at
//             only (`looking`), another customer the person is shown to: beside what they posted, or
//             on a class list they said yes to, never a child's (visibility/shown.ts, ADR 2160)
import type { CoreDatabase } from "@composable-os/db";
import { type CompiledQuery, type Kysely, sql } from "kysely";
import { isMinor, personFacts } from "../agreements/due.ts";
import { ForbiddenError, RateLimitedError, ValidationError } from "../errors.ts";
import { objectTableOf } from "../extensions/schema.ts";
import { getObject, listObjects } from "../fields/index.ts";
import type { FieldDefinition, ObjectDefinition } from "../fields/types.ts";
import { HEALTH_LETTER } from "../health/people.ts";
import type { HandlerContext } from "../operation.ts";
import { loadRecord } from "../operations/record-shape.ts";
import { onTodaysLists } from "../pack-role-today.ts";
import { holdsPermission } from "../principals.ts";
import { jsonList } from "../records/common.ts";
import { FILE_PURGE_BATCH, FILE_PURGE_ROUNDS, STAGED_FILE_HOURS } from "../records/files.ts";
import { isLiveDependant } from "../visibility/guardians.ts";
import { orgReader, orgReaderFor, readyCircle } from "../visibility/index.ts";
import { isShownTo } from "../visibility/shown.ts";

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

/** What a picture of a card sent as proof is on (ADR 2301): `core_person_proof`, no pack's record. */
const PROOF_CARD = { object: "personProof", field: "card" } as const;

/** What a photo of what happened is on (ADR 2400): `core_warning`. */
const WARNING_PHOTO = { object: "warning", field: "photo" } as const;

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
 * Whether a pack role holds the caller to some of the People: of profile pictures it is then shown
 * only those on its lists of the day (a coach's classes today, stage 173), and none without one.
 */
export function heldToRole(ctx: HandlerContext): boolean {
  return Boolean(ctx.roleToday || ctx.roleLooksAfter || ctx.roleMine || ctx.roleWrites);
}

/**
 * Whether the caller may be shown this file now (the rule at the top of this module). `checking`:
 * for staff who check what was asked to be taken down, a hidden picture too. `looking`: only to
 * show it, so a profile picture of someone else the caller is shown too. Left out, a customer has
 * their own and their child's alone, as whatever changes one needs.
 */
export async function mayOpen(
  ctx: HandlerContext,
  row: MemberFileRow,
  { checking = false, looking = false }: { checking?: boolean; looking?: boolean } = {},
): Promise<boolean> {
  const caller = ctx.principal;
  if (caller.kind !== "staff" && caller.kind !== "customer") return false;
  if (row.use === "profile") {
    const person = getObject("person");
    if (!row.person_id || !person) return false;
    if (caller.kind === "customer") {
      if (await actsFor(ctx, row.person_id)) return true;
      return looking && isShownTo(ctx, row.person_id);
    }
    if (heldToRole(ctx)) {
      const at = Date.parse(ctx.roleTodayAt ?? ctx.now);
      const today = await onTodaysLists(ctx.db, ctx.roleToday, [row.person_id], at);
      if (!today.has(row.person_id)) return false;
    }
    return (await loadRecord(ctx, person, row.person_id)) !== null;
  }
  if (
    row.use === "private" &&
    (row.object_type === LEAVING_PROOF || row.object_type === PAUSE_PROOF)
  )
    return mayOpenProof(ctx, row);
  if (row.object_type === HEALTH_LETTER) return mayOpenLetter(ctx, row);
  if (row.object_type === PROOF_CARD.object) {
    const person = getObject("person");
    if (!row.person_id || !person) return false;
    if (caller.kind === "customer") return actsFor(ctx, row.person_id);
    const may = ctx.user.role === "admin" || (ctx.permissionGrants ?? []).includes("proof:check");
    return may && (await loadRecord(ctx, person, row.person_id)) !== null;
  }
  // What happened is private to the staff who may put people on hold (ADR 2400): never the person.
  if (row.object_type === WARNING_PHOTO.object) {
    const person = getObject("person");
    if (caller.kind !== "staff" || !row.person_id || !person) return false;
    const may = holdsPermission(ctx.user, ctx.permissionGrants, "people:hold");
    return may && (await loadRecord(ctx, person, row.person_id)) !== null;
  }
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
    // Theirs whatever else they may read, as long as its record is live and still holds it. One on a
    // private record (ADR 2030) is its person's alone, not their guardian's.
    const reader =
      row.person_id === caller.personId ? orgReaderFor(ctx.db, row.person_id) : orgReader(ctx.db);
    return holds(await loadRecord(reader, at.object, row.record_id));
  }
  // Every record private (ADR 2320): who the seam gives the record is who opens its file.
  if (at.object.customer?.private === true) {
    return holds(await loadRecord(ctx, at.object, row.record_id));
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
/** And one that proves a special reason to pause (ADR 2224). */
export const PAUSE_PROOF = "subscription_pause_ask";

/** The rule for a proof: the person it belongs to, and staff who look after subscriptions. */
async function mayOpenProof(ctx: HandlerContext, row: MemberFileRow): Promise<boolean> {
  const held = await ctx.db
    .selectFrom(
      row.object_type === PAUSE_PROOF ? "core_subscription_pause_ask" : "core_subscription_leaving",
    )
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

/** Puts a private file the caller sent on the leaving or the ask it proves, in the calling batch. */
export async function attachProof(
  ctx: HandlerContext,
  recordId: string,
  file: string,
  object: typeof LEAVING_PROOF | typeof PAUSE_PROOF = LEAVING_PROOF,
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
        object_type: object,
        record_id: recordId,
        field: "proof_file",
        attached_at: ctx.now,
      })
      .where(waiting)
      .compile(),
  );
}

/**
 * Whether the caller may be shown a doctor's letter (stage 177, ADR 2372): the account that sent it,
 * while it still acts for its Person, or that Person once grown up; and staff who read health
 * answers. Another parent, and everyone else on the staff, may not.
 */
async function mayOpenLetter(ctx: HandlerContext, row: MemberFileRow): Promise<boolean> {
  const caller = ctx.principal;
  if (caller.kind === "customer") {
    if (!row.person_id || !(await actsFor(ctx, row.person_id))) return false;
    if (row.customer_id === caller.customerId) return true;
    if (row.person_id !== caller.personId) return false;
    return !isMinor(await personFacts(ctx.db, row.person_id, ctx.now));
  }
  if (!holdsPermission(ctx.user, ctx.permissionGrants, "agreements:health")) return false;
  const person = getObject("person");
  // Kept after an erase: nobody's, and still only for those who read answers.
  if (!row.person_id) return true;
  return person !== undefined && (await loadRecord(ctx, person, row.person_id)) !== null;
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
  const placed = await placeFile(ctx, file, sql`use = ${use} AND ${mine}`, {
    object: object.name,
    id,
    field: field.name,
  });
  const owner = object.customer ? record[object.customer.field] : undefined;
  if (!placed || (use === "private" && placed.personId !== owner)) {
    throw new ValidationError(
      `${object.name}.${field.name}: no file of yours is waiting to be added: send it again`,
      { field: field.name, rule: "file_not_found" },
    );
  }
  if (use === "shared" && "customer" in sender) await assertMayShare(ctx, sender.person);
  return placed.statements;
}

/** A waiting file's Person, and the statements that put it where it goes; null when none is. */
async function placeFile(
  ctx: HandlerContext,
  file: string,
  is: ReturnType<typeof sql>,
  to: { object: string; id: string; field: string },
): Promise<{ personId: string | null; statements: CompiledQuery[] } | null> {
  const waiting = sql<boolean>`id = ${file} AND attached_at IS NULL AND created_at >= ${waitingSince(ctx.now)} AND ${is}`;
  const found = await ctx.db
    .selectFrom("core_member_file")
    .select("person_id")
    .where(waiting)
    .executeTakeFirst();
  if (!found) return null;
  return {
    personId: found.person_id,
    statements: [
      memberFileGuard(
        ctx.db,
        "attach",
        sql`(SELECT count(*) = 1 FROM core_member_file WHERE ${waiting})`,
      ),
      ctx.db
        .updateTable("core_member_file")
        .set({ object_type: to.object, record_id: to.id, field: to.field, attached_at: ctx.now })
        .where(waiting)
        .compile(),
    ],
  };
}

/** Puts the picture of a card on the proof a customer sends with it, in the proof's batch. */
export async function attachProofCard(
  ctx: HandlerContext,
  file: string,
  proof: { id: string; personId: string; customerId: string },
): Promise<void> {
  const placed = await placeFile(
    ctx,
    file,
    sql`use = 'private' AND customer_id = ${proof.customerId} AND person_id = ${proof.personId}`,
    { ...PROOF_CARD, id: proof.id },
  );
  if (!placed) {
    throw new ValidationError("That photo isn't here any more. Add it again.", {
      field: "photoId",
      rule: "file_not_found",
    });
  }
  ctx.write(...placed.statements);
}

/** Puts a photo staff just added about `personId` on a warning, in the warning's batch. */
export async function attachWarningPhoto(
  ctx: HandlerContext,
  file: string,
  warning: { id: string; personId: string },
): Promise<void> {
  const placed = await placeFile(
    ctx,
    file,
    sql`use = 'private' AND user_id = ${ctx.user.id} AND person_id = ${warning.personId}`,
    { ...WARNING_PHOTO, id: warning.id },
  );
  if (!placed) {
    throw new ValidationError("That photo isn't here any more. Add it again.", {
      field: "photoId",
      rule: "file_not_found",
    });
  }
  ctx.write(...placed.statements);
}

/** The photo of what happened, for each warning that has one, by warning. */
export async function warningPhotos(
  db: Kysely<CoreDatabase>,
  warningIds: readonly string[],
): Promise<Map<string, string>> {
  const rows = await db
    .selectFrom("core_member_file")
    .select(["id", "record_id"])
    .where("object_type", "=", WARNING_PHOTO.object)
    .where("record_id", "in", jsonList(warningIds))
    .execute();
  return new Map(rows.map((row) => [String(row.record_id), row.id]));
}

/** The picture of its card, for each proof that has one, by proof. */
export async function proofCards(
  db: Kysely<CoreDatabase>,
  proofIds: readonly string[],
): Promise<Map<string, string>> {
  const rows = await db
    .selectFrom("core_member_file")
    .select(["id", "record_id"])
    .where("object_type", "=", PROOF_CARD.object)
    .where("record_id", "in", jsonList(proofIds))
    .execute();
  return new Map(rows.map((row) => [String(row.record_id), row.id]));
}

/** Deletes the pictures of these People's cards that nobody has to look at any more. */
export function dropProofCards(ctx: HandlerContext, personIds: readonly string[]): void {
  ctx.write(
    sql`DELETE FROM core_member_file f WHERE f.object_type = ${PROOF_CARD.object}
      AND f.person_id IN ${jsonList(personIds)} AND NOT EXISTS (
        SELECT 1 FROM core_person_proof p WHERE p.id = f.record_id AND p.state = 'waiting')`.compile(
      ctx.db,
    ),
  );
}

// --- Deleting ------------------------------------------------------------------------------------
//
// Every delete of a row queues both its stored sizes (migration 2300, by trigger), drained after
// the commit and by the 10-minute cron.

/** Deletes the members' files on one record, with the write that removes it. */
export function deleteMemberFilesOf(ctx: HandlerContext, object: ObjectDefinition, id: string) {
  if (!object.fields.some((f) => f.options?.members)) return;
  ctx.write(
    ctx.db
      .deleteFrom("core_member_file")
      .where("object_type", "=", object.name)
      .where("record_id", "=", id),
  );
}

/** The statements an erase adds: the People's own files, and their name off what they asked down. */
export function eraseMemberFiles(ctx: HandlerContext, personIds: readonly string[]): void {
  const people = jsonList(personIds);
  ctx.write(
    // A doctor's letter staff decided by is kept as long as the decision (health/people.ts).
    sql`DELETE FROM core_member_file WHERE person_id IN ${people}
      AND object_type IS DISTINCT FROM ${HEALTH_LETTER}`.compile(ctx.db),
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
  // Staff decide by a letter, so once sent it is not taken back.
  if (row.object_type === HEALTH_LETTER) return false;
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
