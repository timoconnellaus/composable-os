// Where each member of the staff works, and who is a manager (stage 186, ADR 2461). An account with
// no location works everywhere. Where one works limits what it changes, never what it sees: the
// limit is held in the pipeline (`assertWorksThere`), whatever screen, tool or assistant writes.
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import { ForbiddenError } from "./errors.ts";
import { getObject } from "./fields/index.ts";
import { loadLocation, locationOfRecord } from "./locations/index.ts";
import type { HandlerContext, RecordChange } from "./operation.ts";
import { jsonList } from "./records/common.ts";
import { toolCaller } from "./staffing/rosterers.ts";

/** The locations each of `accounts` works at; an account that works everywhere is left out. */
export async function locationsOf(
  db: Kysely<CoreDatabase>,
  accounts: readonly string[],
): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  if (!accounts.length) return out;
  const rows = await db
    .selectFrom("core_user_location")
    .select(["account_id", "location_id"])
    .where("account_id", "in", jsonList([...new Set(accounts)]))
    .orderBy("account_id")
    .orderBy("location_id")
    .execute();
  for (const r of rows) {
    const list = out.get(r.account_id) ?? [];
    list.push(r.location_id);
    out.set(r.account_id, list);
  }
  return out;
}

/** Whether two accounts share a location: either working everywhere shares every one. */
export function sharePlace(places: Map<string, string[]>, a: string, b: string): boolean {
  const mine = places.get(a);
  const theirs = places.get(b);
  return !mine || !theirs || mine.some((l) => theirs.includes(l));
}

/** The staff account a call is made for, or null: an automation's, a customer's, the host's own. */
function callerIn(ctx: HandlerContext): string | null {
  if (ctx.onBehalfOf || ctx.principal.kind !== "staff") return null;
  if (ctx.actor === "extension") return toolCaller(ctx);
  return STAFF_ACTORS.has(ctx.actor) ? ctx.user.id : null;
}

const STAFF_ACTORS: ReadonlySet<string> = new Set(["human", "assistant", "mcp"]);

/**
 * Refuses a call that changes anything at a location its account doesn't work at (ADR 2461): a
 * record made there, changed there, moved there or away, or put in the Trash. Held over what the
 * call changed, whichever operation, tool or screen changed it, so no write goes round it. A
 * located record with no location is refused to an account that works at some: it is everybody's.
 * What isn't at a location is not limited. One read, and only when something located changed.
 */
export async function assertWorksThere(
  ctx: HandlerContext,
  changes: readonly RecordChange[],
): Promise<void> {
  const located = changes.flatMap((change) => {
    const object = getObject(change.object);
    return object?.located ? [{ object, change }] : [];
  });
  if (!located.length) return;
  const account = callerIn(ctx);
  if (!account) return;
  const theirs = (await locationsOf(ctx.db, [account])).get(account);
  if (!theirs) return;
  const seen = new Map<string, string | null>();
  for (const { object, change } of located) {
    for (const values of [change.before, change.after]) {
      if (!values) continue;
      const path = object.located;
      // Many bookings of one class are one read of it.
      const link = path?.via ? `${object.name}\u0000${String(values[path.via] ?? "")}` : null;
      const at =
        link !== null && seen.has(link)
          ? (seen.get(link) ?? null)
          : await locationOfRecord(ctx, object, values);
      if (link !== null) seen.set(link, at);
      if (at !== null && theirs.includes(at)) continue;
      const name = at ? (await loadLocation(ctx, at))?.name : undefined;
      throw new ForbiddenError(
        name
          ? `You don't work at ${name}, so you can't change this ${object.label.toLowerCase()}. An admin sets where you work.`
          : `This ${object.label.toLowerCase()} is at no location, so only someone who works everywhere can change it.`,
        { rule: "works_at", ...(at ? { location: at } : {}) },
      );
    }
  }
}
