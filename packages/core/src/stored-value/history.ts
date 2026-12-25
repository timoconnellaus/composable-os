// What went in and out of someone's credit, in plain words (stage 155). Built from the ledger, one
// line per thing that happened: an order that used two amounts is one line, and money held for an
// order and given back is none (what is held now is said beside the balance).
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import { jsonList } from "../records/common.ts";
import { loadGeneralSettings } from "../settings.ts";
import { lastDayOf } from "./expiry.ts";
import { creditRowsOf } from "./pay.ts";

type Db = Kysely<CoreDatabase>;

/** The most lines one read gives, newest first. */
export const HISTORY_LIMIT = 100;

export interface CreditLine {
  id: string;
  at: string;
  /** Positive when it was put in, negative when it went out, in minor units. */
  amount: number;
  words: string;
  /** The last day an amount put in can be used (YYYY-MM-DD); null when it does not run out. */
  useBy: string | null;
  orderId: string | null;
  /** Staff only: who did it, and why, as they wrote it. */
  byUser: string | null;
  why: string | null;
}

export interface CreditState {
  balance: number;
  /** Kept for an order that is not paid yet. */
  held: number;
  /** The next amount to run out, and when. */
  nextExpiry: { amount: number; useBy: string } | null;
  history: CreditLine[];
}

const wordsOf = (kind: string, rule: string, what: string | null): string => {
  if (kind === "spend") return what ? `Used for ${what}` : "Used";
  if (kind === "expire") return "Ran out";
  if (kind === "void") return "Taken back";
  if (rule === "refund") return what ? `Added: refund for ${what}` : "Added: a refund";
  if (rule === "gift_card") return "Added: gift card";
  if (rule === "reward") return "Added: reward";
  return "Added by the team";
};

/** A Person's credit in `currency`: the balance, what is held, and what went in and out. */
export async function creditState(
  db: Db,
  personId: string,
  currency: string,
  now: string,
): Promise<CreditState> {
  const ids = await creditRowsOf(db, [personId], currency);
  if (!ids.length) return { balance: 0, held: 0, nextExpiry: null, history: [] };
  const { timezone } = await loadGeneralSettings(db);
  const [lots, held, entries] = await Promise.all([
    db
      .selectFrom("core_stored_value_lot")
      .select(["remaining", "expires_at"])
      .where("stored_value_id", "in", jsonList(ids))
      .where("remaining", ">", 0)
      .where((eb) => eb.or([eb("expires_at", "is", null), eb("expires_at", ">", now)]))
      .execute(),
    db
      .selectFrom("core_stored_value_entry")
      .select((eb) => eb.fn.coalesce(eb.fn.sum<number>("amount"), eb.val(0)).as("sum"))
      .where("stored_value_id", "in", jsonList(ids))
      .where("kind", "in", ["hold", "release"])
      .executeTakeFirst(),
    db
      .selectFrom("core_stored_value_entry")
      .selectAll()
      .where("stored_value_id", "in", jsonList(ids))
      .where("kind", "not in", ["hold", "release"])
      .orderBy("created_at", "desc")
      .orderBy("id")
      .limit(HISTORY_LIMIT)
      .execute(),
  ]);
  const orderIds = [...new Set(entries.flatMap((e) => (e.order_id ? [e.order_id] : [])))];
  const titles = new Map<string, string[]>();
  if (orderIds.length) {
    const lines = await db
      .selectFrom("core_order_line")
      .select(["order_id", "title"])
      .where("order_id", "in", jsonList(orderIds))
      .orderBy("position")
      .execute();
    for (const line of lines) {
      titles.set(line.order_id, [...(titles.get(line.order_id) ?? []), line.title]);
    }
  }
  const whatOf = (orderId: string | null): string | null => {
    const all = orderId ? titles.get(orderId) : undefined;
    if (!all?.[0]) return null;
    return all.length > 1 ? `${all[0]} and ${all.length - 1} more` : all[0];
  };
  const history = new Map<string, CreditLine>();
  for (const e of entries) {
    const key = `${e.kind}\u0000${e.rule}\u0000${e.order_id ?? e.from_id ?? ""}\u0000${e.created_at}`;
    const line = history.get(key);
    if (line) {
      line.amount += e.amount;
      continue;
    }
    history.set(key, {
      id: e.id,
      at: e.created_at,
      amount: e.amount,
      words: wordsOf(e.kind, e.rule, whatOf(e.order_id)),
      useBy: e.expires_at ? lastDayOf(e.expires_at, timezone) : null,
      orderId: e.order_id,
      byUser: e.by_user,
      why: e.why,
    });
  }
  const first = lots
    .flatMap((l) => (l.expires_at ? [l.expires_at] : []))
    .sort()
    .at(0);
  return {
    balance: lots.reduce((sum, l) => sum + l.remaining, 0),
    held: 0 - Number(held?.sum ?? 0),
    nextExpiry: first
      ? {
          useBy: lastDayOf(first, timezone),
          amount: lots
            .filter((l) => l.expires_at === first)
            .reduce((sum, l) => sum + l.remaining, 0),
        }
      : null,
    history: [...history.values()],
  };
}
