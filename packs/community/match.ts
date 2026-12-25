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

/** A word as a pattern: each letter once or more, and its plural. */
function patternOf(word: string): RegExp {
  const letters = [...word].map((letter) => `${letter.replace(/[^\p{L}\p{N}]/u, "\\$&")}+`);
  return new RegExp(`^${letters.join("")}(e*s+)?$`, "u");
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
  const words = wordsOf(text);
  const free = new Set(allowed.map((entry) => wordsOf(entry).join(" ")));
  for (const entry of blocked) {
    const parts = wordsOf(entry);
    if (!parts.length || free.has(parts.join(" "))) continue;
    const patterns = parts.map(patternOf);
    for (let i = 0; i + patterns.length <= words.length; i++) {
      if (patterns.every((pattern, j) => pattern.test(words[i + j] as string))) return entry;
    }
  }
  return null;
}
