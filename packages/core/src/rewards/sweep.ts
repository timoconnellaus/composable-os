// The minute cron's step (stage 189): one batch for each friend, milestone and reward, so that one that
// fails holds nobody else up.
import type { CoreDatabase, CrmDb } from "@composable-os/db";
import type { Kysely } from "kysely";
import type { EventSink } from "../automations/types.ts";
import type { GateFloor } from "../gate.ts";
import type { IntegrationRuntime } from "../integrations/runtime.ts";
import { invokeByName } from "../invoke.ts";
import { SYSTEM_USER } from "../users.ts";
import { orgReader } from "../visibility/index.ts";
import { askFree } from "./free.ts";
import { letShoutOutsGo, visitsReached, yearsReached } from "./milestones.ts";
import { giveOffs, strandedOffs } from "./offs.ts";
import { lookLater, nextStep } from "./referral.ts";
import { loadRewards } from "./settings.ts";

const BATCH = 50;
/** One that can't go on yet is looked at again after this long. */
const AGAIN_MS = 10 * 60_000;

export interface RewardsDueOptions {
  integrations?: IntegrationRuntime | undefined;
  floor?: GateFloor;
  clock?: () => Date;
  events?: EventSink;
}
export interface RewardsRun {
  moved: number;
  asked: number;
  failed: number;
}

export async function runRewardsDue(
  crm: CrmDb,
  { integrations, floor, clock, events }: RewardsDueOptions = {},
): Promise<RewardsRun> {
  const db = crm.query as Kysely<CoreDatabase>;
  const at = clock?.() ?? new Date();
  const now = at.toISOString();
  const out: RewardsRun = { moved: 0, asked: 0, failed: 0 };
  const failed = (what: string, error: unknown) => {
    out.failed += 1;
    console.error(
      `rewards: ${what} failed`,
      error instanceof Error ? error.message : String(error),
    );
  };
  const step = async (input: object): Promise<boolean> => {
    try {
      const { moved } = (await invokeByName("reward.step", input, {
        actor: "automation",
        user: SYSTEM_USER,
        origin: { surface: "system", automationId: "system.rewards" },
        db: crm,
        ...(integrations ? { integrations } : {}),
        ...(floor ? { floor } : {}),
        ...(events ? { events } : {}),
        ...(clock ? { clock } : {}),
      })) as { moved: boolean };
      if (moved) out.moved += 1;
      return moved;
    } catch (error) {
      failed("one step", error);
      return false;
    }
  };

  const { principal } = orgReader(db);
  const friends = await db
    .selectFrom("core_referral")
    .selectAll()
    .where("check_at", "<=", now)
    .orderBy("check_at")
    .limit(BATCH)
    .execute();
  for (const row of friends) {
    try {
      const next = await nextStep({ db, now, principal }, row);
      if (next.to !== "wait" && (await step({ kind: "friend", id: row.id }))) continue;
      await lookLater(db, row, now, next.to === "wait" ? next.readyAt : undefined);
    } catch (error) {
      failed("one friend", error);
      await lookLater(db, row, now, undefined).catch(() => {});
    }
  }

  const settings = await loadRewards(db);
  if (settings.milestonesOn) {
    // Anniversaries are looked for on the hour; a visit may be anybody's 100th.
    const reached = [
      ...(await visitsReached(db, settings, now)),
      ...(at.getUTCMinutes() === 0 ? await yearsReached(db, settings, now) : []),
    ];
    for (const one of reached) await step({ kind: "milestone", ...one });
  }
  await letShoutOutsGo(db, now);

  for (const { id } of await strandedOffs(db, now).execute()) {
    if (await step({ kind: "off", id })) continue;
    await db
      .updateTable("core_payment_off")
      .set({ looked_at: now })
      .where("id", "=", id)
      .where("state", "=", "waiting")
      .execute();
  }
  const waiting = await db
    .selectFrom("core_reward")
    .select("id")
    .where("state", "=", "waiting")
    .where("what", "in", ["off", "free"])
    .where("moved_to", "is", null)
    .where((eb) =>
      eb.or([
        eb("asked_at", "is", null),
        eb("asked_at", "<=", new Date(at.getTime() - AGAIN_MS).toISOString()),
      ]),
    )
    .orderBy((eb) => eb.fn.coalesce("asked_at", "created_at"))
    .limit(BATCH)
    .execute();
  for (const { id } of waiting) {
    if (await step({ kind: "reward", id })) continue;
    await db
      .updateTable("core_reward")
      .set({ asked_at: now })
      .where("id", "=", id)
      .where("state", "=", "waiting")
      .where("moved_to", "is", null)
      .execute();
  }

  // Each answers for itself: nothing here undoes what was written above.
  const asks = { db, integrations, now: at };
  await giveOffs(asks).then(
    ({ given }) => {
      out.asked += given;
    },
    (error) => failed("money off", error),
  );
  await askFree(asks).then(
    ({ asked }) => {
      out.asked += asked;
    },
    (error) => failed("free time", error),
  );
  return out;
}
