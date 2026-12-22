// What an approver reads of a payments action (ADR 0111): the gatekeeper's own sentence, and one
// field per value the action sends, which approval surfaces show literally. A short value goes on
// one line (`inline`); one a line cannot show exactly (line breaks, runs of spaces, too long)
// becomes `text`, and one with control or invisible characters becomes a `json` string, so the
// approver always sees exactly what is sent. Payments' values are short (ids, amounts, a reason),
// so nothing is cut. Written for the connections process (stage 73 step 4) after the vendored
// kit's ActionDescriptionBuilder, which the payments Worker used.

export type ActionField =
  | { label: string; kind: "inline"; value: string }
  | { label: string; kind: "text"; value: string }
  | { label: string; kind: "json"; value: string };

export interface RenderedDescription {
  description: string;
  fields?: ActionField[];
  descriptionIsComplete?: true;
}

/** Longest value shown inline, in characters. */
const MAX_INLINE_TEXT = 120;
/** Longest action title, in characters. */
const MAX_TITLE_LENGTH = 200;

// C0 and C1 controls but tab and line feed, and the default-ignorable code points (zero-width
// spaces, joiners, bidirectional controls): characters a surface shows as nothing.
const INVISIBLE_CLASS =
  "[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F-\\u009F\\p{Default_Ignorable_Code_Point}]";
const INVISIBLE = new RegExp(INVISIBLE_CLASS, "u");
const INVISIBLE_GLOBAL = new RegExp(INVISIBLE_CLASS, "gu");

function fitsInline(value: string): boolean {
  return value.length <= MAX_INLINE_TEXT && !/[\r\n\t]| {2}/.test(value) && value.trim() === value;
}

function jsonText(value: unknown): string {
  return (JSON.stringify(value, null, 2) ?? "null").replace(INVISIBLE_GLOBAL, (c) =>
    Array.from(
      { length: c.length },
      (_, i) => `\\u${c.charCodeAt(i).toString(16).padStart(4, "0")}`,
    ).join(""),
  );
}

export class DescriptionBuilder {
  readonly #prose: string[] = [];
  readonly #fields: ActionField[] = [];

  constructor(intro?: string) {
    if (intro !== undefined) this.#prose.push(intro);
  }

  /** The gatekeeper's own words. */
  prose(markdown: string): this {
    this.#prose.push(markdown);
    return this;
  }

  /** A short value: an id, an amount. */
  inline(label: string, value: string): this {
    if (INVISIBLE.test(value) || value.includes("\r")) return this.json(label, value);
    if (!fitsInline(value)) return this.verbatim(label, value);
    this.#fields.push({ label, kind: "inline", value });
    return this;
  }

  /** Text the approver reads in full, line breaks included. */
  verbatim(label: string, text: string): this {
    if (INVISIBLE.test(text) || text.includes("\r")) return this.json(label, text);
    this.#fields.push({ label, kind: "text", value: text });
    return this;
  }

  /** A value as JSON, every invisible character escaped. */
  json(label: string, value: unknown): this {
    this.#fields.push({ label, kind: "json", value: jsonText(value) });
    return this;
  }

  /**
   * Several values under one label (an entry's lines), one on each line. An item with a line break
   * or an invisible character would not show exactly, so such a list is shown as JSON.
   */
  list(label: string, items: readonly string[]): this {
    if (items.some((item) => /[\r\n]/.test(item) || INVISIBLE.test(item))) {
      return this.json(label, items);
    }
    this.#fields.push({ label, kind: "text", value: items.join("\n") });
    return this;
  }

  finish(): RenderedDescription {
    return {
      description: this.#prose.join("\n\n"),
      ...(this.#fields.length ? { fields: [...this.#fields] } : {}),
      descriptionIsComplete: true,
    };
  }
}

export function buildDescription(intro?: string): DescriptionBuilder {
  return new DescriptionBuilder(intro);
}

/** Flattens text onto one line and caps it, for an action's title. */
export function sanitizeTitle(text: string, max = MAX_TITLE_LENGTH): string {
  return text.replace(/[\r\n]+/g, " ").slice(0, max);
}
