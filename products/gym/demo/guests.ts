// Guests at the demo gym (stage 181): members can bring one, for the casual price, and the recovery room is
// once ever for each person. Nobody has been brought yet: a guest's link would be emailed, or handed
// to a member who isn't there.
import { type DemoStep, ref } from "@composable-os/demo-data";

export const guestSteps = (): DemoStep[] => [
  {
    key: "guests:settings",
    op: "guest.updateSettings",
    input: {
      on: true,
      atOnce: 1,
      same: { month: null, year: 3, ever: null },
      memberThere: true,
      price: "casual",
      amount: 2500,
      passes: [],
      youngest: 16,
      visits: true,
      plans: [],
      things: [
        {
          object: "bookings.room",
          id: ref("room:recovery"),
          may: true,
          same: { month: null, year: null, ever: 1 },
        },
      ],
    },
  },
];
