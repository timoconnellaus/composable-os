// The messages about a warning, written ready for staff to change (stage 180, ADR 2400): what it is
// about, what follows, until when, and how to answer. In plain, fair words, and never the private
// note. For a child, who it goes to is their parent, so it names the child.
import { formatMinor } from "@composable-os/sdk/display";
import { untilDay } from "../person-stops/may.ts";
import type { BookingsChoice } from "./settings.ts";

const ANSWER = "If you see it differently, tell us your side in your account, under Warnings.";

const sentence = (words: string) => (/[.!?]$/.test(words) ? words : `${words}.`);
const join = (parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

/** How long a suspension of `days` is, in words: "2 weeks", "10 days". */
export function howLong(days: number): string {
  const weeks = days % 7 === 0 ? days / 7 : null;
  const [n, unit] = weeks ? [weeks, "week"] : [days, "day"];
  return `${n} ${unit}${n === 1 ? "" : "s"}`;
}

const list = (names: readonly string[]) =>
  names.length < 2 ? names.join() : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

/** "Payments", or which plans' when `others` do something else. */
const paymentsFor = (plans: readonly string[], others: readonly string[]) =>
  others.length ? `Payments for ${list([...new Set(plans)])}` : "Payments";

/** What they may do now that this is over: something else may still stop them. */
export function mayAgain(who: string, may: { book: boolean; comeIn: boolean }): string {
  if (may.book && may.comeIn) return `${who} can book and come in again`;
  if (may.book) return `${who} can book again, but still can't come in, because of another hold`;
  if (may.comeIn) return `${who} can come in again, but still can't book, because of another hold`;
  return `${who} still can't book or come in, because of another hold`;
}

export interface MessageFacts {
  /** The child's first name, when it goes to a parent. */
  child: string | null;
  /** The house rule it is about, in its own words. */
  about: string | null;
  now: string;
  zone: string;
}

const aboutRule = (about: string | null) =>
  about && `This is about our house rule: ${sentence(about.trim())}`;

export function warnMessage(facts: MessageFacts & { next: string | null }): string {
  const who = facts.child ? `This is a warning for ${facts.child}.` : "This is a warning.";
  return join([
    aboutRule(facts.about),
    who,
    facts.next && `If it happens again, ${facts.next}.`,
    ANSWER,
  ]);
}

export function suspendMessage(
  facts: MessageFacts & {
    until: string | null;
    bookings: BookingsChoice;
    count: number;
    /** The plans whose payments stop, and those whose payments go on; both empty: none. */
    payments: { stop: readonly string[]; go: readonly string[] };
    /** Another hold of theirs lasts longer than this one. */
    longer: boolean;
  },
): string {
  const { child, until, count, longer } = facts;
  const { stop, go } = facts.payments;
  const day = until ? untilDay(until, facts.now, facts.zone) : null;
  const who = child ?? "you";
  const had = `the ${count === 1 ? "booking" : `${count} bookings`} ${who} had in that time`;
  return join([
    aboutRule(facts.about),
    day
      ? `${child ? `${child} is` : "You're"} suspended until ${day}, and can't book or come in until then.`
      : `${child ? `${child} is` : "You're"} suspended, and can't book or come in for now.`,
    count > 0 &&
      facts.bookings === "give_back" &&
      `We've cancelled ${had}, and what ${count === 1 ? "it" : "they"} used is given back.`,
    count > 0 &&
      facts.bookings === "lose" &&
      `${had.charAt(0).toUpperCase()}${had.slice(1)} ${count === 1 ? "is" : "are"} lost, and ${count === 1 ? "isn't" : "aren't"} paid back.`,
    stop.length > 0 &&
      `${paymentsFor(stop, go)} stop${longer ? "" : day ? " until then" : " too"}.`,
    go.length > 0 && `${paymentsFor(go, stop)} keep going.`,
    day && !longer && "Everything comes back by itself.",
    ANSWER,
  ]);
}

export function endMessage(
  facts: MessageFacts & {
    /** When it ends; null: today. */
    from: string | null;
    count: number;
    barred: boolean;
    member: boolean;
  },
): string {
  const { child, count } = facts;
  const day = facts.from ? `on ${untilDay(facts.from, facts.now, facts.zone)}` : "today";
  return join([
    aboutRule(facts.about),
    facts.member
      ? `We're ending ${child ? `${child}'s` : "your"} membership ${day}, and no more payments are taken after that.`
      : `${child ?? "You"} can't book or come in from ${facts.from ? untilDay(facts.from, facts.now, facts.zone) : "today"}.`,
    count > 0 && `Bookings after that are cancelled.`,
    facts.barred && `${child ?? "You"} can't join again unless we say so.`,
    ANSWER,
  ]);
}

export function feeMessage(
  facts: MessageFacts & { name: string; amount: number; currency: string; ordered: boolean },
): string {
  const amount = formatMinor(facts.amount, facts.currency);
  return join([
    `We've added a fee of ${amount}${facts.child ? ` for ${facts.child}` : ""}: ${sentence(facts.name)}`,
    facts.ordered
      ? "You can pay it in your account."
      : "It's added to your next payment, and you can see it in your account.",
    ANSWER,
  ]);
}

export function takenBackMessage(
  facts: Pick<MessageFacts, "child"> & {
    does: "warn" | "suspend" | "end" | "fee";
    bookings: boolean;
    /** The fee comes off; false: it was already on a payment or an order. */
    feeOff: boolean;
    /** The plans whose payments start again. */
    starts: readonly string[];
    may: { book: boolean; comeIn: boolean };
    /** An ending: the plans that have ended all the same, and whether that is all they had. */
    ended: readonly string[];
    all: boolean;
  },
): string {
  const { child, does, ended, all } = facts;
  const whose = child ? `${child}'s` : "your";
  const who = child ?? "you";
  const Who = child ?? "You";
  const again = `${mayAgain(Who, facts.may)}.`;
  return join([
    does === "warn" && `We've taken back ${whose} warning. It no longer counts.`,
    does === "fee" &&
      (facts.feeOff ? "We've taken back the fee. You don't pay it." : "We've taken back the fee."),
    does === "suspend" && `We've taken back ${whose} suspension. ${again}`,
    facts.starts.length > 0 && "Payments start again.",
    does === "end" &&
      ended.length === 0 &&
      `We've changed our mind about ending ${whose} membership. ${again}`,
    does === "end" &&
      ended.length > 0 &&
      (all
        ? `We've taken back our decision to end ${whose} membership, but it has already ended. ` +
          (facts.may.book
            ? `${Who} can join again whenever ${child ? "they" : "you"} like.`
            : again)
        : `We've taken back our decision to end ${whose} membership. ${list([...new Set(ended)])} ` +
          `${ended.length === 1 ? "has" : "have"} already ended, and the rest carries on. ${again}`),
    facts.bookings &&
      `We're booking ${who} back in where there's still a place. The bookings in your account show which.`,
  ]);
}

/** What an email is called, and how each kind starts in a list. */
export function subjectOf(
  what: "warn" | "suspend" | "end" | "fee" | "answer" | "taken_back",
  child: string | null,
): string {
  const for_ = child ? ` for ${child}` : "";
  switch (what) {
    case "warn":
      return `A warning${for_}`;
    case "suspend":
      return child ? `${child} is suspended` : "You're suspended";
    case "end":
      return child ? `${child}'s membership` : "Your membership";
    case "fee":
      return `A fee was added${for_}`;
    case "answer":
      return `Our answer about the warning${for_}`;
    case "taken_back":
      return `Taken back: the warning${for_}`;
  }
}
