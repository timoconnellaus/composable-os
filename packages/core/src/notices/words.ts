// What a notice says (stage 188, ADR 2480): staff's own words with their details filled, and for a
// new price the facts, which are the host's and cannot be edited out. The email, the app, the
// alert, the text and the member's page all say the same lines.
import { TEXT_MAX_SEGMENTS, textSegments } from "@composable-os/sdk";
import { formatDay, formatMinor } from "@composable-os/sdk/display";
import { fillText } from "../texts/send.ts";
import type { RiseFacts } from "./rise.ts";

/** The details staff may put in a notice, written `{first name}`. */
export const NOTICE_DETAILS = ["first name", "business name", "starts on"] as const;

export interface NoticeFor {
  firstName: string;
  /** The child it is about, when a parent reads it. */
  child: string | null;
  business: string;
  zone: string;
  /** When it is read, and the business's date then. */
  now: string;
  today: string;
  /** YYYY-MM-DD, or null. */
  startsOn: string | null;
}

/** A calendar day in words: "Thu 4 Mar". Midday, so no zone moves it. */
export const dayWords = (date: string) =>
  formatDay(`${date}T12:00:00.000Z`, { zone: "UTC", weekday: "short", year: false });

export function fillNotice(words: string, to: NoticeFor): string {
  const values: Record<string, string> = {
    "first name": to.firstName || "there",
    "business name": to.business,
    "starts on": to.startsOn ? dayWords(to.startsOn) : "",
  };
  return words.replace(/\{([a-z ]{1,40})\}/g, (whole, key: string) => values[key.trim()] ?? whole);
}

const EVERY = {
  week: ["a week", "weeks"],
  month: ["a month", "months"],
  year: ["a year", "years"],
};
const every = ({ interval, count }: RiseFacts["every"]) =>
  count === 1 ? EVERY[interval][0] : `every ${count} ${EVERY[interval][1]}`;

/**
 * What a new price means for one person, a sentence each. The day they can leave by is not said once
 * it has come, and after the first payment it is what happened.
 */
export function priceLines(
  facts: RiseFacts,
  to: Pick<NoticeFor, "child" | "zone" | "now" | "today">,
): string[] {
  const whose = to.child ? `${to.child}'s` : "Your";
  const day = formatDay(facts.on, { zone: to.zone, weekday: "short", year: false });
  const money = (amount: number) => formatMinor(amount, facts.currency);
  const change = `from ${money(facts.from)} to ${money(facts.to)} ${every(facts.every)} on ${day}.`;
  if (facts.on <= to.now) return [`${whose} ${facts.plan} price went ${change}`];
  return [
    `${whose} ${facts.plan} price goes ${change}`,
    "That is the first payment at the new price.",
    ...(to.today < facts.leaveBefore
      ? [`You can leave before ${dayWords(facts.leaveBefore)} with no fee.`]
      : []),
  ];
}

export interface NoticeSaid {
  title: string;
  words: string;
  lines: string[];
}

export function noticeSaid(
  notice: { title: string; words: string },
  facts: RiseFacts | null,
  to: NoticeFor,
): NoticeSaid {
  return {
    title: fillNotice(notice.title, to),
    words: fillNotice(notice.words, to).trim(),
    lines: facts ? priceLines(facts, to) : [],
  };
}

export function noticeEmail(said: NoticeSaid, to: NoticeFor, price: boolean) {
  return {
    subject: said.title,
    text: [
      to.firstName && !/^(hi|hello|dear)\b/i.test(said.words) ? `Hi ${to.firstName},` : "",
      said.words,
      said.lines.join(" "),
      price ? "To change your plan or cancel, sign in to your account." : "",
      to.business,
    ]
      .filter(Boolean)
      .join("\n\n"),
  };
}

const cut = (text: string, most: number) =>
  text.length <= most ? text : `${text.slice(0, most - 1).trimEnd()}…`;

/** Within what a phone shows: 60 letters and 140 (ADR 2080). */
export const noticeAlert = (said: NoticeSaid) => ({
  title: cut(said.title, 60),
  body: cut((said.lines[0] ?? said.words).replace(/\s+/g, " "), 140),
});

/**
 * The text, two at most: the words when they fit, else where to read them. For a new price the
 * shortest still has its amounts, its day and the day to leave by.
 */
export function noticeText(said: NoticeSaid, to: NoticeFor): { text: string; segments: number } {
  const start = `${to.business}: ${said.title}.`;
  const all = [
    `${start} ${(said.lines.length ? said.lines : [said.words]).join(" ")}`,
    ...(said.lines[0]
      ? [to.business, cut(to.business, 20)].map((from) =>
          [`${from}:`, said.lines[0], said.lines[2]].filter(Boolean).join(" "),
        )
      : [`${start} Read it in your account.`]),
  ].map((words) => fillText(words.replace(/\s+/g, " "), {}).text);
  const text =
    all.find((t) => textSegments(t).segments <= TEXT_MAX_SEGMENTS) ?? (all.at(-1) as string);
  return { text, segments: textSegments(text).segments };
}
