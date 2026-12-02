// Message files and the glossary (stage 86 Part H, ADR 1080 decision 5): the words a person reads
// live in `messages/en.ts` files (one per pack, product, core and the app), and this is the one
// formatter they go through. `@composable-os/sdk/messages`, with no imports, so the host (mail,
// notifications, errors), the app, a pack's `client/` and every block take the same file: the app
// and the blocks reach it through `@composable-os/client`.
//
// A message is a small subset of ICU MessageFormat:
//   {name}                                        a parameter
//   {count, plural, =0 {none} one {# order} other {# orders}}
//   {kind, select, post {Post} other {Collect}}
//   {term:person}   the product's word for a glossary term ("member" in the gym)
//   {term:people}   its other form ("members"): a term's key, or its default other form
//   {Term:person}   either, capitalised ("Member")
// An apostrophe before `{`, `}` or `#` quotes them ('{' is a brace); `''` is one apostrophe; any
// other apostrophe is itself ("don't").

/** A product's words for the terms packs name neutrally: `person: { one: "member", other: "members" }`. */
export type Glossary = Readonly<Record<string, { readonly one: string; readonly other: string }>>;

/**
 * The platform's neutral words (ADR 0980), which a product's glossary overrides term by term. A
 * pack's messages say `{term:person}`; the gym's glossary makes it "member", the CRM's "client".
 */
export const DEFAULT_GLOSSARY: Glossary = {
  person: { one: "person", other: "people" },
  class: { one: "class", other: "classes" },
  coach: { one: "coach", other: "coaches" },
  session: { one: "session", other: "sessions" },
  pass: { one: "pass", other: "passes" },
};

/** The parameters a message may name. */
export type MessageParams = Readonly<Record<string, string | number>>;

/** A message file: flat keys to strings. `export default defineMessages({ ... })`. */
export function defineMessages<const M extends Record<string, string>>(messages: M): M {
  return messages;
}

/**
 * Another language's file for `en`: any of its keys, and no others (an unknown key fails
 * typecheck): `const fr: Translation<typeof en> = { ... }; export default fr;`.
 */
export type Translation<M extends Record<string, string>> = Partial<Record<keyof M, string>>;

export interface FormatOptions {
  /** The product's glossary, merged over `DEFAULT_GLOSSARY`. */
  glossary?: Glossary;
  /** The locale plural rules and `#` numbers follow. Default "en". */
  locale?: string;
}

// --- Parsing ------------------------------------------------------------------------------------

type Part =
  | { kind: "text"; text: string }
  | { kind: "arg"; name: string }
  | { kind: "term"; term: string; capital: boolean }
  | { kind: "hash" }
  | {
      kind: "plural" | "select";
      name: string;
      offset: number;
      cases: ReadonlyMap<string, Part[]>;
    };

/** Thrown for a message that does not parse; `formatMessage` returns such a template as written. */
export class MessageSyntaxError extends Error {
  readonly template: string;
  constructor(message: string, template: string) {
    super(`${message} in message "${template}"`);
    this.name = "MessageSyntaxError";
    this.template = template;
  }
}

const parsed = new Map<string, Part[]>();

/** The parts of a template, parsed once. Throws `MessageSyntaxError` on a malformed one. */
export function parseMessage(template: string): Part[] {
  let parts = parsed.get(template);
  if (!parts) {
    const parser = new Parser(template);
    parts = parser.parts(false, false);
    if (parser.pos < template.length) parser.fail("Unexpected '}'");
    parsed.set(template, parts);
  }
  return parts;
}

// Written without parameter properties, so a script runs this file as it is (Node strips the
// types: scripts/check-glossary.mjs reads messages with it).
class Parser {
  pos = 0;
  readonly src: string;
  constructor(src: string) {
    this.src = src;
  }

  fail(message: string): never {
    throw new MessageSyntaxError(`${message} at ${this.pos}`, this.src);
  }

  /** Parts until the end, or (`nested`) until the `}` closing a case, which it leaves. */
  parts(nested: boolean, inPlural: boolean): Part[] {
    const out: Part[] = [];
    let text = "";
    const flush = () => {
      if (text) out.push({ kind: "text", text });
      text = "";
    };
    while (this.pos < this.src.length) {
      const ch = this.src[this.pos] as string;
      if (ch === "'") {
        const next = this.src[this.pos + 1];
        if (next === "'") {
          text += "'";
          this.pos += 2;
        } else if (next === "{" || next === "}" || (inPlural && next === "#")) {
          // Quoted until the next lone apostrophe (or the end).
          this.pos += 1;
          while (this.pos < this.src.length) {
            const q = this.src[this.pos] as string;
            if (q === "'") {
              if (this.src[this.pos + 1] === "'") {
                text += "'";
                this.pos += 2;
                continue;
              }
              this.pos += 1;
              break;
            }
            text += q;
            this.pos += 1;
          }
        } else {
          text += "'";
          this.pos += 1;
        }
      } else if (ch === "{") {
        flush();
        out.push(this.argument());
      } else if (ch === "}") {
        if (nested) break;
        this.fail("Unexpected '}'");
      } else if (ch === "#" && inPlural) {
        flush();
        out.push({ kind: "hash" });
        this.pos += 1;
      } else {
        text += ch;
        this.pos += 1;
      }
    }
    flush();
    return out;
  }

  space() {
    while (this.pos < this.src.length && /\s/.test(this.src[this.pos] as string)) this.pos += 1;
  }

  word(): string {
    this.space();
    const start = this.pos;
    while (this.pos < this.src.length && /[^\s{},]/.test(this.src[this.pos] as string))
      this.pos += 1;
    return this.src.slice(start, this.pos);
  }

  expect(ch: string) {
    this.space();
    if (this.src[this.pos] !== ch) this.fail(`Expected '${ch}'`);
    this.pos += 1;
  }

  argument(): Part {
    this.pos += 1; // {
    const name = this.word();
    if (!name) this.fail("Expected an argument name");
    this.space();
    if (this.src[this.pos] === "}") {
      this.pos += 1;
      const term = /^(term|Term):(.+)$/.exec(name);
      if (term) return { kind: "term", term: term[2] as string, capital: term[1] === "Term" };
      return { kind: "arg", name };
    }
    this.expect(",");
    const type = this.word();
    if (type !== "plural" && type !== "select") this.fail(`Unknown argument type '${type}'`);
    this.expect(",");
    let offset = 0;
    const cases = new Map<string, Part[]>();
    for (;;) {
      this.space();
      if (this.src[this.pos] === "}") {
        this.pos += 1;
        break;
      }
      const key = this.word();
      if (!key) this.fail("Expected a case");
      if (type === "plural" && key.startsWith("offset:")) {
        offset = Number(key.slice("offset:".length));
        if (!Number.isFinite(offset)) this.fail("Bad offset");
        continue;
      }
      this.expect("{");
      const body = this.parts(true, type === "plural");
      if (this.src[this.pos] !== "}") this.fail("Expected '}'");
      this.pos += 1;
      cases.set(key, body);
    }
    if (!cases.has("other")) this.fail(`A ${type} needs an 'other' case`);
    return { kind: type, name, offset, cases };
  }
}

// --- Formatting ---------------------------------------------------------------------------------

const pluralRules = new Map<string, Intl.PluralRules>();
const numberFormats = new Map<string, Intl.NumberFormat>();

function rulesFor(locale: string): Intl.PluralRules {
  let rules = pluralRules.get(locale);
  if (!rules) {
    rules = new Intl.PluralRules(locale);
    pluralRules.set(locale, rules);
  }
  return rules;
}

function numberFor(locale: string): Intl.NumberFormat {
  let format = numberFormats.get(locale);
  if (!format) {
    format = new Intl.NumberFormat(locale);
    numberFormats.set(locale, format);
  }
  return format;
}

const capitalise = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/**
 * The word a glossary term names: `person` → its one form, `people` (the term's default other
 * form, or the product's own) → its other form. A term no glossary holds is written as it is.
 */
export function glossaryWord(term: string, glossary?: Glossary): string {
  const merged = glossary ? { ...DEFAULT_GLOSSARY, ...glossary } : DEFAULT_GLOSSARY;
  const one = merged[term];
  if (one) return one.one;
  for (const [key, forms] of Object.entries(merged)) {
    if (DEFAULT_GLOSSARY[key]?.other === term || forms.other === term) return forms.other;
  }
  return term;
}

function render(
  parts: readonly Part[],
  params: MessageParams,
  options: FormatOptions,
  hash: number | null,
): string {
  const locale = options.locale ?? "en";
  let out = "";
  for (const part of parts) {
    switch (part.kind) {
      case "text":
        out += part.text;
        break;
      case "arg": {
        const value = params[part.name];
        out += value === undefined ? `{${part.name}}` : String(value);
        break;
      }
      case "term": {
        const word = glossaryWord(part.term, options.glossary);
        out += part.capital ? capitalise(word) : word;
        break;
      }
      case "hash":
        out += hash === null ? "#" : numberFor(locale).format(hash);
        break;
      case "plural": {
        const raw = Number(params[part.name]);
        const n = Number.isFinite(raw) ? raw : 0;
        const exact = part.cases.get(`=${n}`);
        const shown = n - part.offset;
        const body =
          exact ?? part.cases.get(rulesFor(locale).select(shown)) ?? part.cases.get("other");
        out += render(body ?? [], params, options, shown);
        break;
      }
      case "select": {
        const value = params[part.name];
        const body =
          (value === undefined ? undefined : part.cases.get(String(value))) ??
          part.cases.get("other");
        out += render(body ?? [], params, options, hash);
        break;
      }
    }
  }
  return out;
}

/**
 * A message's words: its parameters filled in, its plurals and selects chosen, its glossary terms
 * in the product's words. A missing parameter stays as `{name}`; a template that does not parse is
 * returned as written (a test of the file catches it: see `checkMessages`).
 */
export function formatMessage(
  template: string,
  params: MessageParams = {},
  options: FormatOptions = {},
): string {
  let parts: Part[];
  try {
    parts = parseMessage(template);
  } catch {
    return template;
  }
  return render(parts, params, options, null);
}

/**
 * The words a person reads in a template, its own text only: its glossary terms, parameters and
 * plural and select machinery left out (the glossary check reads these).
 */
export function messageText(template: string): string[] {
  const out: string[] = [];
  const walk = (parts: readonly Part[]) => {
    for (const part of parts) {
      if (part.kind === "text") out.push(part.text);
      else if (part.kind === "plural" || part.kind === "select")
        for (const body of part.cases.values()) walk(body);
    }
  };
  walk(parseMessage(template));
  return out;
}

/** Every key of a message file whose template does not parse, with why: for a file's test. */
export function checkMessages(
  messages: Readonly<Record<string, string>>,
): Array<{ key: string; error: string }> {
  const problems: Array<{ key: string; error: string }> = [];
  for (const [key, template] of Object.entries(messages)) {
    try {
      parseMessage(template);
    } catch (error) {
      problems.push({ key, error: (error as Error).message });
    }
  }
  return problems;
}

/** A typed `t(key, params)` over one message file. */
export type Translate<M> = (key: keyof M & string, params?: MessageParams) => string;

export interface TranslatorOptions<M> extends FormatOptions {
  /**
   * Words over the English file, key by key: another language's partial file, then a client
   * app's own file (a later one wins). A key none of them holds falls back to English.
   */
  overrides?: Partial<Record<keyof M, string>> | ReadonlyArray<Partial<Record<keyof M, string>>>;
}

/**
 * `t` for one message file. A key the overrides hold reads theirs; any other reads the English
 * file. A key in neither (only possible through a cast) reads as the key itself.
 */
export function translator<M extends Record<string, string>>(
  messages: M,
  options: TranslatorOptions<M> = {},
): Translate<M> {
  const layers = (
    Array.isArray(options.overrides)
      ? options.overrides
      : options.overrides
        ? [options.overrides]
        : []
  ) as ReadonlyArray<Partial<Record<string, string>>>;
  const format: FormatOptions = { glossary: options.glossary, locale: options.locale };
  return (key, params) => {
    let template: string | undefined;
    for (let i = layers.length - 1; i >= 0 && template === undefined; i--) {
      template = layers[i]?.[key];
    }
    template ??= messages[key];
    return template === undefined ? key : formatMessage(template, params, format);
  };
}

/**
 * A manifest label's key (Part H): `shop.object.item.label`, `shop.object.item.plural`,
 * `shop.object.item.field.price.label`. `path` is what follows the pack id.
 */
export function manifestLabelKey(packId: string, path: string): string {
  return `${packId}.${path}`;
}

/**
 * A label a manifest declares in English (an object's, a field's, an option's, a screen's): the
 * translation's words when `messages` holds its derived key, else the manifest's own, either with
 * its glossary terms in the product's words.
 */
export function manifestLabel(
  packId: string,
  path: string,
  english: string,
  messages?: Readonly<Record<string, string>>,
  options: FormatOptions = {},
): string {
  const template = messages?.[manifestLabelKey(packId, path)] ?? english;
  return formatMessage(template, {}, options);
}
