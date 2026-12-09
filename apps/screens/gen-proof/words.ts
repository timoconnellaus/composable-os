// The proof's words: the design's sample text for each key (written by design/tools/gen/proof.mjs).
const WORDS: Record<string, string> = {};

export function t(key: string): string {
  return WORDS[key] ?? key;
}
