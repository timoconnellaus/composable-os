// Words a person reads, and a product's own words for them (stage 86 Part H, ADR 1080 decision 5;
// stage 78 step 10, ADR 0980 decision 5 as ADR 1002 changed it; ADR 1400).
//
// A message is a string in a small subset of ICU MessageFormat:
//
//   {name}                                             a value
//   {count, plural, =0 {None} one {# order} other {# orders}}
//   {kind, select, post {Post} other {Collect}}
//   {term:customer} {term:customers} {Term:customer}   a term of the product's glossary
//
// A **term** is a word that depends on the kind of business: a gym says "member" where the
// platform says "customer", and "coach" where it says "staff member". The platform names each
// term once, with neutral words (`TERMS`); a product's `glossary` gives its own words for the ones
// it says differently, and every message and manifest label that refers to the term changes with
// it. A general pack never spells such a word out.
//
// No dependency: `Intl.PluralRules` and `Intl.NumberFormat` only, so no bundle grows.

/** A term's words: for one, and for any other number. Lowercase unless the word is a name. */
export interface TermForms {
  one: string;
  other: string;
}

/** A product's words for the platform's terms, by term key. A term left out keeps the platform's. */
export type Glossary = Readonly<Record<string, TermForms>>;

/**
 * The platform's terms with their neutral words. `plural` is the name a message refers to the
 * other form by: `{term:customer}` is "customer" and `{term:customers}` is "customers".
 * A new term is platform work, as a new behaviour is: a product gives words, never new terms.
 */
export const TERMS = {
  /** The business itself: "the gym is closed". */
  business: { plural: "businesses", one: "business", other: "businesses" },
  /** A person the business serves: a gym's member, a trade's customer, a firm's client. */
  customer: { plural: "customers", one: "customer", other: "customers" },
  /** A person who does the business's work (the `staffmember` role key, ADR 1130): a coach. */
  staffmember: { plural: "staffmembers", one: "staff member", other: "staff members" },
  /** One timetabled thing people book a place in. */
  class: { plural: "classes", one: "class", other: "classes" },
  /** One sitting of training or of an appointment. */
  session: { plural: "sessions", one: "session", other: "sessions" },
  /** A bought count of uses. */
  pass: { plural: "passes", one: "pass", other: "passes" },
} as const satisfies Record<string, TermForms & { plural: string }>;

/** The key of a platform term. */
export type TermKey = keyof typeof TERMS;

export const TERM_KEYS = Object.keys(TERMS) as TermKey[];

/** The platform's own words for every term: what a product with no glossary reads. */
export const DEFAULT_GLOSSARY: Glossary = Object.fromEntries(
  TERM_KEYS.map((key) => [key, { one: TERMS[key].one, other: TERMS[key].other }]),
);

/** Each name a message may refer to a term by, with its key and which form it is. */
type Reference = { key: TermKey; form: keyof TermForms };
const REFERENCES: ReadonlyMap<string, Reference> = new Map(
  TERM_KEYS.flatMap((key): [string, Reference][] => [
    [key, { key, form: "one" }],
    [TERMS[key].plural, { key, form: "other" }],
  ]),
);

/** A term reference inside a message: `{term:customers}`, `{Term:customer}`. */
const TERM_REFERENCE = /\{(term|Term):([A-Za-z]+)\}/g;

const isForms = (value: unknown): value is TermForms =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as TermForms).one === "string" &&
  typeof (value as TermForms).other === "string";

/**
 * The words in force: the platform's, with the product's over them. A key the platform does not
 * name and a term that is not two strings are left out (`glossaryIssues` says so where a product
 * is checked), so a glossary read from stored JSON can never break a screen.
 */
export function resolveGlossary(glossary?: Glossary | null): Glossary {
  if (!glossary) return DEFAULT_GLOSSARY;
  const resolved: Record<string, TermForms> = { ...DEFAULT_GLOSSARY };
  for (const key of TERM_KEYS) {
    const own = Object.hasOwn(glossary, key) ? glossary[key] : undefined;
    if (isForms(own) && own.one.trim() && own.other.trim()) {
      resolved[key] = { one: own.one, other: own.other };
    }
  }
  return resolved;
}

/**
 * The terms a glossary says in other words than the platform's, each with both: what the
 * assistant is told (stage 78, question 4), since its tools' descriptions use the platform's.
 */
export function glossaryDifferences(
  glossary?: Glossary | null,
): { key: TermKey; platform: TermForms; own: TermForms }[] {
  const words = resolveGlossary(glossary);
  return TERM_KEYS.flatMap((key) => {
    const platform = DEFAULT_GLOSSARY[key] as TermForms;
    const own = words[key] as TermForms;
    return own.one === platform.one && own.other === platform.other ? [] : [{ key, platform, own }];
  });
}

/** What is wrong with a product's glossary, in words; empty when nothing is. */
export function glossaryIssues(glossary: unknown): string[] {
  if (glossary === undefined) return [];
  if (typeof glossary !== "object" || glossary === null || Array.isArray(glossary)) {
    return ["the glossary is not a map of terms"];
  }
  const issues: string[] = [];
  for (const [key, forms] of Object.entries(glossary)) {
    if (!Object.hasOwn(TERMS, key)) {
      issues.push(`"${key}" is not a term (the terms are ${TERM_KEYS.join(", ")})`);
      continue;
    }
    if (!isForms(forms)) {
      issues.push(`the term "${key}" needs its words for one and for other`);
      continue;
    }
    for (const form of ["one", "other"] as const) {
      const words = forms[form];
      if (!words.trim()) issues.push(`the term "${key}" has no words for ${form}`);
      else if (words !== words.trim())
        issues.push(`the term "${key}" has a space around its words for ${form}`);
      else if (/[{}#]/.test(words))
        issues.push(`the term "${key}" has { } or # in its words for ${form}`);
    }
  }
  return issues;
}

const capitalised = (words: string) => words.charAt(0).toLocaleUpperCase("en") + words.slice(1);

/** The words of one reference, or null when it names no term. */
function termWords(kind: string, name: string, glossary: Glossary): string | null {
  const reference = REFERENCES.get(name);
  if (!reference) return null;
  const forms = glossary[reference.key] ?? DEFAULT_GLOSSARY[reference.key];
  if (!forms) return null;
  const words = forms[reference.form];
  return kind === "Term" ? capitalised(words) : words;
}

/** Whether a string refers to a term at all: the cheap test before any work. */
export const hasTerms = (text: string) => text.includes("{term:") || text.includes("{Term:");

/**
 * A string with only its term references filled, from the glossary given (resolved first). Every
 * other brace is left as written, so a label or a message keeps its `{name}` for the formatter. A
 * reference that names no term is left as written too: the checks refuse it before it is shown.
 */
export function renderTerms(text: string, glossary?: Glossary | null): string {
  if (!hasTerms(text)) return text;
  const words = resolveGlossary(glossary);
  return text.replace(
    TERM_REFERENCE,
    (said, kind: string, name: string) => termWords(kind, name, words) ?? said,
  );
}

/** The names a string refers to terms by that are not a term's: `{term:coach}` gives "coach". */
export function unknownTerms(text: string): string[] {
  if (!hasTerms(text)) return [];
  const unknown: string[] = [];
  for (const match of text.matchAll(TERM_REFERENCE)) {
    const name = match[2] as string;
    if (!REFERENCES.has(name) && !unknown.includes(name)) unknown.push(name);
  }
  return unknown;
}

/**
 * A value (a manifest, a list of labels) with every string's term references filled. Keys are
 * left alone. The same value is returned when nothing in it refers to a term, and a part of it
 * with no reference is shared, not copied.
 */
export function applyGlossary<T>(value: T, glossary?: Glossary | null): T {
  const words = resolveGlossary(glossary);
  const walk = (node: unknown): unknown => {
    if (typeof node === "string") return hasTerms(node) ? renderTerms(node, words) : node;
    if (Array.isArray(node)) {
      let changed = false;
      const next = node.map((item) => {
        const mapped = walk(item);
        if (mapped !== item) changed = true;
        return mapped;
      });
      return changed ? next : node;
    }
    // A file's bytes hold no words, and are too many to look through one by one.
    if (ArrayBuffer.isView(node)) return node;
    if (typeof node === "object" && node !== null) {
      let next: Record<string, unknown> | null = null;
      for (const [key, item] of Object.entries(node)) {
        const mapped = walk(item);
        if (mapped === item) continue;
        next ??= { ...(node as Record<string, unknown>) };
        next[key] = mapped;
      }
      return next ?? node;
    }
    return node;
  };
  return walk(value) as T;
}

/** Each string in a value that refers to a term the platform does not name, with where it is. */
export function unknownTermsIn(value: unknown, path = ""): { path: string; names: string[] }[] {
  if (typeof value === "string") {
    const names = unknownTerms(value);
    return names.length ? [{ path, names }] : [];
  }
  if (Array.isArray(value)) {
    return value.flatMap((item, index) => unknownTermsIn(item, `${path}[${index}]`));
  }
  if (typeof value === "object" && value !== null) {
    return Object.entries(value).flatMap(([key, item]) =>
      unknownTermsIn(item, path ? `${path}.${key}` : key),
    );
  }
  return [];
}

/** A message's values. A value not given leaves its `{name}` as written. */
export type MessageValues = Readonly<Record<string, string | number | boolean | null | undefined>>;

export interface MessageOptions {
  /** The product's glossary; left out, the platform's words. */
  glossary?: Glossary | null;
  /** The language whose plural rules and number form are used. Left out: English. */
  locale?: string;
}

interface Formatting {
  values: MessageValues;
  glossary: Glossary;
  locale: string;
  /** The number a `#` stands for, inside a plural's branch. */
  count: number | null;
}

/** The index of the brace that closes the one at `open`, or -1. */
function closing(text: string, open: number): number {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    const ch = text[i];
    if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) return i;
  }
  return -1;
}

/** A plural's or a select's branches: `one {# order} other {# orders}`, by selector. */
function branchesOf(text: string): Map<string, string> | null {
  const branches = new Map<string, string>();
  let i = 0;
  while (i < text.length) {
    while (i < text.length && /\s/.test(text[i] as string)) i++;
    if (i >= text.length) break;
    const open = text.indexOf("{", i);
    if (open < 0) return null;
    const selector = text.slice(i, open).trim();
    const end = closing(text, open);
    if (!selector || end < 0) return null;
    branches.set(selector, text.slice(open + 1, end));
    i = end + 1;
  }
  return branches.size ? branches : null;
}

const NAME = /^[A-Za-z_]\w*$/;
const CHOICE = /^([A-Za-z_]\w*)\s*,\s*(plural|select)\s*,([\s\S]*)$/;

/** One `{...}`: its words, or as it was written when it is not something the formatter fills. */
function argument(body: string, said: string, f: Formatting): string {
  const term = /^(term|Term):([A-Za-z]+)$/.exec(body);
  if (term) return termWords(term[1] as string, term[2] as string, f.glossary) ?? said;
  const name = body.trim();
  if (NAME.test(name)) return name in f.values ? String(f.values[name] ?? "") : said;
  const choice = CHOICE.exec(body.trim());
  if (!choice) return said;
  const [, key, kind, rest] = choice as unknown as [string, string, string, string];
  if (!(key in f.values)) return said;
  const branches = branchesOf(rest);
  if (!branches) return said;
  const value = f.values[key];
  if (kind === "select") {
    const branch = branches.get(String(value)) ?? branches.get("other");
    return branch === undefined ? said : format(branch, f);
  }
  const count = Number(value);
  if (!Number.isFinite(count)) return said;
  const branch =
    branches.get(`=${count}`) ??
    branches.get(new Intl.PluralRules(f.locale).select(count)) ??
    branches.get("other");
  return branch === undefined ? said : format(branch, { ...f, count });
}

function format(message: string, f: Formatting): string {
  let out = "";
  let i = 0;
  while (i < message.length) {
    const ch = message[i] as string;
    if (ch === "#" && f.count !== null) {
      out += new Intl.NumberFormat(f.locale).format(f.count);
      i++;
      continue;
    }
    if (ch !== "{") {
      out += ch;
      i++;
      continue;
    }
    const end = closing(message, i);
    if (end < 0) {
      out += message.slice(i);
      break;
    }
    out += argument(message.slice(i + 1, end), message.slice(i, end + 1), f);
    i = end + 1;
  }
  return out;
}

/**
 * A message's words: its values filled, its plural and select chosen, and its terms in the
 * product's words. A value not given, a term the platform does not name and anything else in
 * braces the formatter does not know are left as written.
 */
export function formatMessage(
  message: string,
  values?: MessageValues | null,
  options: MessageOptions = {},
): string {
  if (!message.includes("{")) return message;
  return format(message, {
    values: values ?? {},
    glossary: resolveGlossary(options.glossary),
    locale: options.locale ?? "en",
    count: null,
  });
}

/**
 * A `t(key, values)` over one file of messages, in a product's words. A key the file lacks is
 * answered as the key, as the packs' own `t()` does, so a missing word is seen and found.
 */
export function messagesIn<M extends Readonly<Record<string, string>>>(
  messages: M,
  options: MessageOptions = {},
): (key: keyof M & string, values?: MessageValues | null) => string {
  const glossary = resolveGlossary(options.glossary);
  const settled = { ...options, glossary };
  return (key, values) => formatMessage(messages[key] ?? key, values, settled);
}

/**
 * Where this page's or app's words come from, once it is told (`setGlossary`). On `globalThis`,
 * not in this module: a client app may carry more than one copy of the module (each bundled
 * package its own), and they all have to say the same words.
 */
const IN_FORCE = Symbol.for("composable-os.glossary");
type GlossarySource = () => Glossary | null | undefined;
type Told = { [IN_FORCE]?: GlossarySource };

/**
 * Tells this page or app the product's words, for every message written with `packWords` or
 * `say`: a client's web and mobile apps from their generated client (`cos client generate`), the
 * staff app from its page. The words themselves suit a process that serves ONE business (a
 * browser tab, a phone, a client's own website). A server that serves many gives a function,
 * asked at each message for the business the request is for; it never gives one business's words.
 */
export function setGlossary(glossary: Glossary | GlossarySource | null | undefined): void {
  (globalThis as Told)[IN_FORCE] = typeof glossary === "function" ? glossary : () => glossary;
}

/** The words this page or app was told, or the platform's own when it was told none. */
export function glossaryInForce(): Glossary {
  return resolveGlossary((globalThis as Told)[IN_FORCE]?.());
}

/**
 * One message in the words in force: `say("Cancelled by the {term:business}")`. For a line a
 * screen writes where it draws it; a file of messages has `packWords`. Read when it is drawn, so
 * never call it at a module's top level: the words are not known yet there.
 */
export function say(message: string, values?: MessageValues | null): string {
  return formatMessage(message, values, { glossary: glossaryInForce() });
}

/**
 * A pack's `t(key, values)` over its message file, in the words in force each time it is called.
 * A key the file lacks is answered as the key.
 */
export function packWords(
  messages: Readonly<Record<string, string>>,
): (key: string, values?: MessageValues | null) => string {
  return (key, values) => say(messages[key] ?? key, values);
}
