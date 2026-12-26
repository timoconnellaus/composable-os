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
    /** Payments of theirs that stop; `go`: they keep going; `none`: they pay for nothing. */
    payments: "stop" | "go" | "none";
  },
): string {
  const { child, until, count } = facts;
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
    facts.payments === "stop" && `Payments stop${day ? " until then" : " too"}.`,
    facts.payments === "go" && "Payments keep going.",
    day && "Everything comes back by itself.",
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
    /** Payments it stopped start again. */
    paused: boolean;
  },
): string {
  const { child, does } = facts;
  const whose = child ? `${child}'s` : "your";
  const who = child ?? "you";
  const Who = child ?? "You";
  return join([
    does === "warn" && `We've taken back ${whose} warning. It no longer counts.`,
    does === "fee" &&
      (facts.feeOff ? "We've taken back the fee. You don't pay it." : "We've taken back the fee."),
    does === "suspend" &&
      `We've taken back ${whose} suspension. ${Who} can book and come in again${facts.paused ? ", and payments start again" : ""}.`,
    does === "end" &&
      `We've changed our mind about ending ${whose} membership. ${Who} can book and come in again.`,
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
