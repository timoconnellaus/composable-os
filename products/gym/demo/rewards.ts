// Rewards at the demo gym (stage 189): 2 free weeks for a member and the friend they
// bring, a shout-out at 50 and 100 visits, and perks from two made-up businesses nearby. Nobody has
// brought a friend yet: only a member can send their link, and only the friend can use it. Nothing
// here is money: a business may load the demo before it has chosen its currency.
import type { DemoStep } from "@composable-os/demo-data";

const WEEKS = { what: "free", count: 2, unit: "week" };
const milestone = (at: number, give: Record<string, unknown>) => ({
  id: `visits-${at}`,
  unit: "visits",
  at,
  shoutOut: true,
  give,
});
const perk = (id: string, name: string, words: string, code: string | null, months = 0) => ({
  id,
  name,
  words,
  code,
  picture: null,
  plans: [],
  locations: [],
  months,
});

export const rewardSteps = (): DemoStep[] => [
  {
    key: "rewards:settings",
    op: "reward.updateSettings",
    input: {
      friends: {
        on: true,
        member: WEEKS,
        friend: WEEKS,
        stay: { unit: "days", count: 14 },
        plans: null,
        most: null,
        joinWithin: 90,
      },
      milestonesOn: true,
      milestones: [
        milestone(50, { what: "nothing" }),
        milestone(100, { what: "words", words: "A gym T-shirt" }),
      ],
      perks: [
        perk("harbour-physio", "Harbour Street Physio", "10% off a first visit", "KESTREL10"),
        perk("corner-coffee", "Corner Coffee", "A free coffee with breakfast", null, 3),
      ],
    },
  },
];
