// A product's setup (stage 91 Part B, ADR 1160): the set-up records and settings a business
// starts with, in order, as plain data in the demo's step format (`key`, what to call, its input
// with references to earlier entries). The host runs each entry once per client as one operation
// call, as the system user, after the client's packs install (step 2); `checkProduct` holds the
// list to what the release's packs and core really offer before any of that (check.ts).
//
// A product names what packs offer and declares nothing: setup makes records of objects packs
// declare and sets settings packs (or core) declare. Three kinds of entry:
//   - `record`: a record of a pack's object (`record.create`), or with `seed` an update of that
//     pack's seed record (`record.update` on `seedRecordId`) instead of a new one;
//   - `settings`: values of a pack's typed settings (`extensionSettings.update`) or core's
//     (`settings.update`, pack `core`);
//   - `call`: any other operation setup may call (`setupRefusal`), for what has no record or
//     setting shape. Never re-run when changed: a changed call is a new key (`checkHistory`).

/** The id the earlier entry `key` made (a `record` entry, or a `call` that made one). */
export interface SetupRef {
  $ref: string;
}

/** A pack's seed record, by `seedRecordId`: `<pack>.<object>.<seedKey>`. */
export interface SetupSeedRef {
  $seed: string;
}

/** A record of a pack's object, or (with `seed`) that pack's seed record, updated. */
export interface SetupRecord {
  /** `<pack>.<object>`: an object of a pack the product lists. */
  object: string;
  /** Field values by name. A value may be a `SetupRef` or a `SetupSeedRef`. */
  values: Readonly<Record<string, unknown>>;
  /** The object's seed record this entry updates (its seed key), instead of making a new one. */
  seed?: string;
  /**
   * Field values that find a record the business already has: when one matches, the entry makes
   * nothing (it is `skipped`). What lets an upgrade entry apply to a business that edited its
   * setup: "add the Inspection stage unless a stage of that name is in the pipeline".
   */
  find?: Readonly<Record<string, unknown>>;
}

/** Values of a pack's typed settings, or of core's general settings (pack `core`). */
export interface SetupSettings {
  /** A pack the product lists, or `core`. */
  pack: string;
  values: Readonly<Record<string, unknown>>;
}

/** Any other operation setup may call, with its input. */
export interface SetupCall {
  /** A core operation (`fieldOptions.add`) or a listed pack's tool (`x.jobs.setReminder`). */
  op: string;
  input: unknown;
}

interface SetupEntryBase {
  /**
   * Unique in the product, and for ever: what the client's ledger records the entry under, and
   * what `$ref`s name. `products/released.json` keeps every key a release shipped.
   */
  key: string;
  /**
   * The entry also reaches businesses already running (Part C): without it a new entry applies to
   * new businesses only. A reviewed change: it must apply to a business that edited its setup.
   */
  upgrade?: true;
}

/** One entry of a product's setup. */
export type SetupEntry = SetupEntryBase &
  ({ record: SetupRecord } | { settings: SetupSettings } | { call: SetupCall });

export type SetupKind = "record" | "settings" | "call";

/** Which of the three kinds `entry` is. */
export function setupKind(entry: SetupEntry): SetupKind {
  if ("record" in entry) return "record";
  if ("settings" in entry) return "settings";
  return "call";
}

/** A key: lowercase words, digits and `:` `.` `-` `_` (`pipeline:trades`, `stage:trades:enquiry`). */
export const SETUP_KEY_RE = /^[a-z0-9][a-zA-Z0-9:._-]{0,79}$/;

/** A `$seed` reference: `<pack>.<object>.<seedKey>`. */
export const SEED_REF_RE = /^([a-z][a-z0-9]*)\.([a-z][a-z0-9]*)\.([a-zA-Z0-9_-]{1,40})$/;

/** A value that is a `$ref`, or null. A reference is an object with that one key. */
export function asRef(value: unknown): string | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const keys = Object.keys(value);
  if (keys.length !== 1 || keys[0] !== "$ref") return null;
  const ref = (value as { $ref: unknown }).$ref;
  return typeof ref === "string" ? ref : null;
}

/** A value that is a `$seed`, or null. */
export function asSeedRef(value: unknown): string | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const keys = Object.keys(value);
  if (keys.length !== 1 || keys[0] !== "$seed") return null;
  const ref = (value as { $seed: unknown }).$seed;
  return typeof ref === "string" ? ref : null;
}

/** Every `$ref` and `$seed` anywhere in `value`, in order. */
export function setupReferences(value: unknown): { refs: string[]; seeds: string[] } {
  const refs: string[] = [];
  const seeds: string[] = [];
  const walk = (v: unknown) => {
    const ref = asRef(v);
    if (ref !== null) return void refs.push(ref);
    const seed = asSeedRef(v);
    if (seed !== null) return void seeds.push(seed);
    if (Array.isArray(v)) for (const x of v) walk(x);
    else if (v && typeof v === "object") for (const x of Object.values(v)) walk(x);
  };
  walk(value);
  return { refs, seeds };
}

/**
 * The packs `entry` needs installed to run: its record's object's pack, its settings' pack (not
 * `core`), its call's pack (`x.<pack>.<tool>`, or the pack of the `object` a core operation's
 * input names: `fieldOptions.add` on `leads.lead`), and the pack of every `$seed` it names.
 * Core's own operations and settings need none. The host skips an entry a client lacks one of
 * (product-setup.ts, ADR 1161 as amended 2026-12-03) rather than failing it.
 */
export function setupPacks(entry: SetupEntry): string[] {
  const packs = new Set<string>();
  let value: unknown;
  if ("record" in entry) {
    packs.add(entry.record.object.split(".")[0] as string);
    value = [entry.record.values, entry.record.find];
  } else if ("settings" in entry) {
    if (entry.settings.pack !== "core") packs.add(entry.settings.pack);
    value = entry.settings.values;
  } else {
    const tool = /^x\.([a-z][a-z0-9]*)\./.exec(entry.call.op);
    if (tool) packs.add(tool[1] as string);
    const object = (entry.call.input as { object?: unknown } | null)?.object;
    const owner = typeof object === "string" ? /^([a-z][a-z0-9]*)\.[a-z]/.exec(object) : null;
    if (owner) packs.add(owner[1] as string);
    value = entry.call.input;
  }
  for (const seed of setupReferences(value).seeds) {
    const pack = SEED_REF_RE.exec(seed)?.[1];
    if (pack) packs.add(pack);
  }
  return [...packs];
}

/** `value` as JSON with every object's keys sorted, so equal values have one text. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
  }
  return JSON.stringify(value ?? null);
}

const ALPHABET = "0123456789abcdefghjkmnpqrstvwxyz";

/** 32-bit FNV-1a of `text`, starting from `seed`. */
function fnv(text: string, seed: number): number {
  let hash = (0x811c9dc5 ^ seed) >>> 0;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash;
}

/**
 * The hash of an entry as shipped: its kind and what it does, not its key or `upgrade` (16
 * characters). Synchronous and the same in Node and workerd: `products/released.json` keeps it
 * per key, and the client's ledger (step 2) keeps the one it applied.
 */
export function setupEntryHash(entry: SetupEntry): string {
  const kind = setupKind(entry);
  const body =
    kind === "record"
      ? (entry as { record: SetupRecord }).record
      : kind === "settings"
        ? (entry as { settings: SetupSettings }).settings
        : (entry as { call: SetupCall }).call;
  return setupHash(`${kind}:${canonicalJson(body)}`);
}

/**
 * The hash of a product's whole setup as one client runs it: its id, and each entry's key, hash
 * and whether it is an upgrade, in order. The host's record of a finished install keeps it, so a
 * release that changes setup (or a client moved to another product) runs it again (step 2).
 */
export function productSetupHash(product: {
  id: string;
  setup?: readonly SetupEntry[] | undefined;
}): string {
  const entries = (product.setup ?? []).map((e) => [e.key, setupEntryHash(e), e.upgrade === true]);
  return setupHash(canonicalJson({ product: product.id, entries }));
}

/** A 16-character hash of `text`, the same in Node and workerd. */
export function setupHash(text: string): string {
  let out = "";
  for (const seed of [1, 2, 3, 4]) {
    let hash = fnv(text, seed);
    for (let i = 0; i < 4; i++) {
      out += ALPHABET[hash % 32];
      hash = Math.floor(hash / 32);
    }
  }
  return out;
}

/**
 * Core's general settings a product may set (`settings.update`): not the organisation's name or
 * logo, which are the business's own. A test keeps this to `settings.update`'s input.
 */
export const CORE_SETUP_SETTINGS = [
  "assistantName",
  "baseCurrency",
  "country",
  "timezone",
] as const;

/** The general settings `settings.update` takes that a product never sets: the business's own. */
export const CORE_SETTINGS_NOT_SETUP = ["logo", "orgName"] as const;

/**
 * Operations a record or settings entry runs as: a `call` of one of these is refused, so the host
 * can tell an untouched copy and update it (Part C).
 */
export const SETUP_KIND_OPERATIONS: Readonly<Record<string, string>> = {
  "record.create": "a record entry",
  "record.update": "a record entry with `seed`",
  "settings.update": "a settings entry with pack `core`",
  "extensionSettings.update": "a settings entry",
};

/**
 * Areas of core's operations setup never calls, by namespace, with why (Part B: nothing that
 * sends, nothing about identity, approval policy, billing or extension authoring, and no
 * starter). An operation's risk class refuses more (`setupRefusal`).
 */
export const SETUP_NEVER_AREAS: Readonly<Record<string, string>> = {
  // Identity and access: people's accounts, sign-in, devices and grants.
  user: "identity",
  me: "identity",
  customer: "identity",
  device: "identity",
  deviceSession: "identity",
  personCode: "identity",
  connectedApp: "identity",
  practitioner: "identity",
  support: "identity",
  erasure: "identity",
  eraseRequest: "identity",
  // Approval policy, and what the assistant and its agents may do or spend.
  approval: "approval policy",
  adjudicator: "approval policy",
  policy: "approval policy",
  outbound: "approval policy",
  judge: "approval policy",
  ai: "approval policy",
  agent: "approval policy",
  // Money: billing, payments and the books.
  order: "billing",
  subscription: "billing",
  invoice: "billing",
  creditNote: "billing",
  finance: "billing",
  accounting: "billing",
  // Extension authoring, the builder, releases and the demo.
  extension: "extension authoring",
  build: "extension authoring",
  screens: "extension authoring",
  sample: "extension authoring",
  demo: "extension authoring",
  update: "extension authoring",
  changeset: "extension authoring",
  // Starters (stage 82): the product lists them as `starters`.
  automation: "a starter",
  routine: "a starter",
  // What sends, or talks to the world outside.
  journey: "sending",
  notification: "sending",
  routineMail: "sending",
  conversation: "sending",
  thread: "sending",
  connection: "the outside world",
  integration: "the outside world",
  sync: "the outside world",
  outside: "the outside world",
  enrichment: "the outside world",
  // A person's own work, or the host's own housekeeping.
  setup: "the business's own first-run answers",
  memory: "a person's own work",
  teamMemory: "a person's own work",
  code: "a person's own work",
  a2ui: "a person's own work",
  summary: "a person's own work",
  audit: "housekeeping",
  trash: "housekeeping",
  storage: "housekeeping",
  file: "a file a person uploads",
  media: "a file a person uploads",
  import: "a file a person uploads",
};

/** Single operations outside those areas that send. */
export const SETUP_NEVER_OPERATIONS: Readonly<Record<string, string>> = {
  "agreement.copy.send": "sending",
};

/** What the catalog knows of an operation, for setup (`Catalog.operations`). */
export interface OperationFacts {
  /** Its risk class: `read`, `write`, `bulk-write`, `destructive`, `outbound`, `extension`. */
  risk: string;
  /** Reached only by the host's own surfaces, never as a call (`hostInternal`, `toolOnly`, `deskOnly`). */
  notCallable?: true;
}

/** Why setup may not call `name`, or null when it may. `facts` is the operation's, known to exist. */
export function setupRefusal(name: string, facts: OperationFacts): string | null {
  const kind = SETUP_KIND_OPERATIONS[name];
  if (kind) return `${name} is written as ${kind}, so a later release can tell an untouched copy`;
  const single = SETUP_NEVER_OPERATIONS[name];
  if (single) return `setup never calls ${name} (${single})`;
  if (!name.startsWith("x.")) {
    const area = SETUP_NEVER_AREAS[name.split(".")[0] as string];
    if (area) return `setup never calls ${name} (${area})`;
  }
  if (facts.notCallable) return `${name} is not called directly`;
  switch (facts.risk) {
    case "read":
      return `${name} is a read: setup only makes and sets things`;
    case "destructive":
      return `${name} removes or ends something: setup only makes and sets things`;
    case "outbound":
      return `setup never calls ${name} (sending)`;
    case "extension":
      return `setup never calls ${name} (extension authoring)`;
    default:
      return null;
  }
}
