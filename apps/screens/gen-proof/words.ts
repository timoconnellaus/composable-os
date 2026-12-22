// The proof's words: the design's sample text for each key (written by design/tools/gen/proof.mjs).
// Words with data in them name each value {name}, filled from the values given (stage 94's t(key, params)).
const WORDS: Record<string, string> = {};

export function t(key: string, values?: Record<string, string | number>): string {
  const words = WORDS[key] ?? key;
  if (!values) return words;
  return words.replace(/\{([A-Za-z_]\w*)\}/g, (said, name: string) =>
    name in values ? String(values[name]) : said,
  );
}
