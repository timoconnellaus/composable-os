// What an approver reads of an email before it goes (ADR 0111): the gatekeeper's own sentence, and
// one field per value the send carries, which approval surfaces show literally: the addresses one
// per row, the subject on one line, the bodies in full. A value a line cannot show exactly becomes
// `text`, and one with control or invisible characters a `json` string, so the approver always
// sees exactly what is sent. Written for the connections process (stage 73 step 6) after the
// vendored kit's ActionDescriptionBuilder, which the email-send Worker used. A description is one
// row in the client's schema, not a Durable Object value, so nothing is cut.

export type ActionField =
  | { label: string; kind: "inline"; value: string }
  | { label: string; kind: "text"; value: string; syntax?: "html" }
  | { label: string; kind: "json"; value: string }
  | { label: string; kind: "list"; items: string[] };

export interface RenderedDescription {
  description: string;
  fields?: ActionField[];
  descriptionIsComplete?: true;
}

const MAX_INLINE_TEXT = 120;
const MAX_TITLE_LENGTH = 200;

// C0 and C1 controls but tab and line feed, and the default-ignorable code points.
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

/** A CRLF line break is shown exactly; a lone carriage return is not. */
function inexact(text: string): boolean {
  return text.includes("\r") && /\r(?!\n)|(?<!\r)\n/.test(text);
}

export class DescriptionBuilder {
  readonly #prose: string[] = [];
  readonly #fields: ActionField[] = [];

  constructor(intro?: string) {
    if (intro !== undefined) this.#prose.push(intro);
  }

  prose(markdown: string): this {
    this.#prose.push(markdown);
    return this;
  }

  /** A short value: an address, a subject. */
  inline(label: string, value: string): this {
    if (INVISIBLE.test(value) || value.includes("\r")) return this.json(label, value);
    if (!fitsInline(value)) return this.verbatim(label, value);
    this.#fields.push({ label, kind: "inline", value });
    return this;
  }

  /** Text the approver reads in full, line breaks included. */
  verbatim(label: string, text: string, syntax?: "html"): this {
    if (INVISIBLE.test(text) || inexact(text)) return this.json(label, text);
    this.#fields.push({ label, kind: "text", value: text, ...(syntax ? { syntax } : {}) });
    return this;
  }

  /** Short values, one per row; a list one cannot show exactly is shown as JSON. */
  list(label: string, items: readonly string[]): this {
    if (items.some((item) => INVISIBLE.test(item) || !fitsInline(item))) {
      return this.json(label, items);
    }
    this.#fields.push({ label, kind: "list", items: [...items] });
    return this;
  }

  json(label: string, value: unknown): this {
    this.#fields.push({ label, kind: "json", value: jsonText(value) });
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
