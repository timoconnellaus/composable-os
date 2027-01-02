// Bringing a friend who joins, a visit to give away, milestones and perks, for a client app (stage 189,
// ADRs 2490 to 2493): the headless entry of `web-guests`, `native-guests`, `web-perks` and
// `native-perks`. It holds no rules: who counts, what is given and when, and who may use a perk are the
// host's answers. A friend is a first name here and nothing else.
import { accountErrorWords } from "./account.ts";
import { formatDay } from "./display.ts";
import { ApiError } from "./errors.ts";
import type { ClientHolding, PackClient, UseMutation, UseQuery } from "./hooks.ts";
import { packHooks } from "./hooks.ts";

export type RewardWhat = "credit" | "off" | "free" | "words" | "visit";
export type RewardState = "waiting" | "done" | "taken_back" | "let_go";

/** What both get, and what for. */
export interface FriendTerms {
  /** "You both get $30.00 off your next payment." */
  words: string;
  stay: { unit: "days" | "payments"; count: number };
  /** Days to join after using the link. */
  joinWithin: number;
}

/** One friend who used the member's link. */
export interface FriendInvite {
  id: string;
  /** Their first name. */
  name: string;
  state: "invited" | "joined" | "given" | "left" | "late" | "second" | "not_new";
  usedAt: string;
  joinBy: string;
  joinedAt: string | null;
  /** When their days are up. */
  readyAt: string | null;
  /** The payments they make first, where that is asked. */
  payments: number | null;
  /** They joined, and the member had the most rewards already. */
  capped: boolean;
  /** What the member gets: "$30.00 off your next payment". */
  reward: string | null;
  given: { state: RewardState; at: string | null; what: RewardWhat } | null;
}

/** A visit the member can give a friend. */
export interface VisitToGive {
  title: string;
  left: number;
  /** The link made and not used yet. */
  url: string | null;
  until: string | null;
  every: "month" | "once";
}

export interface MyFriends {
  on: boolean;
  terms: FriendTerms | null;
  /** The member's own link; null until it is made. */
  url: string | null;
  /** The most rewards in 12 months, and those had. */
  most: number | null;
  had: number;
  invites: FriendInvite[];
  visit: VisitToGive | null;
  timezone: string;
}

/** Something a member was given. */
export interface MyReward {
  id: string;
  why: "friend" | "joined" | "milestone";
  what: RewardWhat;
  words: string;
  state: RewardState;
  at: string;
  doneAt: string | null;
  friend: string | null;
  milestone: { unit: "visits" | "years"; reached: number } | null;
}

export interface MyRewards {
  rewards: MyReward[];
  /** The milestone just reached, until its card is closed. */
  reached: {
    id: string;
    unit: "visits" | "years";
    reached: number;
    gives: string | null;
    what: RewardWhat | null;
  } | null;
}

export interface Perk {
  id: string;
  /** The business that gives it. */
  name: string;
  words: string;
  /** A picture of the media library. */
  picture: string | null;
  /** There is a code; else the screen is shown. */
  code: boolean;
}

/** The operations the friends and perks hooks call, as the generated client types them. */
export type FriendsOperations = {
  "me.friends": { kind: "query"; input: Record<string, never>; output: MyFriends };
  "me.friends.link": { kind: "mutation"; input: Record<string, never>; output: { url: string } };
  "me.friends.visit": {
    kind: "mutation";
    input: Record<string, never>;
    output: { url: string; until: string };
  };
  "me.rewards": { kind: "query"; input: Record<string, never>; output: MyRewards };
  "me.rewards.seen": { kind: "mutation"; input: { id: string }; output: { seen: true } };
};
export type PerksOperations = {
  "me.perks": { kind: "query"; input: Record<string, never>; output: { items: Perk[] } };
  "me.perks.code": { kind: "mutation"; input: { id: string }; output: { code: string | null } };
};

// --- Words (display only) ------------------------------------------------------------------------

const DAY = 86_400_000;
const day = (at: string, zone: string) => formatDay(at, { zone, year: false });

/** "12 days to go". Null once the day has come. */
export function daysToGo(readyAt: string, now: number = Date.now()): string | null {
  const left = Math.ceil((Date.parse(readyAt) - now) / DAY);
  return left > 0 ? `${left} ${left === 1 ? "day" : "days"} to go` : null;
}

/** When a friend has stayed long enough, under what both get; `who` is "you" where the friend reads it. */
export function friendStays({ stay }: Pick<FriendTerms, "stay">, who = "they"): string {
  const have = `It comes once ${who}'ve`;
  if (stay.unit === "days") {
    return `${have} stayed ${stay.count} ${stay.count === 1 ? "day" : "days"}.`;
  }
  return stay.count === 1
    ? `${have} made a first payment.`
    : `${have} made ${stay.count} payments.`;
}

/** Said beside the link: too late once they have joined. */
export const friendBefore = ({ joinWithin }: Pick<FriendTerms, "joinWithin">): string =>
  `Send it before they join. They have ${joinWithin} days from opening it.`;

/** How far one friend has got: "Joined, 12 days to go", "$30.00 credit, added on 4 Mar". */
export function friendStage(invite: FriendInvite, zone: string, now?: number): string {
  switch (invite.state) {
    case "invited":
      return "Used the link";
    case "joined": {
      const left = invite.readyAt ? daysToGo(invite.readyAt, now) : null;
      if (left) return `Joined, ${left}`;
      return invite.payments
        ? `Joined. It comes after ${invite.payments} ${invite.payments === 1 ? "payment" : "payments"}`
        : "Joined, nearly there";
    }
    case "given":
      if (invite.capped) return "Joined. You've had the most rewards for 12 months";
      if (!invite.given || !invite.reward) return "Joined";
      return rewardStands(
        {
          words: invite.reward,
          what: invite.given.what,
          state: invite.given.state,
          doneAt: invite.given.at,
        },
        zone,
      );
    case "left":
      return "Joined, and left too soon for a reward";
    case "second":
      return "Used another friend's link first";
    default:
      return "Didn't join in time";
  }
}

/** Where one thing somebody was given has got to. */
export function rewardStands(
  one: Pick<MyReward, "words" | "what" | "state" | "doneAt">,
  zone: string,
): string {
  if (one.state === "let_go") return `${one.words}: there was no plan to add it to`;
  if (one.state === "taken_back") return "No reward for this one";
  if (one.state === "waiting") {
    if (one.what === "words") return `${one.words}. Ask at the counter`;
    if (one.what === "free") return `${one.words}, being added to the plan`;
    return one.words;
  }
  const at = one.doneAt ? day(one.doneAt, zone) : null;
  if (!at) return one.words;
  if (one.what === "off") return `${one.words}, used by ${at}`;
  if (one.what === "words") return `${one.words}, handed over on ${at}`;
  if (one.what === "visit") return one.words;
  return `${one.words}, added on ${at}`;
}

/** What something was for: "Tom joined", "100 visits". */
export function rewardFor(one: Pick<MyReward, "why" | "friend" | "milestone">): string {
  if (one.why === "friend") return `${one.friend ?? "A friend"} joined`;
  if (one.why === "joined" || !one.milestone) return "Joining through a friend";
  return reachedWords(one.milestone);
}

/** "100 visits", "1 year". */
export const reachedWords = (one: { unit: "visits" | "years"; reached: number }): string =>
  `${one.reached} ${one.reached === 1 ? one.unit.slice(0, -1) : one.unit}`;

/** Under "100 visits!": what came with it, and where to get it. */
export function reachedLine(one: NonNullable<MyRewards["reached"]>): string {
  if (!one.gives) return "Well done.";
  const get = `Well done. You get ${one.gives}.`;
  if (one.what === "words") return `${get} Ask for it at the counter.`;
  if (one.what === "visit") return `${get} It's under Bring a friend.`;
  return get;
}

/** What goes with the link when it is passed on. */
export const friendInvite = (url: string): string => `Come and train with me: ${url}`;
export const visitInvite = (url: string): string => `Here's a free visit for you: ${url}`;

/** How a visit to give stands: whether there is one, and until when its link works. */
export function visitLine(visit: VisitToGive, zone: string): string {
  if (visit.url && visit.until) {
    return `The link works until ${day(new Date(Date.parse(visit.until) - 1).toISOString(), zone)}, for someone who hasn't been before.`;
  }
  if (visit.left) return "For someone who hasn't been before. They get a link of their own.";
  return visit.every === "month"
    ? "You've given this month's away. There's another next month."
    : "You've given yours away.";
}

/** What `usePerkCode` is not told: why a perk is not there any more. */
export function friendErrorWords(error: unknown): string {
  const said =
    error instanceof ApiError &&
    ["invalid_input", "conflict", "limit_reached", "rate_limited"].includes(error.code);
  if (error instanceof ApiError && error.code === "not_found") {
    return "This isn't there for you any more.";
  }
  return said && error.message ? error.message : accountErrorWords(error);
}

// --- Hooks ---------------------------------------------------------------------------------------

/** The operations each hook calls (ADR 0453). */
export const FRIENDS_HOOKS_CALL = {
  useFriends: ["me.friends"],
  useFriendLink: ["me.friends.link"],
  useVisitLink: ["me.friends.visit"],
  useRewards: ["me.rewards"],
  useRewardSeen: ["me.rewards.seen"],
} as const;
export const PERKS_HOOKS_CALL = {
  usePerks: ["me.perks"],
  usePerkCode: ["me.perks.code"],
} as const;

/**
 * Hooks for a React or React Native app:
 * `const friends = createFriendsHooks({ useQuery, useMutation }, api)`, with the customer's
 * generated client. The hooks it cannot back are not there.
 */
export function createFriendsHooks<C extends ClientHolding>(
  react: { useQuery: UseQuery; useMutation: UseMutation },
  client: C,
) {
  return packHooks(client, FRIENDS_HOOKS_CALL, (api: PackClient<FriendsOperations>) =>
    allFriendsHooks(react, api),
  );
}

/** The perks hooks, made as `createFriendsHooks` is. */
export function createPerksHooks<C extends ClientHolding>(
  react: { useQuery: UseQuery; useMutation: UseMutation },
  client: C,
) {
  return packHooks(client, PERKS_HOOKS_CALL, (api: PackClient<PerksOperations>) =>
    allPerksHooks(react, api),
  );
}

function allFriendsHooks(
  { useQuery, useMutation }: { useQuery: UseQuery; useMutation: UseMutation },
  api: PackClient<FriendsOperations>,
) {
  return {
    /** What both get, the link, each friend, and a visit to give. */
    useFriends() {
      return useQuery(api.query("me.friends", {}));
    },
    useFriendLink() {
      return useMutation(api.mutation("me.friends.link"));
    },
    useVisitLink() {
      return useMutation(api.mutation("me.friends.visit"));
    },
    /** What they were given, and the milestone just reached. */
    useRewards() {
      return useQuery(api.query("me.rewards", {}));
    },
    useRewardSeen() {
      return useMutation(api.mutation("me.rewards.seen"));
    },
  };
}

function allPerksHooks(
  { useQuery, useMutation }: { useQuery: UseQuery; useMutation: UseMutation },
  api: PackClient<PerksOperations>,
) {
  return {
    usePerks() {
      return useQuery(api.query("me.perks", {}));
    },
    /** One perk's code, asked for with a press and not kept in the app's cache. */
    usePerkCode() {
      return useMutation({ ...api.mutation("me.perks.code"), gcTime: 0 });
    },
  };
}

export type FriendsHooks = ReturnType<typeof allFriendsHooks>;
export type PerksHooks = ReturnType<typeof allPerksHooks>;
