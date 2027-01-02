// Perks (stage 189, ADR 2493): what other businesses give this one's customers. Who sees one is the
// host's to say, and its code only when it is asked for.
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import { homeOf } from "../locations/home.ts";
import { monthsBefore } from "../who-can/facts.ts";
import { holdingsOf } from "./joined.ts";
import { loadRewards, type Perk, type RewardSettings } from "./settings.ts";

/** The perks somebody may see now. Nobody without a plan has any. */
export async function perksFor(
  db: Kysely<CoreDatabase>,
  personId: string,
  now: string,
  set?: RewardSettings,
): Promise<Perk[]> {
  const { perks } = set ?? (await loadRewards(db));
  if (!perks.length) return [];
  const holdings = await holdingsOf(db, [personId], now);
  const live = holdings.filter((h) => h.live);
  if (!live.length) return [];
  const plans = new Set(live.map((h) => h.plan));
  const member = live.some((h) => h.recurring);
  const first = holdings.find((h) => h.recurring)?.from ?? live[0]?.from ?? now;
  const home = perks.some((perk) => perk.locations.length) ? await homeOf(db, personId) : null;
  return perks.filter(
    (perk) =>
      (perk.plans.length ? perk.plans.some((plan) => plans.has(plan)) : member) &&
      (!perk.locations.length || (home !== null && perk.locations.includes(home))) &&
      (perk.months === 0 || first <= monthsBefore(now, perk.months)),
  );
}

/** Whether a picture is on a perk they may see: `media.serve` asks. */
export async function onAPerk(
  db: Kysely<CoreDatabase>,
  personId: string,
  mediaId: string,
  now: string,
): Promise<boolean> {
  return (await perksFor(db, personId, now)).some((perk) => perk.picture === mediaId);
}
