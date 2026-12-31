// Rewards at the demo gym (stage 189): $30.00 off the next payment for a member and the friend they
// bring, a shout-out at 50 and 100 visits, and perks from two made-up businesses nearby. Nobody has
// brought a friend yet: only a member can send their link, and only the friend can use it.
import type { DemoStep } from "@composable-os/demo-data";

const OFF = { what: "off", amount: 3000 };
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
        member: OFF,
        friend: OFF,
        stay: { unit: "days", count: 14 },
        plans: null,
        most: null,
        joinWithin: 90,
      },
      milestonesOn: true,
      milestones: [
        milestone(50, { what: "nothing" }),
        milestone(100, { what: "credit", amount: 2500, months: 3 }),
      ],
      perks: [
        perk("harbour-physio", "Harbour Street Physio", "10% off a first visit", "KESTREL10"),
        perk("corner-coffee", "Corner Coffee", "A free coffee with breakfast", null, 3),
      ],
    },
  },
];
