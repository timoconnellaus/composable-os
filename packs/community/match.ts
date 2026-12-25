// Finds a blocked word in what someone wrote. Words match whole ("grape" is not a match for a
// word inside it), in any case and with or without accents, with letters stretched ("baaad"),
// spaced ("b a d") or swapped for the usual signs ("b@d").

const SIGNS: Readonly<Record<string, string>> = {
  "@": "a",
  "4": "a",
  "3": "e",
  "1": "i",
  "!": "i",
  "0": "o",
  $: "s",
  "5": "s",
  "7": "t",
};

/** Lower case, no accents, no invisible characters. */
const plain = (text: string) =>
  text
    .normalize("NFKD")
    .replace(/[\p{M}\p{Cf}]/gu, "")
    .toLowerCase();

/** The words of a text: signs read as letters inside a word, never a number or a "!" by itself. */
function wordsOf(text: string): string[] {
  const tokens = plain(text)
    .split(/[^\p{L}\p{N}@$!]+/u)
    .map((token) => token.replace(/!+$/, ""))
    .filter(Boolean)
    .map((token) =>
      /\p{L}/u.test(token) ? token.replace(/[@431!0$57]/g, (sign) => SIGNS[sign] ?? sign) : token,
    );
  // Letters spaced out one by one are one word: "b a d" is "bad".
  const out: string[] = [];
  let letters = "";
  const flush = () => {
    if (letters) out.push(letters);
    letters = "";
  };
  for (const token of tokens) {
    if ([...token].length === 1) letters += token;
    else {
      flush();
      out.push(token);
    }
  }
  flush();
  return out;
}

type Run = { letter: string; count: number };

/** A word as its letters and how many times each repeats: "baaad" is b, a three times, d. */
function runsOf(word: string): Run[] {
  const runs: Run[] = [];
  for (const letter of word) {
    const last = runs.at(-1);
    if (last?.letter === letter) last.count++;
    else runs.push({ letter, count: 1 });
  }
  return runs;
}

/**
 * Whether a word said is a blocked one: each letter as often as in it or more, and its plural.
 * Read once from end to end, and never as a pattern: a pattern over a repeated letter ("kkk") can
 * take minutes on a long word that nearly matches, and anyone may send one.
 */
function isWord(said: readonly Run[], blocked: readonly Run[]): boolean {
  if (!blocked.every((run, i) => said[i]?.letter === run.letter && said[i].count >= run.count)) {
    return false;
  }
  const ending = said
    .slice(blocked.length, blocked.length + 3)
    .map((run) => run.letter)
    .join("");
  return ending === "" || ending === "s" || ending === "es";
}

/** A list as a person types it in Settings: words or phrases between commas or on lines. */
export const listOf = (text: string | null | undefined): string[] => [
  ...new Set(
    (text ?? "")
      .split(/[,;\n]+/)
      .map((word) => word.trim())
      .filter(Boolean),
  ),
];

/** The first of `blocked` found in `text`, as it is on the list, or null. */
export function blockedWord(
  text: string,
  blocked: readonly string[],
  allowed: readonly string[] = [],
): string | null {
  const words = wordsOf(text).map(runsOf);
  const free = new Set(allowed.map((entry) => wordsOf(entry).join(" ")));
  for (const entry of blocked) {
    const parts = wordsOf(entry);
    if (!parts.length || free.has(parts.join(" "))) continue;
    const sought = parts.map(runsOf);
    for (let i = 0; i + sought.length <= words.length; i++) {
      if (sought.every((word, j) => isWord(words[i + j] as Run[], word))) return entry;
    }
  }
  return null;
}
