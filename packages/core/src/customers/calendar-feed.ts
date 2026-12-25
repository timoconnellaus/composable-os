// A customer's private calendar feed (stage 62 step 1, ADR 0890): their own live bookings, and those
// of the children they are a live guardian of, as a calendar app polls them with no sign-in, at
// `GET /api/v1/me/feed/<token>.ics`. The staff feed's machine (ADR 0628), shared through
// ../feeds/token.ts and the route's apps/app/src/server/http/calendar-feed.ts.
//
// The token is the only secret: made by the customer's own `me.calendarFeed.rotate`, shown once,
// kept only as its SHA-256 in `core_customer_feed` (its own table: a staff token is never looked up
// here, nor this one on the staff route). Revoked by the customer, by staff
// (`customer.revokeCalendarFeed`), and deleted when the account is disabled, deleted or erased.
//
// Checked on every fetch: the account active and linked to its Person. What it shows is read as
// that customer, through the visibility seam (`visibleSource`), so it never holds a field the
// customer could not read, nor anyone else's record:
// - which records: those of every object a shipped, active pack declares a `calendarEntry` on
//   (ADR 0891), whose customer is the account's Person or a live dependant's (the family link,
//   read live: ending the link drops a child's events on the next fetch, ADR 0540), in one of the
//   declared live states, out of the Trash;
// - each record's declared start, end, title and place, read through the seam on every object the
//   path passes, in the window from 14 days back to 120 days ahead, soonest first, at most 500;
// - a dependant's event begins with the child's given name ("Ava: Junior swim"); an event with no
//   title, and every event while the organisation's names setting is off (decision 10's switch,
//   ./settings.ts), is "Booking at <business>".
// Nothing else: no other person, no price, no note, no order.
//
// Cost: one statement per declaring object (the customer's own live rows of it, joined to what the
// paths name, bounded by the window and the cap), and the account, the family and the settings.
import type { CoreDatabase } from "@composable-os/db";
import type { Compilable, Kysely } from "kysely";
import { refreshSchemaRegistry } from "../extensions/schema.ts";
import {
  FEED_MAX_EVENTS,
  feedTokenHash,
  feedWindow,
  lookUpFeedToken,
  newFeedToken,
} from "../feeds/token.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import type { CustomerPrincipal } from "../principals.ts";
import { loadGeneralSettings } from "../settings.ts";
import { dependantFirstNames, type Reader } from "../visibility/index.ts";
import { entryObjects, entryQuery, instant, shown } from "./calendar-entries.ts";
import { loadCustomerCalendarNames } from "./settings.ts";

/** The feed's address, before the token. */
export const CUSTOMER_FEED_PATH_PREFIX = "/api/v1/me/feed/";

/** The feed's address for a token: the path; the screen puts the host's own origin before it. */
export function customerFeedPath(token: string): string {
  return `${CUSTOMER_FEED_PATH_PREFIX}${token}.ics`;
}

export { feedTokenHash as customerFeedTokenHash, newFeedToken as newCustomerFeedToken };

/** The statement deleting `customerId`'s feed (its address then answers as a missing path). */
export function revokeCustomerFeed(db: Kysely<CoreDatabase>, customerId: string): Compilable {
  return db.deleteFrom("core_customer_feed").where("customer_id", "=", customerId);
}

/** One event as the feed shows it. */
export interface CustomerFeedEvent {
  /** The record's object and id: its event's UID (`<object>.<id>@<hostname>`), stable. */
  object: string;
  id: string;
  title: string;
  place: string | null;
  startsAt: string;
  endsAt: string;
}

/**
 * The events the feed of `token` shows at `now`, or null when the token opens nothing (unknown,
 * rotated, revoked, malformed) or its account may no longer have one (disabled, deleted, not
 * linked to a Person). Every null is the same answer to the caller.
 */
export async function readCustomerFeed(
  db: Kysely<CoreDatabase>,
  token: string,
  now: Date,
): Promise<{ customerId: string; events: CustomerFeedEvent[] } | null> {
  // Only this feed's own table: a staff token opens nothing here.
  const row = await lookUpFeedToken(token, (hash) =>
    db
      .selectFrom("core_customer_feed")
      .select(["customer_id", "token_hash"])
      .where("token_hash", "=", hash)
      .executeTakeFirst(),
  );
  if (!row) return null;
  const account = await db
    .selectFrom("core_customer")
    .select(["id", "person_id"])
    .where("id", "=", row.customer_id)
    .where("status", "=", "active")
    .where("link_state", "=", "linked")
    .executeTakeFirst();
  if (!account?.person_id) return null;
  await refreshSchemaRegistry(db);
  const principal: CustomerPrincipal = Object.freeze({
    kind: "customer",
    customerId: account.id,
    personId: account.person_id,
  });
  return { customerId: account.id, events: await customerFeedEvents({ db, principal }, now) };
}

/** The feed's own records of one object: those in its declared live states, and no others. */
function liveQuery(reader: Reader, object: ObjectDefinition, window: { from: number; to: number }) {
  return entryQuery(reader, object, {
    ...window,
    states: object.calendarEntry?.live ?? [],
    limit: FEED_MAX_EVENTS,
  });
}

/** The customer's feed events at `now`, soonest first: a bounded read through the seam. */
export async function customerFeedEvents(reader: Reader, now: Date): Promise<CustomerFeedEvent[]> {
  const principal = reader.principal;
  if (principal.kind !== "customer") return [];
  const objects = await entryObjects(reader.db);
  if (!objects.length) return [];
  const window = feedWindow(now);
  const queries = objects
    .map((object) => ({ object, compiled: liveQuery(reader, object, window) }))
    .filter((q) => q.compiled !== null);
  const [firstNames, names, ...results] = await Promise.all([
    dependantFirstNames(reader),
    loadCustomerCalendarNames(reader.db),
    ...queries.map((q) => q.compiled?.query.execute(reader.db)),
  ]);
  // A child's first name (never blank), so a parent tells two children's events apart.
  let business: string | null | undefined;
  const fallback = async () => {
    if (business === undefined) business = (await loadGeneralSettings(reader.db)).orgName;
    return business ? `Booking at ${business}` : "Booking";
  };
  const out: CustomerFeedEvent[] = [];
  for (const [i, q] of queries.entries()) {
    const compiled = q.compiled as NonNullable<typeof q.compiled>;
    for (const row of results[i]?.rows ?? []) {
      const startsAt = instant(row.starts);
      const endsAt = instant(row.ends);
      if (!startsAt || !endsAt || endsAt < startsAt) continue;
      const own = row.owner === principal.personId;
      // A record whose owner is neither the customer nor a live dependant cannot be in the seam's
      // own rows; skip it rather than show it under no name.
      const child = own ? null : firstNames.get(row.owner);
      if (!own && child === undefined) continue;
      // Names off: what was booked is never in the link, only that something was.
      const name = (names ? shown(compiled.title.field, row.title) : null) ?? (await fallback());
      out.push({
        object: q.object.name,
        id: row.id,
        title: child ? `${child}: ${name}` : name,
        place: compiled.place ? shown(compiled.place.field, row.place) : null,
        startsAt,
        endsAt,
      });
    }
  }
  return out
    .sort(
      (a, b) =>
        a.startsAt.localeCompare(b.startsAt) ||
        a.object.localeCompare(b.object) ||
        a.id.localeCompare(b.id),
    )
    .slice(0, FEED_MAX_EVENTS);
}
