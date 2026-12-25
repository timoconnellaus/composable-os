// Money owed as a reason (stage 146, ADR 2060; stage 160, ADR 2202): worked out whenever the
// question is asked, from what is owed now (owing/owed.ts), so it is gone the moment it is paid.
// Off until the business sets how many days ("Money owed for more than 7 days stops bookings").
//
// It stops the Person who owes, and whoever the plan that was not paid for is for. Their children
// are stopped only when the business says so, also from a plan of the child's own.
import type { CoreDatabase } from "@composable-os/db";
import { formatMinor } from "@composable-os/sdk/display";
import type { Kysely } from "kysely";
import { loadOwingHold } from "../owing/hold-settings.ts";
import { debts, totals } from "../owing/owed.ts";
import { jsonList } from "../records/common.ts";
import { GUARDIAN_LINK } from "../visibility/guardians.ts";
import { addComputedReason, type StopReason } from "./may.ts";

async function owing(
  db: Kysely<CoreDatabase>,
  personIds: readonly string[],
  now: string,
): Promise<Map<string, StopReason[]>> {
  const out = new Map<string, StopReason[]>();
  const { owingDays: days, owingChildren, owingEntry } = await loadOwingHold(db);
  if (days === null) return out;
  const asked = jsonList(personIds);
  // Whose debts can stop them: their own, their parents', and whoever pays for their plan.
  const [parents, paidFor] = await Promise.all([
    db
      .selectFrom("core_person_link")
      .select(["guardian_id", "dependant_id"])
      .where("dependant_id", "in", asked)
      .where("kind", "=", GUARDIAN_LINK)
      .where("ended_at", "is", null)
      .execute(),
    db
      .selectFrom("core_subscription")
      .select("payer_person_id")
      .where("holder_person_id", "in", asked)
      .where("state", "in", ["past_due", "unpaid"])
      .execute(),
  ]);
  const payers = new Set([
    ...personIds,
    ...parents.map((p) => p.guardian_id),
    ...paidFor.flatMap((s) => (s.payer_person_id ? [s.payer_person_id] : [])),
  ]);
  const owed = await debts(db, now, [...payers]);
  if (!owed.length) return out;
  const before = new Date(Date.parse(now) - days * 86_400_000).toISOString();
  const late = owed.filter((debt) => (days === 0 ? debt.since <= now : debt.since < before));
  const covers = owingEntry ? ("both" as const) : ("bookings" as const);
  // Someone else pays: there is nothing in their own account to pay, and how much is not theirs.
  const theirs: StopReason = {
    id: null,
    kind: "owing",
    covers,
    words: "A payment is overdue.",
    until: null,
    step: "message",
  };
  for (const id of new Set(personIds)) {
    if (late.some((debt) => debt.personId === id)) {
      const amounts = totals(owed.filter((debt) => debt.personId === id));
      const words = amounts.map((t) => formatMinor(t.amount, t.currency)).join(" and ");
      const verb = amounts.length > 1 ? "are" : "is";
      out.set(id, [{ ...theirs, words: `${words} ${verb} owed.`, step: "pay" }]);
      continue;
    }
    const guardians = parents.filter((p) => p.dependant_id === id).map((p) => p.guardian_id);
    const stopped = late.some((debt) =>
      guardians.includes(debt.personId) ? owingChildren : debt.holderId === id,
    );
    if (stopped) out.set(id, [theirs]);
  }
  return out;
}

addComputedReason(owing);
