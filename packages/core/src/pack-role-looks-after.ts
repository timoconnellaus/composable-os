// A pack role limited to the People its holder looks after (ADR 0889): a role may declare, by
// object, the relation to the Person its records are about (`looksAfter: { "programs.session":
// "person" }`). Its holder looks after a Person when a live record of one of the role's pack's
// objects that declares a `team` names the account in one of its staff fields (ADR 0831: a
// client's assignment naming their coach). While a call carries the limit (the account holds the
// role, or a tool run it started, nested runs included), a record of such an object is reached
// only when it is about one of those People. The limit is held before the operation runs:
//   - record.list: a predicate in the list's own query (`looksAfterWhere`), a subquery over the
//     team's records with the account as one bound value, however many People it looks after;
//   - record.get, record.update, record.delete: the stored record is checked, else it is not
//     found; an update that points the record at another Person must point it at one they look
//     after (a delete is to the Trash, and still passes the gate: a coach's un-ticked set);
//   - record.create: the new record's Person must be one they look after, else not found;
//   - a tool runs (its own calls are held in turn), and so do the account's own core operations
//     (`screens.mine`, `ack.*`) and the staff reads of published versions (`content.staffGet`,
//     `content.staffList`, `content.search`, ADR 0701) of an object the limit does not name;
//   - every other operation is refused, whatever it names, so one that
//     names records under another key (an activity's links, a task's refs, a batch) cannot pass.
// Nobody else is limited, and nothing is cached: ending the record ends the reach on the next call.
import type { CoreDatabase } from "@composable-os/db";
import { type Kysely, type RawBuilder, type SqlBool, sql } from "kysely";
import { ForbiddenError, NotFoundError } from "./errors.ts";
import { getObject } from "./fields/index.ts";
import {
  PACK_ROLE_CHATS,
  PACK_ROLE_CORE_READS,
  PACK_ROLE_FACES,
  PACK_ROLE_OWN,
  PACK_ROLE_PEOPLE,
  PACK_ROLE_PRIVATE_FILES,
  PACK_ROLE_STAFF_READS,
  PACK_ROLE_TEXTS,
  PACK_ROLE_TODAY,
  PACK_ROLE_TOOL_READS,
  PACK_ROLE_UPLOADS,
} from "./pack-roles.ts";
import { staffPrincipal } from "./principals.ts";
import { visibleSource } from "./visibility/index.ts";
import { columnOf, type LooksAfterTeam, looksAfterPeople } from "./visibility/looks-after.ts";

export { type LooksAfterTeam, looksAfterPeople } from "./visibility/looks-after.ts";

/** The record operations the limit understands: a list, a get, an update, a delete, a create and many. */
const CHECKED: ReadonlySet<string> = new Set([
  "record.list",
  "record.get",
  "record.update",
  "record.delete",
  "record.create",
  // Many at once (assigning a program makes its sessions, ADR 1001): each as record.create.
  "record.createMany",
]);

/**
 * Operations that read or write no record of anyone's: the account's own (pack-roles.ts). And
 * the account's own Today (ADR 0874), which holds the limit itself: an item its role allows that
 * reads an object the limit is about is not shown, and a row links only an object the role reads.
 */
const LIMIT_PASSES: ReadonlySet<string> = new Set([
  ...PACK_ROLE_CORE_READS,
  ...PACK_ROLE_TOOL_READS,
  ...PACK_ROLE_OWN,
  ...PACK_ROLE_TODAY,
  // Anyone's basics (stage 79): `person.basics` holds the limit itself, showing notes only for
  // the People the holder looks after; neither reads a limited object's records.
  ...PACK_ROLE_PEOPLE,
  // Their texts (stage 98): `text.thread` holds the limit itself, as `person.basics` does.
  ...PACK_ROLE_TEXTS,
  // The faces on its lists of the day (stage 173): `mayOpen` holds whose.
  PACK_ROLE_FACES,
  ...PACK_ROLE_CHATS,
  // A waiting upload of the account's own (ADR 0834): it names no record, and never a note.
  ...PACK_ROLE_UPLOADS,
]);

/** Record operations by id the limit passes on an object it is not about (ADR 1001). */
const BY_ID: ReadonlySet<string> = new Set([
  "record.publish",
  "record.restoreVersion",
  "record.versions",
  "record.version",
]);

/** What a pack role declares: the teams of its pack, and the objects it reaches through them. */
export interface LooksAfter {
  readonly teams: readonly LooksAfterTeam[];
  /** By object: its relation (one record) to the Person. */
  readonly reach: Readonly<Record<string, string>>;
}

/** The limit one call carries: the account whose People, and the role's declaration. */
export interface LooksAfterLimit extends LooksAfter {
  readonly userId: string;
}

/**
 * The predicate a list of `objectName` holds under the limit, over its source aliased `alias`, or
 * undefined when the object is not limited (or there is no limit).
 */
export function looksAfterWhere(
  limit: LooksAfterLimit | null | undefined,
  objectName: string,
  alias: string,
): RawBuilder<SqlBool> | undefined {
  if (!limit || !Object.hasOwn(limit.reach, objectName)) return undefined;
  const relation = columnOf(objectName, limit.reach[objectName] as string);
  const people = looksAfterPeople(limit);
  if (!relation || !people) return sql<SqlBool>`1 = 0`;
  return sql<SqlBool>`${sql.ref(`${alias}.${relation}`)} IN (${people})`;
}

/** Whether `personId` is one of the People the account looks after. */
export async function looksAfterPerson(
  db: Kysely<CoreDatabase>,
  limit: LooksAfterLimit,
  personId: unknown,
): Promise<boolean> {
  const people = looksAfterPeople(limit);
  if (!people || typeof personId !== "string" || !personId) return false;
  const { rows } = await sql<{ found: number }>`
    SELECT 1 AS found WHERE ${personId} IN (${people})
  `.execute(db);
  return rows.length > 0;
}

/** Whether a member's file is a profile picture. */
async function isProfilePicture(db: Kysely<CoreDatabase>, id: unknown): Promise<boolean> {
  if (typeof id !== "string") return false;
  const row = await db
    .selectFrom("core_member_file")
    .select("id")
    .where("id", "=", id)
    .where("use", "=", "profile")
    .executeTakeFirst();
  return row !== undefined;
}

/** Whose each private file on a record is; null for any other file, or none. */
async function privateFileOwners(
  db: Kysely<CoreDatabase>,
  ids: readonly string[],
): Promise<(string | null)[]> {
  const rows = await db
    .selectFrom("core_member_file")
    .select(["id", "person_id"])
    .where("id", "in", [...ids])
    .where("use", "=", "private")
    .where("attached_at", "is not", null)
    .execute();
  return ids.map((id) => rows.find((row) => row.id === id)?.person_id ?? null);
}

/** Whether the stored record `id` of the limited object is about one of the account's People. */
async function reachable(
  db: Kysely<CoreDatabase>,
  limit: LooksAfterLimit,
  objectName: string,
  id: string,
): Promise<boolean> {
  const object = getObject(objectName);
  const where = looksAfterWhere(limit, objectName, "r");
  if (!object || !where) return false;
  // Through the seam as the account itself: a private record of one of their People is there
  // (ADR 2030), anyone else's is not. This only says what the role reaches: the operation's own
  // read then judges its caller, so an assistant working for the account still finds none.
  const account = { id: limit.userId, role: "viewer" } as const;
  const holder = { principal: staffPrincipal(account, { actor: "human" }) };
  const { rows } = await sql<{ found: number }>`
    SELECT 1 AS found FROM ${visibleSource(holder, object, "r")} WHERE r.id = ${id} AND ${where}
  `.execute(db);
  return rows.length > 0;
}

/**
 * Holds `limit` on one call, before it runs (a list's limit is its query's, `looksAfterWhere`):
 * throws not found for a record about someone else, and forbidden for any other operation naming
 * a limited object.
 */
export async function holdRoleLooksAfter(
  db: Kysely<CoreDatabase>,
  limit: LooksAfterLimit | null | undefined,
  operation: string,
  input: unknown,
): Promise<void> {
  if (!limit) return;
  // A published version every staff account reads (ADR 0701): of an object whose records the
  // limit is about, refused (fail closed); of any other, it reads no one's record.
  if (PACK_ROLE_STAFF_READS.includes(operation)) {
    const object = (input as { object?: unknown } | null)?.object;
    if (typeof object === "string" && !Object.hasOwn(limit.reach, object)) return;
    throw new ForbiddenError(
      `${operation} is not open to this role: it reaches the records of the people its holder looks after only`,
      { rule: "role_looks_after", operation },
    );
  }
  // A Person's own record, for a tool its holder runs (assigning a program names it by the
  // client's name, ADR 1001): only one it looks after. The role itself never reaches person.get.
  if (operation === "person.get") {
    const id = (input as { id?: unknown } | null)?.id;
    if (await looksAfterPerson(db, limit, id)) return;
    throw new NotFoundError("person", String(id ?? ""));
  }
  // A private file (ADR 2320): sent for, or already belonging to, a Person it looks after. Nothing
  // shared, no profile picture and no file waiting for its record.
  if (PACK_ROLE_PRIVATE_FILES.includes(operation)) {
    const asked = (input ?? {}) as { use?: unknown; person?: unknown; id?: unknown; ids?: unknown };
    // A profile picture is sent by the one route too: whose, the operation holds (stage 173).
    if (operation === "photo.serve" && (await isProfilePicture(db, asked.id))) return;
    const ids = [asked.id, ...(Array.isArray(asked.ids) ? asked.ids : [])].filter(
      (id): id is string => typeof id === "string",
    );
    const people =
      asked.use === "private"
        ? [asked.person]
        : ids.length
          ? await privateFileOwners(db, ids)
          : [null];
    for (const person of people) {
      if (!(await looksAfterPerson(db, limit, person))) throw new NotFoundError("photo", "");
    }
    return;
  }
  // A record's versions, publishing and restoring one (a role writing records, ADR 1001) name it
  // by `object` and `id`: on an object the limit is not about, they read or change no one's.
  if (BY_ID.has(operation)) {
    const named = (input as { object?: unknown } | null)?.object;
    if (typeof named === "string" && !Object.hasOwn(limit.reach, named)) return;
    throw new ForbiddenError(
      `${operation} is not open to this role: it reaches the records of the people its holder looks after only`,
      { rule: "role_looks_after", operation },
    );
  }
  // Fail closed: under the limit, only the record operations it checks, a tool (its own calls are
  // held in turn), and the account's own core operations run. Anything else, whatever key its input
  // names a record by (`links`, `refs`, a batch), is refused.
  if (!operation.startsWith("x.") && !LIMIT_PASSES.has(operation)) {
    if (!CHECKED.has(operation)) {
      throw new ForbiddenError(
        `${operation} is not open to this role: it reaches the records of the people its holder looks after only`,
        { rule: "role_looks_after", operation },
      );
    }
  }
  if (!CHECKED.has(operation)) return;
  const record = (input ?? {}) as Record<string, unknown>;
  const object = record.object;
  if (typeof object !== "string" || !Object.hasOwn(limit.reach, object)) return;
  const relation = limit.reach[object] as string;
  const values = (record.values ?? {}) as Record<string, unknown>;
  if (operation === "record.list") return;
  if (
    operation === "record.get" ||
    operation === "record.update" ||
    operation === "record.delete"
  ) {
    const id = String(record.id ?? "");
    if (!(await reachable(db, limit, object, id))) throw new NotFoundError(object, id);
    if (
      operation === "record.update" &&
      Object.hasOwn(values, relation) &&
      !(await looksAfterPerson(db, limit, values[relation]))
    ) {
      throw new NotFoundError("person", String(values[relation] ?? ""));
    }
    return;
  }
  if (operation === "record.createMany") {
    const records = Array.isArray(record.records)
      ? (record.records as Record<string, unknown>[])
      : [];
    for (const one of records) {
      if (!(await looksAfterPerson(db, limit, one?.[relation]))) {
        throw new NotFoundError("person", String(one?.[relation] ?? ""));
      }
    }
    return;
  }
  // record.create
  if (!(await looksAfterPerson(db, limit, values[relation]))) {
    throw new NotFoundError("person", String(values[relation] ?? ""));
  }
}
