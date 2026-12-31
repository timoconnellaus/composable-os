// Free time on its way to a plan (stage 189, ADR 2491): whether the payment provider may have it, and
// letting go of it before anything else changes the plan's price or its next payment.
import type { CoreDatabase, CoreRewardTable } from "@composable-os/db";
import type { CompiledQuery, Kysely, Selectable } from "kysely";
import { rejectOnFacets } from "../approvals/facets.ts";
import { ConflictError } from "../errors.ts";
import type { HandlerContext } from "../operation.ts";

type Db = Kysely<CoreDatabase>;
/** As long as an approval being carried out is left alone (operations/approval.ts). */
const EXECUTION_MS = 5 * 60_000;

/** The free time being added, with the approval it waits for. */
const moving = (db: Db) =>
  db
    .selectFrom("core_reward as r")
    .leftJoin("core_pending_action as a", "a.id", "r.approval_id")
    .select(["r.id", "r.subscription_id", "r.moved_from", "r.moved_to", "r.asked_at", "r.asks"])
    .select(["r.answer", "r.asked_amount", "r.approval_id"])
    .select(["a.status as approval", "a.expires_at", "a.execution_id", "a.execution_at"])
    .select(["a.connection_id", "a.facet_key", "a.gk_action"])
    .where("r.state", "=", "waiting")
    .where("r.moved_to", "is not", null);
export type Moving = Awaited<ReturnType<ReturnType<typeof moving>["execute"]>>[number];

/**
 * `no`: the provider doesn't have it (not asked, refused, or an approval that is over). `approval`: it
 * waits for one nobody has decided. `applying`: one is being carried out now. `maybe`: it was asked, and
 * the provider's own event or a read says what came of it.
 */
export type Standing = "no" | "approval" | "applying" | "maybe";

export function standingOfMove(
  row: Pick<
    Moving,
    "asks" | "answer" | "approval" | "expires_at" | "execution_id" | "execution_at"
  >,
  now: string,
): Standing {
  if (Number(row.asks) === 0 || row.answer === "refused") return "no";
  if (row.answer !== "pending") return "maybe";
  if (row.approval === "applied" || row.approval === "failed") return "maybe";
  if (row.approval !== "pending") return "no";
  const started = row.execution_id && row.execution_at ? Date.parse(row.execution_at) : null;
  if (started !== null) return started > Date.parse(now) - EXECUTION_MS ? "applying" : "maybe";
  return row.expires_at && Date.parse(row.expires_at) > Date.parse(now) ? "approval" : "no";
}

export const allMoving = (db: Db) => moving(db).orderBy("r.asked_at").orderBy("r.id").execute();
export const movingOn = (db: Db, subscriptionId: string) =>
  moving(db).where("r.subscription_id", "=", subscriptionId).executeTakeFirst();
export const movingFor = (db: Db, personId: string) =>
  moving(db).where("r.person_id", "=", personId).execute();
export const movingReward = (db: Db, id: string) =>
  moving(db).where("r.id", "=", id).executeTakeFirst();

export const NOT_MOVING = {
  subscription_id: null,
  moved_from: null,
  moved_to: null,
  approval_id: null,
  asked_amount: null,
  answer: null,
  asks: 0,
} satisfies Partial<Selectable<CoreRewardTable>>;

/**
 * What lets go of one that is not with the provider: its approval is withdrawn, and it waits to be
 * worked out again. Nothing where it was asked, or approved, since `row` was read: whoever runs these
 * looks at whether the last one wrote.
 */
export function lettingGo(
  db: Db,
  row: Moving,
  { now, by, why }: { now: string; by: string; why: string },
) {
  const waits = standingOfMove(row, now) === "approval";
  return {
    withdraw: waits
      ? db
          .updateTable("core_pending_action")
          .set({ status: "rejected", status_reason: why, decided_at: now, decided_by: by })
          .where("id", "=", row.approval_id)
          .where("status", "=", "pending")
          .where("execution_id", "is", null)
      : null,
    reset: db
      .updateTable("core_reward")
      .set({ ...NOT_MOVING, asked_at: now, updated_at: now })
      .where("id", "=", row.id)
      .where("state", "=", "waiting")
      .where("asks", "=", row.asks)
      .$if(waits, (q) =>
        q.where(({ exists, selectFrom }) =>
          exists(
            selectFrom("core_pending_action")
              .select("id")
              .where("id", "=", row.approval_id)
              .where("status", "=", "rejected"),
          ),
        ),
      ),
  };
}

/**
 * Lets go of `row` in the calling batch, or refuses while the provider may have it. The database
 * refuses the batch if it was asked since. Answers what is left to do after the commit.
 */
export function letGoOf(ctx: HandlerContext, row: Moving, why: string): () => Promise<void> {
  const standing = standingOfMove(row, ctx.now);
  if (standing === "maybe" || standing === "applying") {
    throw new ConflictError(
      "Free time is being added to this plan right now. Try again in a few minutes.",
      { rule: "reward_busy" },
    );
  }
  const { withdraw, reset } = lettingGo(ctx.db as Db, row, { now: ctx.now, by: ctx.user.id, why });
  const statements: CompiledQuery[] = [...(withdraw ? [withdraw.compile()] : []), reset.compile()];
  ctx.write(...statements);
  return async () => {
    if (withdraw) await rejectOnFacets(ctx.integrations, [row]);
  };
}

/** Before a plan changes price or is paused: free time that is not with the provider yet waits. */
export async function changeBeforeFreeTime(
  ctx: HandlerContext,
  subscriptionId: string,
): Promise<() => Promise<void>> {
  const row = await movingOn(ctx.db as Db, subscriptionId);
  return row
    ? letGoOf(ctx, row, "Withdrawn: the plan it was for is changing")
    : async () => undefined;
}
