#!/usr/bin/env node
// Fails when a screen writes a date, a time or an amount of money another way than the house does
// (docs/ui-rules.md, U34.1: "dates and states in words, never raw field values"; the display
// helpers in packages/sdk/src/display.ts, which every screen's code uses: `3 Dec 2026`,
// `6:00 am`, `$99.00`). A design that writes them another way is built that way.
//
// - A date as a field holds it: "2026-02-23", or "23/02/2026". A day is "Mon 23 Feb" or
//   "23 Feb 2026", day before month, so "Feb 23" fails too.
// - A clock time on 24 hours: "14:15" or "09:00", where the house writes "2:15 pm". A phone's
//   status bar clock ("9:41") and a length of time ("rest 2:30") are not times of day, and an hour
//   under 13 without a leading nought reads as either, so only an hour of 13 to 23, or one written
//   with a nought, fails.
// - One amount of money written two ways in a product: "$65" in one place and "$65.00" in
//   another. An amount quoted, approved, invoiced, owed or paid has its cents (design/README.md,
//   Rules). These pass: a price for a period ("$65 a week") beside the amount charged ("$65.00");
//   a limit a person set, written as the round figure ("Limit $500", "over the $500 limit"), and
//   an input or a choice that holds one; the spending-limit card, whose three figures are written
//   alike. A limit written with cents where the product writes it round fails.
//
// It reads each file's document.json, so it needs no FigCraft and runs in `pnpm lint`:
// `node design/tools/words.mjs [file ...]` (default: the library and each product's file). Only
// the words a person sees count: hidden layers and the Cover and Components pages are skipped.
import { counted, filesFrom, load, report } from "./doc.mjs";

const MONTH = "(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*";
const DATES = [
  { test: /\b\d{4}-\d{2}-\d{2}\b/g, why: "a date as a field holds it" },
  { test: /\b\d{1,2}\/\d{1,2}\/(?:\d{2}|\d{4})\b/g, why: "a date in numbers" },
  {
    test: new RegExp(`(?<![\\d] )\\b${MONTH}\\.? \\d{1,2}(?![\\d:]| ?(?:am|pm|kg|%))\\b`, "g"),
    why: "month before day",
  },
];
const CLOCK = /\b([01]?\d|2[0-3]):([0-5]\d)\b(?!\s?(?:am|pm))/gi;
const MONEY = /(?<![\w$])\$(\d{1,3}(?:,\d{3})+|\d+)(\.\d{2})?(?![\d.,]*\d)/g;
const PER_PERIOD =
  /^\s*(?:a|per|\/|each)\s?(?:week|wk|fortnight|month|year|class|session|visit)\b/i;
const LIMIT_WORDS = /\b(?:limit|exceed|within)\b/i;
/** Parts whose figures are written as the card sets them, each with why. */
const SET_PARTS = new Set([
  // The spending-limit card writes its three figures alike (design/README.md, Rules).
  "SpendingLimit",
]);
/** Parts that hold a limit a person set. */
const LIMIT_PARTS = new Set([
  // An input or a choice holds the figure the person typed or picked.
  "Input",
  "SelectTrigger",
]);
const STATUS_BAR = /StatusBar/;

function lint(file) {
  const design = load(file);
  const problems = [];
  const amounts = [];
  for (const screen of design.screens({ skipPages: ["Cover", "Components"] })) {
    if (screen.node.type !== "frame") continue;
    const where = `${design.label}, page "${screen.page}", "${screen.name}"`;
    for (const { id, words } of design.textsIn(screen.id)) {
      const part = design.partAround(id) ?? "";
      for (const { test, why } of DATES)
        for (const match of words.matchAll(test)) problems.push(`${where}: "${match[0]}" (${why})`);
      if (!STATUS_BAR.test(part))
        for (const match of words.matchAll(CLOCK)) {
          const hour = match[1];
          if (Number(hour) >= 13 || /^0\d$/.test(hour))
            problems.push(
              `${where}: "${match[0]}" (a time on 24 hours; the house writes "2:15 pm")`,
            );
        }
      // A label beside the amount ("Spending limit" over "$300") says what it is too.
      const siblings = (design.nodes[design.nodes[id].parent]?.children ?? [])
        .filter((sibling) => sibling !== id && design.isText(sibling))
        .map((sibling) => design.words(sibling) ?? "")
        .join(" ");
      for (const match of words.matchAll(MONEY)) {
        const before = words.slice(0, match.index);
        const after = words.slice(match.index + match[0].length);
        const near = `${before.slice(-24)} ${after.slice(0, 24)} ${siblings}`;
        amounts.push({
          value: Number(match[1].replace(/,/g, "")),
          cents: match[2] != null,
          whole: match[2] == null || match[2] === ".00",
          text: match[0],
          where,
          period: PER_PERIOD.test(after),
          limit: LIMIT_WORDS.test(near) || /\bover \$$/.test(before) || LIMIT_PARTS.has(part),
          set: SET_PARTS.has(part),
          words: words.replace(/\s+/g, " ").slice(0, 70),
        });
      }
    }
  }
  // One amount written two ways.
  const byValue = new Map();
  for (const amount of amounts) {
    if (!amount.whole || amount.set) continue;
    byValue.set(amount.value, [...(byValue.get(amount.value) ?? []), amount]);
  }
  for (const [value, uses] of byValue) {
    const round = uses.filter((use) => !use.cents);
    const cents = uses.filter((use) => use.cents);
    if (round.length === 0 || cents.length === 0) continue;
    const isLimit = uses.some((use) => use.limit && !use.cents);
    const wrong = isLimit
      ? cents.filter((use) => use.limit)
      : round.filter((use) => !use.period && !use.limit);
    const other = isLimit
      ? "the limit is written round elsewhere"
      : `written "$${value.toLocaleString("en-AU")}.00" elsewhere`;
    for (const use of wrong)
      problems.push(`${use.where}: "${use.text}" in "${use.words}" (${other})`);
  }
  return counted(problems);
}

const files = filesFrom(process.argv.slice(2));
report(files.flatMap(lint), {
  what: (n) =>
    `date${n === 1 ? "" : "s"}, time${n === 1 ? "" : "s"} or amount${n === 1 ? "" : "s"} written another way than the house`,
  fix: 'write days as "Mon 23 Feb" or "23 Feb 2026", times as "2:15 pm", and amounts charged with their cents ("$65.00").',
  clean: `Dates, times and money read one way in ${files.length} file${files.length === 1 ? "" : "s"}.`,
});
