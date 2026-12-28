// What members pay (stage 183, ADR 2430): the price on the record for people on a plan, and who gets
// it. The host asks wherever a thing is priced (orders.ts, moves.ts), about the person who will hold
// it, at that moment. Being on a plan is what `whoCan` says it is (who-can/facts.ts): paused and
// behind on a payment still count. A visitor who typed an address proved nothing, so they pay what
// everybody pays.
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import { listIn } from "../who-can/enforce.ts";
import { PersonFacts } from "../who-can/facts.ts";
import { toMinorUnits } from "./settings.ts";

export interface MemberPrice {
  /** In the currency's minor unit. */
  amount: number;
  /** The plans it is for. Empty: any plan. */
  plans: string[];
}

/** The record's member price, from its two stored values; null when it has none. */
export function memberPriceIn(price: unknown, plans: unknown, currency: string) {
  if (price === null || price === undefined || price === "") return null;
  const amount = toMinorUnits(typeof price === "string" ? Number(price) : price, currency);
  return amount === null ? null : ({ amount, plans: listIn(plans) } satisfies MemberPrice);
}

/** Who is on a plan now, each person read once however many lines ask. */
export class MembersNow {
  private readonly on = new Map<string, Promise<ReadonlySet<string>>>();
  private readonly db: Kysely<CoreDatabase>;
  private readonly now: string;

  constructor(db: Kysely<CoreDatabase>, now: string) {
    this.db = db;
    this.now = now;
  }

  /** Whether `personId` is on one of `plans` now (any plan, when it names none). */
  async has(personId: string | null | undefined, plans: readonly string[]): Promise<boolean> {
    if (!personId) return false;
    let held = this.on.get(personId);
    if (!held) {
      held = new PersonFacts(this.db, personId, this.now).plans();
      this.on.set(personId, held);
    }
    const mine = await held;
    return plans.length ? plans.some((plan) => mine.has(plan)) : mine.size > 0;
  }
}
