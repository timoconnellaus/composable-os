// Friends, rewards and perks (stage 189), dummy data: Hannah Okafor has a visit to give, one friend 12
// days from staying long enough, one whose reward has been added and one who used the link, and has
// just made 100 visits. Four businesses nearby give the members something.
import {
  createFriendsHooks,
  createPerksHooks,
  FRIENDS_HOOKS_CALL,
  type FriendsOperations,
  PERKS_HOOKS_CALL,
  type PerksOperations,
} from "@composable-os/client";
import { at, dayAfter, fakeClient, react, TIME_ZONE } from "../../src/fake.ts";

type Friends = FriendsOperations["me.friends"]["output"];
type Rewards = FriendsOperations["me.rewards"]["output"];

const inDays = (days: number) => at("09:30", dayAfter(days));
const friend = (one: Partial<Friends["invites"][number]> & { id: string; name: string }) => ({
  state: "invited" as const,
  usedAt: inDays(-20),
  joinBy: inDays(70),
  joinedAt: null,
  readyAt: null,
  payments: null,
  capped: false,
  reward: "$30.00 credit",
  given: null,
  ...one,
});

export const myFriends: Friends = {
  on: true,
  terms: {
    words: "You both get $30.00 credit.",
    stay: { unit: "days", count: 14 },
    joinWithin: 90,
  },
  url: "https://app.example.com/friend/frl_hannah",
  most: null,
  had: 1,
  invites: [
    friend({
      id: "frd_jo",
      name: "Jo",
      state: "joined",
      joinedAt: inDays(-2),
      readyAt: inDays(12),
    }),
    friend({
      id: "frd_mei",
      name: "Mei",
      state: "given",
      joinedAt: inDays(-21),
      given: { state: "done", at: at("09:00", "2026-02-25"), what: "credit" },
    }),
    friend({ id: "frd_sam", name: "Sam" }),
  ],
  visit: { title: "Free visit for a friend", left: 1, url: null, until: null, every: "month" },
  timezone: TIME_ZONE,
};

export const myRewards: Rewards = {
  rewards: [
    {
      id: "rwd_100",
      why: "milestone",
      what: "words",
      words: "A gym T-shirt",
      state: "waiting",
      at: inDays(-1),
      doneAt: null,
      friend: null,
      milestone: { unit: "visits", reached: 100 },
    },
  ],
  reached: {
    id: "mst_100",
    unit: "visits",
    reached: 100,
    gives: "a gym T-shirt",
    what: "words",
  },
};

export const friendsHooks = createFriendsHooks(
  react,
  fakeClient<FriendsOperations>(FRIENDS_HOOKS_CALL, {
    "me.friends": myFriends,
    "me.rewards": myRewards,
  }),
);

export const perks: PerksOperations["me.perks"]["output"] = {
  items: [
    { id: "prk_1", name: "Lane Coffee", words: "Free size up", picture: null, code: false },
    {
      id: "prk_2",
      name: "Tidal Physio",
      words: "10% off a first visit",
      picture: null,
      code: true,
    },
    { id: "prk_3", name: "Second Wind Running", words: "15% off shoes", picture: null, code: true },
    { id: "prk_4", name: "The Green Bowl", words: "$3 off lunch", picture: null, code: false },
  ],
};

export const perksHooks = createPerksHooks(
  react,
  fakeClient<PerksOperations>(PERKS_HOOKS_CALL, { "me.perks": perks }),
);
