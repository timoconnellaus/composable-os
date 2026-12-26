// The cron's hourly step (stage 180, ADRs 2400 and 2402): memberships the business ends, once their
// day has come, and the payments a suspension keeps stopped. A read says who has anything to do; the
// operation runs, and is written to the audit log, for each of them by itself, so one that can't be
// saved holds nobody else up. Owners are told of it.
import type { CoreDatabase, CrmDb } from "@composable-os/db";
import type { Kysely } from "kysely";
import { adminNotice } from "../agreements/copy.ts";
import { invokeByName } from "../invoke.ts";
import { endingsDue } from "../operations/warning-back.ts";
import type { PlanPriceSweepOptions } from "../subscriptions/moves.ts";
import { SYSTEM_USER } from "../users.ts";
import { paymentsDue } from "./payments.ts";

export async function runWarningSweep(
  crm: CrmDb,
  { integrations, floor, events, clock }: PlanPriceSweepOptions = {},
): Promise<{ ended: number; waiting: number; payments: number }> {
  const db = crm.query as Kysely<CoreDatabase>;
  const now = (clock?.() ?? new Date()).toISOString();
  const run = async (input: { id: string } | { personId: string }, person: string) => {
    try {
      const { done } = (await invokeByName("warning.sweep", input, {
        actor: "automation",
        user: SYSTEM_USER,
        origin: { surface: "system", automationId: "system.warnings" },
        db: crm,
        ...(integrations ? { integrations } : {}),
        ...(floor ? { floor } : {}),
        ...(events ? { events } : {}),
        ...(clock ? { clock } : {}),
      })) as { done: boolean };
      return done;
    } catch (error) {
      console.error("warnings: one person's hourly step failed", error);
      const name = await db
        .selectFrom("core_person")
        .select("display_name")
        .where("id", "=", person)
        .executeTakeFirst();
      const ending = "id" in input;
      await adminNotice(db, now, {
        title: ending ? "A membership has not ended yet" : "Payments could not be checked",
        body:
          `${name?.display_name ?? "Somebody"}: ` +
          (ending
            ? "ending their membership was not finished. It is tried again every hour. Look at " +
              "what they hold and what they have booked on their page."
            : "the payments of someone suspended could not be checked. It is tried again every " +
              "hour. Look at it under Payments, Subscriptions."),
        dedupeKey: `warning.failed:${ending ? input.id : person}`,
      }).catch((failed) => console.error("warnings: could not tell owners", failed));
      return false;
    }
  };
  let ended = 0;
  let waiting = 0;
  const endings = await endingsDue(db, now).select(["id", "person_id"]).orderBy("id").execute();
  for (const { id, person_id } of endings) {
    if (await run({ id }, person_id)) ended += 1;
    else waiting += 1;
  }
  const people = await paymentsDue(db, now);
  for (const personId of people) await run({ personId }, personId);
  return { ended, waiting, payments: people.length };
}
