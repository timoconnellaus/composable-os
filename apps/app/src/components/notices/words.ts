// How a notice to members reads to staff (stage 188): what each kind is called, the words it
// starts from, and why somebody is told later or not at all. The facts are the host's
// (`notice.check`, `notice.get`).
import { formatDay, plural, say } from "@composable-os/client";
import type { CoreInput, CoreOutput } from "@composable-os/core";
import { formatMoney, paidEvery } from "#/lib/money";

export type Notice = CoreOutput<"notice.list">["items"][number];
export type NoticeDetail = CoreOutput<"notice.get">;
export type NoticePerson = NoticeDetail["people"][number];
export type NoticeOptions = CoreOutput<"notice.options">;
export type NoticePrice = NoticeOptions["prices"][number];
export type NoticeRule = NoticeOptions["rules"][number];
export type NoticeDraft = CoreInput<"notice.check">;
export type NoticeChecked = CoreOutput<"notice.check">;
export type What = Notice["what"];
export type Channel = Notice["channels"][number];

export const WHAT: { value: What; label: string }[] = [
  { value: "price", label: "A price" },
  { value: "hours", label: "Opening hours" },
  { value: "rules", label: "The rules" },
  { value: "class", label: "A class" },
  { value: "other", label: "Something else" },
];

export const CHANNELS: { value: Channel; label: string }[] = [
  { value: "app", label: "The app" },
  { value: "email", label: "Email" },
  { value: "text", label: "Text" },
];

/** A calendar day the host names (YYYY-MM-DD): "Thu 4 Mar". */
export const dayWords = (date: string) =>
  formatDay(`${date}T12:00:00.000Z`, { zone: "UTC", weekday: "short", year: false });

/** "2 hours", "90 minutes", "7 days". */
export function ruleWords(rule: Pick<NoticeRule, "as">, value: number): string {
  if (rule.as === "days") return plural(value, "day");
  return value >= 60 && value % 60 === 0 ? plural(value / 60, "hour") : plural(value, "minute");
}

export const priceKey = (p: Pick<NoticePrice, "price" | "location">) =>
  `${p.price}@${p.location ?? ""}`;

/** "Unlimited, $62.00 every 2 weeks", and where, when a location has its own. */
export function priceLabel(p: NoticePrice, locations: NoticeOptions["locations"]): string {
  const where = locations.find((l) => l.id === p.location)?.name;
  const words = `${p.plan}, ${formatMoney(p.amount, p.currency)} ${paidEvery(p.every.interval, p.every.count)}`;
  return where ? `${words} at ${where}` : words;
}

/** The words each kind starts from; staff change them. `{…}` is filled for each person. */
export function startWords(
  what: What,
  about: {
    rule: { name: string; now: string } | null;
    class: { title: string; when: string } | null;
  },
): { title: string; words: string } {
  switch (what) {
    case "price":
      return {
        title: "Your price is changing",
        words: "Our prices are changing, and we want you to know well before yours does.",
      };
    case "hours":
      return {
        title: "New opening hours",
        words:
          "Our opening hours change from {starts on}. You'll find the new hours in the app and on our website.",
      };
    case "rules":
      return about.rule
        ? {
            title: "A booking rule is changing",
            words: `From {starts on}, the ${about.rule.name} is ${about.rule.now}. Anything you book before then keeps the rule it has now.`,
          }
        : { title: "Our rules are changing", words: "One of our rules changes from {starts on}." };
    case "class":
      return about.class
        ? {
            title: "A change to your class",
            words: `There's a change to ${about.class.title} on ${about.class.when}.`,
          }
        : { title: "A change to your class", words: "There's a change to your class." };
    default:
      return { title: "", words: "" };
  }
}

const REASONS: Record<NonNullable<NoticePerson["reason"]>, string> = {
  contract: "In a contract",
  changing: "Another change to their plan is under way",
  paused: "Their plan is paused",
  suspended: "Their payments are stopped for now",
  not_started: "Their plan hasn't started yet",
  leaving: "They're leaving",
  own_price: "They pay a price of their own",
  joined_lately: "They joined lately",
  no_one: "Nobody pays for it",
  child: "A child pays for it, so they keep their price",
  no_parent: "A child with no parent or guardian on file",
  no_way: "No message reached them",
  alert_only: "They only got an alert, so their price stays until they open it",
  late: "The message went too late for the full notice, so their price stays",
  changed_since: "Their plan changed before the message went",
  kept: "You let them keep their price",
};
export const reasonWords = (reason: NoticePerson["reason"]) => (reason ? REASONS[reason] : null);

/** "188 people". */
export const peopleWords = (n: number) => plural(n, "person", "people");

/** What the page is called: "Tell members". */
export const tellTitle = () => say("Tell {term:customers}");

/** "Sent Thu 4 Feb by the app and email". */
export function sentWords(
  notice: Pick<Notice, "state" | "sendAt" | "sentAt" | "channels">,
  zone: string | null,
) {
  const ways = notice.channels
    .map((c) => (c === "app" ? "the app" : c))
    .join(", ")
    .replace(/, ([^,]*)$/, " and $1");
  const day = (iso: string) =>
    formatDay(iso, { ...(zone ? { zone } : {}), weekday: "short", year: false });
  if (notice.state === "stopped") return "Stopped before it was sent";
  if (notice.state === "scheduled") return `Goes out ${day(notice.sendAt)} by ${ways}`;
  return `Sent ${day(notice.sentAt ?? notice.sendAt)} by ${ways}`;
}
