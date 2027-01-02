// What a member, and staff, read of rewards (stage 189). A friend is a first name and nothing else.
import { type CoreDatabase, jsonColumn } from "@composable-os/db";
import type { Kysely } from "kysely";
import { loadOrderCurrency } from "../orders/settings.ts";
import { giveOf } from "./mail.ts";
import type { FriendTerms } from "./settings.ts";
import { giveWords } from "./words.ts";

type Db = Kysely<CoreDatabase>;

export interface GivenShown {
  id: string;
  why: "friend" | "joined" | "milestone";
  what: "credit" | "off" | "free" | "words" | "visit";
  words: string;
  state: "waiting" | "done" | "taken_back" | "let_go";
  at: string;
  doneAt: string | null;
  /** The first name of the friend it is for. */
  friend: string | null;
  milestone: { unit: "visits" | "years"; reached: number } | null;
  left: number | null;
  movedTo: string | null;
  takenWhy: string | null;
}

/** One person's rewards, newest first; `whose` is "their" where staff read it. */
export async function rewardsOf(db: Db, personId: string, whose = "your"): Promise<GivenShown[]> {
  const rows = await db
    .selectFrom("core_reward as r")
    .leftJoin("core_referral as f", "f.id", "r.referral_id")
    .leftJoin("core_milestone as m", "m.id", "r.milestone_id")
    .selectAll("r")
    .select(["f.first_name", "m.unit as of", "m.reached"])
    .where("r.person_id", "=", personId)
    .orderBy("r.created_at", "desc")
    .orderBy("r.id", "desc")
    .limit(50)
    .execute();
  return rows.map((row) => ({
    id: row.id,
    why: row.why,
    what: row.what,
    words: giveWords(giveOf(row), row.currency, whose) ?? "",
    state: row.state,
    at: row.created_at,
    doneAt: row.done_at,
    friend: row.why === "friend" ? row.first_name : null,
    milestone: row.of ? { unit: row.of, reached: Number(row.reached) } : null,
    left: row.left_amount === null ? null : Number(row.left_amount),
    movedTo: row.moved_to,
    takenWhy: row.taken_why,
  }));
}

export interface InviteShown {
  id: string;
  name: string;
  state: "invited" | "joined" | "given" | "left" | "late" | "second" | "not_new";
  usedAt: string;
  joinBy: string;
  joinedAt: string | null;
  /** When their days are up; null while it waits for payments, and once it is settled. */
  readyAt: string | null;
  /** The payments they make first, where the business asks for those. */
  payments: number | null;
  capped: boolean;
  /** What the member gets, or got. */
  reward: string | null;
  given: { state: GivenShown["state"]; at: string | null; what: GivenShown["what"] } | null;
}

export async function invitesOf(db: Db, memberId: string, whose = "your"): Promise<InviteShown[]> {
  const rows = await db
    .selectFrom("core_referral as f")
    .leftJoin("core_reward as r", (join) =>
      join.onRef("r.referral_id", "=", "f.id").on("r.why", "=", "friend"),
    )
    .select(["f.id", "f.first_name", "f.state", "f.used_at", "f.join_by", "f.joined_at"])
    .select(["f.ready_at", "f.capped", "f.terms", "r.state as given", "r.done_at", "r.what"])
    .select(["r.currency", "r.created_at as given_at"])
    .where("f.member_id", "=", memberId)
    .orderBy("f.used_at", "desc")
    .orderBy("f.id", "desc")
    .limit(50)
    .execute();
  const currency = rows.some((row) => !row.currency) ? await loadOrderCurrency(db) : null;
  return rows.map((row) => {
    const terms = jsonColumn<FriendTerms>(row.terms);
    return {
      id: row.id,
      name: row.first_name,
      state: row.state,
      usedAt: row.used_at,
      joinBy: row.join_by,
      joinedAt: row.joined_at,
      readyAt: row.state === "joined" ? row.ready_at : null,
      payments: terms.stay.unit === "payments" ? terms.stay.count : null,
      capped: row.capped,
      reward: giveWords(terms.member, row.currency ?? currency, whose),
      given:
        row.given && row.what
          ? { state: row.given, at: row.done_at ?? row.given_at, what: row.what }
          : null,
    };
  });
}
