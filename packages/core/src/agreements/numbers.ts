// Papers that state the business's numbers (stage 179, ADR 2392). A working copy keeps the name of a
// number ({free cancel time}); publishing puts in the words it says then, and those are the words
// people sign, for good. When the setting changes afterwards the paper in force says the old number,
// so staff are told it needs a new version. Nothing rewrites it for them.
import { type CoreDatabase, jsonColumn } from "@composable-os/db";
import {
  fillDocument,
  listWords,
  type SaidNumber,
  statedInDocument,
  statedNames,
} from "@composable-os/sdk";
import type { Kysely } from "kysely";
import { jsonList } from "../records/common.ts";

/** The parts of a paper that may state a number. */
export interface PaperWords {
  title: string;
  body: unknown;
  tickLabel: string | null;
  childTickLabel: string | null;
  questions: unknown;
}

/** A working copy as a version made from it now would hold it. */
export function withNumbers<T extends PaperWords>(paper: T, numbers: readonly SaidNumber[]): T {
  const { title, body, tickLabel, childTickLabel, questions } = paper;
  return {
    ...paper,
    ...fillDocument({ title, body, tickLabel, childTickLabel, questions }, numbers),
  };
}

const wordsOf = ({ title, body, tickLabel, childTickLabel, questions }: PaperWords) => ({
  title,
  body,
  tickLabel,
  childTickLabel,
  questions,
});

/** The names a paper states: `{free cancel time}`. */
export const statedIn = (paper: PaperWords): string[] => statedInDocument(wordsOf(paper));

/** Every text of a paper, in one order whichever way its parts were stored. */
function textsOf(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(textsOf);
  if (!value || typeof value !== "object") return [];
  const parts = value as Record<string, unknown>;
  return Object.keys(parts)
    .sort()
    .flatMap((key) => textsOf(parts[key]));
}

const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Whether a text says these words whole: "24 hours" does not say "4 hours". */
const says = (text: string, words: string) =>
  new RegExp(`(?<![\\p{L}\\p{N}]|\\p{N}[.,])${literal(words)}(?![\\p{L}\\p{N}])`, "u").test(text);

/** What a signed text says where the working copy names a number; null when it is not that text. */
function saidThere(draft: string, signed: string): { name: string; words: string }[] | null {
  const names: string[] = [];
  let pattern = "";
  let from = 0;
  for (const name of draft.matchAll(/\{([^{}]+)\}/g)) {
    pattern += `${literal(draft.slice(from, name.index))}(.+?)`;
    from = name.index + name[0].length;
    names.push(name[1] as string);
  }
  const found = new RegExp(`^${pattern}${literal(draft.slice(from))}$`, "su").exec(signed);
  return found && names.map((name, i) => ({ name, words: found[i + 1] as string }));
}

/**
 * The numbers the newest version says differently from now. Each text of the working copy that
 * names one is held against the same text of the version, so what is compared is what the paper
 * says in that place: neither "24 hours" nor another number of the same paper passes for "4 hours".
 * A text rewritten since is looked for whole instead. Empty when the version is up to date.
 */
export function numbersChanged(
  draft: PaperWords,
  version: PaperWords,
  numbers: readonly SaidNumber[],
): SaidNumber[] {
  if (!statedIn(draft).length) return [];
  const now = new Map(numbers.map((n) => [n.name, n.words]));
  const drafted = textsOf(wordsOf(draft));
  const signed = textsOf(wordsOf(version));
  const behind = new Set<string>();
  drafted.forEach((text, i) => {
    const names = statedNames(text).filter((name) => now.has(name));
    if (!names.length) return;
    const there = drafted.length === signed.length ? saidThere(text, signed[i] as string) : null;
    for (const name of names) {
      const words = now.get(name) as string;
      const same = there
        ? there.every((one) => one.name !== name || one.words === words)
        : signed.some((one) => says(one, words));
      if (!same) behind.add(name);
    }
  });
  return numbers.filter((n) => behind.has(n.name));
}

const parse = (value: unknown) => (value === null ? null : jsonColumn(value as string));

/**
 * What to tell staff after a setting changed: one note for each paper in force that says a number
 * as it was before. A paper already behind on that number was told of then.
 */
export async function papersToRenew(
  db: Kysely<CoreDatabase>,
  before: readonly SaidNumber[],
  now: readonly SaidNumber[],
): Promise<{ id: string; title: string; body: string }[]> {
  const was = new Map(before.map((n) => [n.name, n.words]));
  const changed = now.filter((n) => was.has(n.name) && was.get(n.name) !== n.words);
  if (!changed.length) return [];
  const docs = await db
    .selectFrom("core_agreement_document")
    .selectAll()
    .where("state", "=", "live")
    .where("current_version_id", "is not", null)
    .orderBy("id")
    .limit(500)
    .execute();
  const stating = docs.flatMap((doc) => {
    const draft = {
      title: doc.draft_title,
      body: parse(doc.draft_body),
      tickLabel: doc.draft_tick_label,
      childTickLabel: doc.draft_child_tick_label,
      questions: parse(doc.draft_questions),
    };
    const names = new Set(statedIn(draft));
    return changed.some((n) => names.has(n.name)) ? [{ doc, draft }] : [];
  });
  if (!stating.length) return [];
  const versions = await db
    .selectFrom("core_agreement_version")
    .selectAll()
    .where("id", "in", jsonList(stating.map((s) => s.doc.current_version_id as string)))
    .execute();
  return stating.flatMap(({ doc, draft }) => {
    const v = versions.find((one) => one.id === doc.current_version_id);
    if (!v) return [];
    const behind = numbersChanged(
      draft,
      {
        title: v.title,
        body: parse(v.body),
        tickLabel: v.tick_label,
        childTickLabel: v.child_tick_label,
        questions: parse(v.questions),
      },
      changed,
    );
    if (!behind.length) return [];
    return [
      {
        id: doc.id,
        title: `${v.title} needs a new version`,
        body:
          `${listWords(behind.map((n) => `The ${n.name} is now ${n.words}`))}. ` +
          "What people have signed keeps the words they signed. Publish a new version in " +
          "Settings, Agreements.",
      },
    ];
  });
}
