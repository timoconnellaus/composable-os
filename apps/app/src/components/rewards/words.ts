// What Settings, Rewards and a person's page say of friends, milestones and perks (stage 189).
import { friendStage, reachedWords } from "@composable-os/client";
import type { CoreInput, CoreOutput } from "@composable-os/core";
import { formatMoney } from "#/lib/money";

export type RewardSettings = CoreOutput<"reward.settings">;
export type RewardChange = CoreInput<"reward.updateSettings">;
export type Save = (change: RewardChange, undo?: RewardChange) => Promise<boolean>;
export type Give = RewardSettings["friends"]["member"];
export type Milestone = RewardSettings["milestones"][number];
export type Perk = RewardSettings["perks"][number];
export type PersonRewards = CoreOutput<"reward.list">;

/** What a part of the page is given: the settings, whether they may be changed, and the way to. */
export interface PartProps {
  now: RewardSettings;
  locked: boolean;
  save: Save;
}

/** The usual choices, with the one held now where it is another. */
export const withHeld = (offered: readonly number[], held: number | null) =>
  [...new Set([...offered, ...(held ? [held] : [])])].sort((a, b) => a - b);

/** "14 days", "1 day". */
export const counted = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** An id nobody else in the list has. */
export function newId(taken: readonly { id: string }[], base: string): string {
  let id = base;
  for (let n = 2; taken.some((one) => one.id === id); n += 1) id = `${base}-${n}`;
  return id;
}

/** "100 visits", "1 year". */
export const milestoneName = (m: Pick<Milestone, "unit" | "at">) =>
  reachedWords({ unit: m.unit, reached: m.at });

/** "A shout-out and $25.00 credit for 3 months". */
export function milestoneGives({ shoutOut, give }: Milestone, currency: string | null): string {
  const gives =
    give.what === "credit"
      ? `${formatMoney(give.amount, currency ?? "AUD")} credit to use in ${counted(give.months, "month")}`
      : give.what === "visit"
        ? "a visit to give a friend"
        : give.what === "words"
          ? give.words
          : null;
  if (!shoutOut) return gives ?? "A message to them";
  return gives ? `A shout-out and ${gives}` : "A shout-out";
}

type Friend = PersonRewards["friends"][number];

/** How far a friend has got, for staff, who may know they were here before. */
export const staffStage = (friend: Friend, zone: string): string => {
  if (friend.state === "not_new") return "Doesn't count: they were here before";
  if (friend.capped) return "Joined. No reward: the most for 12 months was given";
  return friendStage(friend, zone);
};
