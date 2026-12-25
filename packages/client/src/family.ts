// Parents and children (stage 163, ADRs 2230 to 2234), for the family screens of both skins: what
// the host says of a signed-in customer's family, the calls a parent, a child or a grown child
// makes about it, and the words the two skins share. It holds no rule: who is linked, who signs,
// who is too old and what happens then are the host's answers.

import {
  formatDay,
  formatDayTime,
  type PaidEvery,
  plural,
  rateWords,
} from "@composable-os/sdk/display";
import type { AccountClient, AccountHooks } from "./account.ts";
import { hostDetails } from "./errors.ts";
import type { PackClient, UseMutation, UseQuery } from "./hooks.ts";

// --- What the host answers ------------------------------------------------------------------------

/** Whether a parent or guardian has to sign before someone joins or books. */
export interface FamilySigning {
  /** `none`: nobody has to. `waiting`: the link a parent was sent is not used yet. */
  state: "none" | "needed" | "waiting" | "signed";
  /** Who is waited for, or who signed. */
  by: string | null;
}

/** Something a child holds: a plan paid again and again, or one paid once. */
export interface ChildPlan {
  title: string;
  /** Null: paid once, upfront. */
  subscriptionId: string | null;
  state: "on" | "trial" | "paused" | "owing";
  endsAt: string | null;
  /** You pay for it, so its price and payments are yours to see. */
  yours: boolean;
  price: {
    /** In the currency's minor unit (cents). */
    amount: number;
    currency: string;
    interval: PaidEvery["interval"];
    intervalCount: number;
    nextAt: string | null;
  } | null;
}

/** A child linked to the signed-in customer. */
export interface FamilyChild {
  personId: string;
  firstName: string;
  name: string;
  age: number | null;
  plans: ChildPlan[];
  next: { title: string; startsAt: string; timeZone: string } | null;
  signing: FamilySigning;
  /** Set in the weeks before they turn 18, when your access ends. */
  turns18On: string | null;
  /** They are grown and said you may keep your access. */
  kept: boolean;
  signIn: { may: boolean; has: boolean; email: string | null; from: number };
  /** What you asked and staff are checking. */
  waiting: ("remove" | "sign_in")[];
}

/** A birthday near that makes someone too old for their plan. */
export interface TooOld {
  id: string;
  subscriptionId: string;
  personId: string;
  firstName: string;
  planTitle: string;
  age: number;
  birthday: string;
  what: "move" | "end" | "ask";
  /** The day in the business's time zone: the birthday, or when what is paid runs out. */
  happensOn: string;
  toPlanTitle: string | null;
  price: {
    amount: number;
    currency: string;
    interval: PaidEvery["interval"];
    intervalCount: number;
  } | null;
  /** You pay, so you choose. */
  yours: boolean;
  answered: boolean;
  /** The host's words: "Leo turns 13 on 4 May. Junior ends then." */
  says: string;
}

/** What `me.family.view` answers. */
export interface FamilyView {
  mayAdd: boolean;
  children: FamilyChild[];
  /** Children you added that staff are checking against the people on file. */
  checking: { id: string; firstName: string }[];
  tooOld: TooOld[];
  self: {
    signing: FamilySigning;
    turns18On: string | null;
    parents: { personId: string; name: string; access: "now" | "ended"; kept: boolean }[];
    mayChoose: boolean;
  };
}

/** A plan and price someone may move to on their birthday. */
export interface TooOldOption {
  planId: string;
  planTitle: string;
  priceId: string | null;
  amount: number;
  interval: PaidEvery["interval"];
  intervalCount: number;
}

type Call<I, O> = { kind: "mutation"; input: I; output: O };
type Read<I, O> = { kind: "query"; input: I; output: O };

/** What signing calls, for typing a client that has it: the account's, and a pack's that books. */
export type SigningOperations = {
  "me.family.statement": Read<{ personId: string }, { statement: string }>;
  "me.family.sign": Call<
    { personId: string; typedName: string; relationship: string },
    FamilySigning
  >;
  "me.family.askToSign": Call<{ name: string; email: string }, FamilySigning>;
};

/** The operations these hooks call, for typing a client that has them. */
export type FamilyOperations = SigningOperations & {
  "me.family.view": Read<Record<string, never>, FamilyView>;
  "me.family.add": Call<
    { givenName: string; familyName: string; birthDate: string; note?: string },
    { state: "added" | "checking"; personId: string | null; says: string }
  >;
  "me.family.remove": Call<{ personId: string }, { state: "removed" | "asked" }>;
  "me.family.signIn": Call<{ personId: string; email: string }, { state: "added" | "asked" }>;
  "me.family.keepParent": Call<{ guardianId: string; keep: boolean }, { kept: boolean }>;
  "me.family.tooOldOptions": Read<{ id: string }, { options: TooOldOption[]; currency: string }>;
  "me.family.tooOldAnswer": Call<
    { id: string; what: "move" | "end"; planId?: string; priceId?: string },
    { what: "move" | "end" | "keep" }
  >;
};

// --- Hooks ----------------------------------------------------------------------------------------

/** The operations the signing hooks call (ADR 0453). */
export const SIGNING_HOOKS_CALL = {
  useSignStatement: ["me.family.statement"],
  useSignForChild: ["me.family.sign"],
  useAskToSign: ["me.family.askToSign"],
} as const;

/** The operations each hook calls (ADR 0453), written out: a spread stays in every app's bundle. */
export const FAMILY_HOOKS_CALL = {
  useFamilyView: ["me.family.view"],
  useAddChild: ["me.family.add"],
  useRemoveChild: ["me.family.remove"],
  useGiveSignIn: ["me.family.signIn"],
  useSignStatement: SIGNING_HOOKS_CALL.useSignStatement,
  useSignForChild: SIGNING_HOOKS_CALL.useSignForChild,
  useAskToSign: SIGNING_HOOKS_CALL.useAskToSign,
  useKeepParent: ["me.family.keepParent"],
  useTooOldOptions: ["me.family.tooOldOptions"],
  useTooOldAnswer: ["me.family.tooOldAnswer"],
} as const;

/**
 * Signing for a child, or asking a parent to, where someone books or joins and the host refused
 * until it is done (`signingRefusal`): part of a pack's hooks, as `useGiveBirthDate` is.
 */
export function signingHooks<T extends SigningOperations>(
  react: { useQuery: UseQuery; useMutation: UseMutation },
  client: PackClient<T>,
) {
  const { useQuery, useMutation } = react;
  // Any client that holds the three, seen as a client of those three.
  const api = client as unknown as PackClient<SigningOperations>;
  return {
    /** The sentence a parent signs for a child. */
    useSignStatement(personId: string) {
      return useQuery(api.query("me.family.statement", { personId }));
    },
    /** Sign, as their parent or guardian, that a child may join. */
    useSignForChild() {
      return useMutation({ ...api.mutation("me.family.sign"), gcTime: 0 });
    },
    /** Have your own parent or guardian emailed a link to sign. */
    useAskToSign() {
      return useMutation({ ...api.mutation("me.family.askToSign"), gcTime: 0 });
    },
  };
}

/** What a sign step is given: a pack's hooks, or the account's. */
export type SigningHooks = ReturnType<typeof signingHooks>;

/** The signing hooks of a client that holds them all; null for one that does not (a visitor's). */
export function signingHooksOf(hooks: Partial<SigningHooks>): SigningHooks | null {
  const { useSignStatement, useSignForChild, useAskToSign } = hooks;
  return useSignStatement && useSignForChild && useAskToSign
    ? { useSignStatement, useSignForChild, useAskToSign }
    : null;
}

/** The family's hooks, part of the account's (`createAccountHooks`). */
export function familyHooks(
  react: { useQuery: UseQuery; useMutation: UseMutation },
  api: AccountClient,
) {
  const { useQuery, useMutation } = react;
  return {
    /** Your children, yourself as a child, and what waits for an answer. */
    useFamilyView() {
      return useQuery(api.query("me.family.view", {}));
    },
    /** Add a child. What was typed about them is not kept in the app's cache after the call. */
    useAddChild() {
      return useMutation({ ...api.mutation("me.family.add"), gcTime: 0 });
    },
    /** Take a child off your account: at once, or once staff have looked at their plan. */
    useRemoveChild() {
      return useMutation(api.mutation("me.family.remove"));
    },
    /** Give a child an address to sign in with. */
    useGiveSignIn() {
      return useMutation({ ...api.mutation("me.family.signIn"), gcTime: 0 });
    },
    ...signingHooks(react, api),
    /** At 18: whether a parent goes on seeing and booking for you. */
    useKeepParent() {
      return useMutation(api.mutation("me.family.keepParent"));
    },
    /** The plans to choose from when a child is too old for theirs. */
    useTooOldOptions(id: string) {
      return useQuery(api.query("me.family.tooOldOptions", { id }));
    },
    /** Choose what happens to the plan on that birthday. */
    useTooOldAnswer() {
      return useMutation(api.mutation("me.family.tooOldAnswer"));
    },
  };
}

export type FamilyHooks = Pick<AccountHooks, keyof typeof FAMILY_HOOKS_CALL>;

// --- Words ----------------------------------------------------------------------------------------

/** "9 years old". Null when no date of birth is held. */
export function childAge(child: Pick<FamilyChild, "age">): string | null {
  return child.age === null ? null : `${plural(child.age, "year")} old`;
}

/** What a child's plan costs, for whoever pays it: "$18 a week". */
export function childPlanPrice(price: NonNullable<ChildPlan["price"]>): string {
  return rateWords(price.amount, price.currency, {
    interval: price.interval,
    count: price.intervalCount,
  });
}

/** A plan in one line: "Junior, $18 a week". Its price only for whoever pays it. */
export function childPlanWords(plan: ChildPlan): string {
  const price = plan.price ? childPlanPrice(plan.price) : null;
  const state =
    plan.state === "paused"
      ? "paused"
      : plan.endsAt
        ? `ends ${formatDay(plan.endsAt)}`
        : plan.state === "owing"
          ? "payment failed"
          : null;
  return [plan.title, price, state].filter(Boolean).join(", ");
}

/** What a child's row says of what they hold: the plans, or that there is none yet. */
export function childPlansWords(child: Pick<FamilyChild, "plans">): string {
  return child.plans.length ? child.plans.map(childPlanWords).join(" · ") : "No plan yet";
}

/** "Kids Jiu-Jitsu, Thu 4 Feb, 4:00 pm", or null with nothing booked. */
export function childNextWords(child: Pick<FamilyChild, "next">): string | null {
  if (!child.next) return null;
  const { title, startsAt, timeZone } = child.next;
  return `${title}, ${formatDayTime(startsAt, { zone: timeZone, weekday: "short", year: false })}`;
}

/** Who can be booked or paid for: "Me" first, then each child by first name. */
export function whoChoices(
  children: readonly { personId: string; firstName?: string; name: string }[],
): { personId: string | null; name: string }[] {
  return [
    { personId: null, name: "Me" },
    ...children.map((c) => ({ personId: c.personId, name: c.firstName ?? firstWord(c.name) })),
  ];
}

const firstWord = (name: string) => name.trim().split(/\s+/)[0] ?? name;

/** A price a birthday's choice comes at: "$22 a week". */
export function tooOldOptionPrice(option: TooOldOption, currency: string): string {
  return rateWords(option.amount, currency, {
    interval: option.interval,
    count: option.intervalCount,
  });
}

/** What a parent may be to a child, offered to pick from; anything else is typed. */
export const RELATIONSHIPS = ["Mother", "Father", "Guardian"] as const;

// --- Refusals -------------------------------------------------------------------------------------

/** The host's refusal to join or book until a parent or guardian signs. */
export interface SigningRefusal {
  /** Its sentence: "A parent or guardian signs for Leo first." */
  message: string;
  personId: string;
  /** The child is the one asking, so they have a parent emailed; otherwise their parent signs. */
  self: boolean;
  /** The child's first name. */
  name: string;
  state: "needed" | "waiting";
  by: string | null;
}

/** Reads an error from a call that books, buys or subscribes. Null: it is something else. */
export function signingRefusal(error: unknown): SigningRefusal | null {
  const details = hostDetails(error);
  if (details?.rule !== "guardian_signs") return null;
  const message = (error as { message?: unknown }).message;
  return {
    message: typeof message === "string" ? message : "",
    personId: String(details.personId ?? ""),
    self: details.self === true,
    name: typeof details.name === "string" ? details.name : "",
    state: details.state === "waiting" ? "waiting" : "needed",
    by: typeof details.by === "string" ? details.by : null,
  };
}

/** What to say when a family call was refused: the host's sentence, or that it did not go. */
export function familyErrorWords(error: unknown): string {
  const given = (error !== null && typeof error === "object" ? error : {}) as {
    code?: unknown;
    message?: unknown;
    name?: unknown;
  };
  if (
    typeof given.message === "string" &&
    given.message &&
    ["invalid_input", "forbidden", "conflict", "rate_limited", "not_found"].includes(
      String(given.code),
    )
  ) {
    return given.message;
  }
  return "That did not go through. Check your connection and try again.";
}
