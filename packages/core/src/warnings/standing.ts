// Which suspensions stop somebody's payments now (stage 180, ADR 2400). Kept apart from what asks the
// provider (payments.ts), so that leaving a plan and a first payment that waits can read it too.
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";

type Db = Kysely<CoreDatabase>;

const at = (iso: string | null) => (iso === null ? Number.POSITIVE_INFINITY : Date.parse(iso));

/** The warnings whose suspension stops payments at `now`. */
const stopping = (db: Db, now: string) =>
  db
    .selectFrom("core_warning")
    .where("stops_payments", "=", true)
    .where("ended_at", "is", null)
    .where("taken_back_at", "is", null)
    .where((eb) => eb.or([eb("ends_at", "is", null), eb("ends_at", ">", now)]));

/** Those of `personIds` whose payments a suspension keeps stopped now. */
export async function paymentsStopped(
  db: Db,
  personIds: readonly string[],
  now: string,
): Promise<Set<string>> {
  if (!personIds.length) return new Set();
  const rows = await stopping(db, now)
    .select("person_id")
    .where("person_id", "in", [...new Set(personIds)])
    .execute();
  return new Set(rows.map((r) => r.person_id));
}

/** Until when payments are to stay stopped (null: until staff say), and since when. */
export interface Stopped {
  until: string | null;
  since: string;
}

/** The suspensions of theirs that stop payments now, as one; null when there is none. */
export async function standing(
  db: Db,
  personId: string,
  now: string,
  options: { without?: string; adding?: { until: string | null } } = {},
): Promise<Stopped | null> {
  const rows = await stopping(db, now)
    .select(["id", "ends_at", "given_at"])
    .where("person_id", "=", personId)
    .execute();
  const all = rows
    .filter((r) => r.id !== options.without)
    .map((r) => ({ until: r.ends_at, since: r.given_at }));
  if (options.adding) all.push({ until: options.adding.until, since: now });
  const [first] = all;
  if (!first) return null;
  return all.reduce(
    (a, b) => ({
      until: at(b.until) > at(a.until) ? b.until : a.until,
      since: at(b.since) < at(a.since) ? b.since : a.since,
    }),
    first,
  );
}
