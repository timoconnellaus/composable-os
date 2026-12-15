// Sentences out of streamed text, each flushed to speech on its own. Ported from the Agents SDK's
// `SentenceChunker` (cloudflare/agents, agents@0.33.0, MIT; UPSTREAMS.md) when the SDK was removed
// (stage 72 step 6): a sentence ends at ". ", "! " or "? " once it has ten characters, so "Dr." or
// "3.14" does not split.

const TERMINATORS = new Set([".", "!", "?"]);
const MIN_SENTENCE_LENGTH = 10;

export class SentenceChunker {
  #buffer = "";

  /** Adds streamed text; returns the sentences it completed. */
  add(text: string): string[] {
    this.#buffer += text;
    const sentences: string[] = [];
    for (;;) {
      const boundary = this.#boundary();
      if (boundary === -1) break;
      const sentence = this.#buffer.slice(0, boundary + 1).trim();
      this.#buffer = this.#buffer.slice(boundary + 1).trimStart();
      if (sentence) sentences.push(sentence);
    }
    return sentences;
  }

  /** What is left, at the end of the stream. */
  flush(): string[] {
    const rest = this.#buffer.trim();
    this.#buffer = "";
    return rest ? [rest] : [];
  }

  #boundary(): number {
    for (let i = 0; i < this.#buffer.length; i++) {
      if (!TERMINATORS.has(this.#buffer[i] ?? "")) continue;
      const next = this.#buffer[i + 1];
      if (next === undefined) continue;
      if (
        (next === " " || next === "\n") &&
        this.#buffer.slice(0, i + 1).trim().length >= MIN_SENTENCE_LENGTH
      ) {
        return i;
      }
    }
    return -1;
  }
}
