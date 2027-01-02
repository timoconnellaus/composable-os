// A new price somebody was told of, and the day they can leave by with no fee (stage 188, ADR 2481).
// Their message said it, so it holds whatever they agreed to at joining: no notice, no leaving fee,
// and nobody to ask. Not once the price is called off, for them or for everyone.
import { type CoreDatabase, jsonColumn } from "@composable-os/db";
import type { Kysely } from "kysely";
import type { RiseFacts } from "../notices/rise.ts";
import { localParts } from "../time/local.ts";

/** Whether a message about a new price is on its way: it names the day of a payment to come. */
export async function beingTold(db: Kysely<CoreDatabase>, subscriptionId: string) {
  const row = await db
    .selectFrom("core_notice_person")
    .select("id")
    .where("subscription_id", "=", subscriptionId)
    .where("state", "=", "queued")
    .where("facts", "is not", null)
    .limit(1)
    .executeTakeFirst();
  return row !== undefined;
}

/** The day (YYYY-MM-DD) before which this subscription ends free for a new price, or null. */
export async function freeUntil(
  db: Kysely<CoreDatabase>,
  subscriptionId: string,
  /** When they say they are leaving. */
  given: string,
  zone: string,
): Promise<string | null> {
  const rows = await db
    .selectFrom("core_notice_person as p")
    .innerJoin("core_notice as n", "n.id", "p.notice_id")
    .select("p.facts")
    .where("p.subscription_id", "=", subscriptionId)
    .where("p.facts", "is not", null)
    .where("p.state", "in", ["queued", "told", "not_told"])
    .where("n.stopped_at", "is", null)
    // It reached them in writing, whatever became of the price since.
    .where((eb) =>
      eb.or([
        eb("p.state", "=", "told"),
        eb("p.opened_at", "is not", null),
        eb("p.text_state", "=", "sent"),
        eb.exists(
          eb
            .selectFrom("core_notice_mail as m")
            .select("m.id")
            .whereRef("m.recipient_id", "=", "p.id")
            .where("m.state", "=", "sent"),
        ),
      ]),
    )
    .execute();
  const today = localParts(given, zone).date;
  const days = rows.map((r) => (jsonColumn(r.facts) as RiseFacts).leaveBefore);
  return (
    days
      .filter((day) => today < day)
      .sort()
      .at(-1) ?? null
  );
}
