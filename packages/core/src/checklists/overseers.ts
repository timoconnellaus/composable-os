// Who oversees a record's checklist runs (ADR 0861, amending ADR 0650).
//
// A `checklists` declaration may name `oversees`: a restricted, grantable permission of the
// declaring pack (Equipment's `equipment:manage`). Its overseers are the active people who are
// admins, or whom a human admin granted that permission while the pack still declares it
// grantable. They read every run of the object, tick for its person with why, add corrections,
// change which checklist a record carries, end a record whose run has opened, and are told of a
// missed run. A declaration without `oversees` keeps ADR 0650's rule: those who roster
// (`isRosterer`: admins, and Rostering's `rostering:manage` holders), so Rostering and Jobs behave
// as before. Every rule that asks "may this person oversee this record's checklist?" reads here.
import type { CoreDatabase } from "@composable-os/db";
import { type Kysely, sql } from "kysely";
import { ForbiddenError } from "../errors.ts";
import { getObject, listObjects } from "../fields/index.ts";
import type { HandlerContext } from "../operation.ts";
import { parseGrants } from "../pack-roles.ts";
import { jsonList } from "../records/common.ts";
import { actingAccount, assertMayRoster, isRosterer, rosterers } from "../staffing/rosterers.ts";

/** The permission whose holders oversee `object`'s runs, or null: whoever rosters does. */
export function overseesOf(object: string): string | null {
  return getObject(object)?.checklists?.oversees ?? null;
}

/** The overseeing permissions the declaring packs still declare grantable (one read). */
async function stillGrantable(
  db: Kysely<CoreDatabase>,
  objects: readonly string[],
): Promise<Set<string>> {
  const byExtension = new Map<string, string[]>();
  for (const name of objects) {
    const object = getObject(name);
    const p = object?.checklists?.oversees;
    if (!object || !p) continue;
    byExtension.set(object.extension ?? "", [
      ...(byExtension.get(object.extension ?? "") ?? []),
      p,
    ]);
  }
  const out = new Set<string>();
  if (!byExtension.size) return out;
  // `->`: the list as JSON (SQLite's text, Postgres's `jsonb`), which parseGrants reads either way.
  const rows = await sql<{ id: string; grantable: unknown }>`
    SELECT id, (manifest -> 'grantable') AS grantable FROM core_extensions
    WHERE status = 'active' AND id IN ${jsonList([...byExtension.keys()])}
  `.execute(db);
  for (const row of rows.rows) {
    const grantable = parseGrants(row.grantable);
    for (const p of byExtension.get(row.id) ?? []) if (grantable.includes(p)) out.add(p);
  }
  return out;
}

/**
 * Of `objects` (each declaring `checklists`), those whose runs `account` oversees: an active
 * person who is an admin oversees them all; anyone else, those whose `oversees` an admin granted
 * them (still grantable), and those without `oversees` when they roster.
 */
export async function overseenBy(
  db: Kysely<CoreDatabase>,
  account: string,
  objects: readonly string[],
): Promise<Set<string>> {
  const out = new Set<string>();
  const unique = [...new Set(objects)];
  if (!unique.length) return out;
  const row = await db
    .selectFrom("core_user")
    .select(["role", "kind", "deactivated_at", "granted_permissions"])
    .where("id", "=", account)
    .executeTakeFirst();
  if (!row || row.kind !== "human" || row.deactivated_at) return out;
  if (row.role === "admin") return new Set(unique);
  const plain = unique.filter((o) => overseesOf(o) === null);
  if (plain.length && (await isRosterer(db, account))) for (const o of plain) out.add(o);
  const grants = parseGrants(row.granted_permissions);
  const named = unique.filter((o) => {
    const p = overseesOf(o);
    return p !== null && grants.includes(p);
  });
  if (named.length) {
    const grantable = await stillGrantable(db, named);
    for (const o of named) if (grantable.has(overseesOf(o) as string)) out.add(o);
  }
  return out;
}

/** Whether `account` oversees the runs of `object` (ADR 0861). */
export async function isOverseer(
  db: Kysely<CoreDatabase>,
  account: string,
  object: string,
): Promise<boolean> {
  return (await overseenBy(db, account, [object])).has(object);
}

/** Every active overseer of `object`'s runs: the admins and its permission's holders, or the rosterers. */
export async function overseers(db: Kysely<CoreDatabase>, object: string): Promise<string[]> {
  const p = overseesOf(object);
  if (p === null) return rosterers(db);
  const grantable = (await stillGrantable(db, [object])).has(p);
  const rows = await db
    .selectFrom("core_user")
    .select(["id", "role", "granted_permissions"])
    .where("kind", "=", "human")
    .where("deactivated_at", "is", null)
    .where((eb) =>
      grantable
        ? eb.or([eb("role", "=", "admin"), eb("granted_permissions", "is not", null)])
        : eb("role", "=", "admin"),
    )
    .orderBy("id")
    .execute();
  return rows
    .filter(
      (r) => r.role === "admin" || (grantable && parseGrants(r.granted_permissions).includes(p)),
    )
    .map((r) => r.id);
}

/** Every object declaring `checklists`, by registry name. */
export function checklistObjects(): string[] {
  return listObjects()
    .filter((o) => o.checklists)
    .map((o) => o.name);
}

/**
 * Refuses the caller's change of what a run of `objects` hangs on (which checklist a record
 * carries, ending a record whose run has opened) unless they oversee each: for a declaration with
 * `oversees`, its holders and the admins, always; for one without, whoever rosters, where a pack
 * declares who rosters (ADR 0650 as before).
 */
export async function assertOversees(
  ctx: HandlerContext,
  objects: readonly string[],
  what: string,
): Promise<void> {
  const named = [...new Set(objects)].filter((o) => overseesOf(o) !== null);
  if (objects.some((o) => overseesOf(o) === null)) await assertMayRoster(ctx, what);
  if (!named.length) return;
  const mine = await overseenBy(ctx.db, actingAccount(ctx), named);
  const missing = named.find((o) => !mine.has(o));
  if (missing === undefined) return;
  throw new ForbiddenError(
    `Only whoever oversees this checklist may ${what} (${overseesOf(missing)}, or an admin).`,
    { rule: "checklist_oversees", permission: overseesOf(missing) },
  );
}

/** Whether the caller oversees every one of `objects` (for marking how a record was ended). */
export async function oversees(ctx: HandlerContext, objects: readonly string[]): Promise<boolean> {
  const unique = [...new Set(objects)];
  const mine = await overseenBy(ctx.db, actingAccount(ctx), unique);
  return unique.every((o) => mine.has(o));
}
