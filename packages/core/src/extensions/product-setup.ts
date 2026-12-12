// A product's setup at install (stage 91 step 2, ADRs 1160 and 1161): the set-up records and
// settings a business starts with (`Product.setup`, products/<id>/setup.ts), run by the host after
// the client's packs install, in the same run, one operation call per entry: as the system user,
// through `invokeByName`, with the audit origin `{ surface: "system", automationId:
// "product-setup", setupKey }`. Every behaviour, permission check and audit row is the host's own;
// nothing here writes a record or a setting, only the ledger.
//
// The ledger (`core_product_setup`, migration 1870) keeps, per entry key of the client's product,
// what the entry made, the hash of the entry as applied and as last shipped, the hash of the values
// it wrote (read back), and its state. With it each run does only what is due (Part C):
//
// | The business's copy          | Product changes it | Product drops it | Product adds one        |
// | ---------------------------- | ------------------ | ---------------- | ----------------------- |
// | untouched (values unchanged) | updated in place   | kept             | -                       |
// | edited or deleted            | left (noted)       | kept             | -                       |
// | (a new business)             | -                  | -                | applied                 |
// | (a running business)         | -                  | -                | only with `upgrade`     |
//
// A `call` entry is never re-run when it changes (a changed call is a new key, `checkHistory`). A
// failed entry is tried again at the next run; an applied one is not. An entry needing a pack the
// client does not have (an explicit pack list narrower than its product's) is skipped, not failed,
// and runs once the pack is installed.
//
// Whether the client is a new business on its product is decided once, before its packs install
// (`beginProductSetup`): a database with no extension installed and no record of an install is
// new; any other (a running client given setup by a release, a client moved onto the product with
// `cos client product set`, an imported database) is running, and gets upgrade entries only.
//
// The dry run (`dryRunProductSetup`) is the builder's (`simulatedCall`, ADR 0022's simulation):
// every entry in order as a new business would run it, over one overlay, ids carried from one
// entry to the next, nothing written. The product test runs it before the real run.
import { type CrmDb, jsonColumn } from "@composable-os/db";
import {
  asRef,
  asSeedRef,
  canonicalJson,
  type Product,
  SEED_REF_RE,
  type SetupEntry,
  type SetupKind,
  type SetupRecord,
  type SetupSettings,
  setupEntryHash,
  setupHash,
  setupKind,
  setupPacks,
  setupReferences,
} from "@composable-os/products";
import { createTestSimulation, type TestSimulation } from "../automations/simulate.ts";
import { simulatedCall } from "../build/draft.ts";
import { toOperationError } from "../errors.ts";
import type { GateFloor } from "../gate.ts";
import { isProvisionalId, newId, toProvisionalId } from "../ids.ts";
import { invokeByName } from "../invoke.ts";
import { SYSTEM_USER } from "../users.ts";
import type { ExtensionHost } from "./host.ts";
import { seedRecordId } from "./seed.ts";

/** The hash of a product's setup as a client runs it: the runner's install record keeps it. */
export { productSetupHash } from "@composable-os/products";

/** The audit origin's job for a setup call: `{ surface: "system", automationId }`. */
export const PRODUCT_SETUP_JOB = "product-setup";

/** The ledger row that says whether the client is a new business on a product. */
export const SETUP_START_KEY = "$start";

/** Why a new entry was not applied to a running business. */
export const NOT_AN_UPGRADE = "not-an-upgrade";
/** Why a `find` entry made nothing: the business has one already. */
export const FOUND = "found";
/**
 * Why an entry made nothing: the client does not have a pack it needs (`setupPacks`), so it cannot
 * run here. Never a failure (a failure holds back the install record and is retried): the entry
 * runs at the first run after the pack is installed, which a change to the client's packs brings.
 */
export const PACK_MISSING = "pack-missing";

/** Whether the client is a new business on the product (every entry) or running (upgrades only). */
export type SetupStart = "new" | "running";

/**
 * What one entry did in a run:
 *   - `applied`: it ran now (a new entry, or one that failed before);
 *   - `updated`: the product changed it and the business's copy was untouched, so it followed;
 *   - `unchanged`: nothing to do;
 *   - `skipped`: a new entry a running business does not take (not an upgrade), a `find` entry
 *     whose record the business has, or an entry needing a pack the client does not have;
 *   - `left`: the product changed it and the business had edited or removed its copy;
 *   - `kept`: the product dropped it; what it made stays;
 *   - `failed`: it did not run, with why; tried again at the next run;
 *   - `deferred` (the dry run only): it names a record an earlier entry would make, which the
 *     simulation cannot hold for a pack's object (its overlay keeps core's records only, as the
 *     builder's dry run finds, `atPublish`): the real run that follows checks it.
 */
export type SetupOutcome =
  | "applied"
  | "updated"
  | "unchanged"
  | "skipped"
  | "left"
  | "kept"
  | "failed"
  | "deferred";

export interface SetupEntryResult {
  key: string;
  outcome: SetupOutcome;
  /** A failure's message, or why it was skipped or left. */
  reason?: string;
}

export interface ProductSetupRun {
  product: string;
  start: SetupStart;
  results: SetupEntryResult[];
}

/** What an entry made or wrote, as the ledger keeps it (`made`). */
type Made =
  | { object: string; id: string; fields: string[] }
  | { pack: string; keys: string[] }
  | { id: string | null };

interface LedgerRow {
  key: string;
  kind: SetupKind | "start" | "starter";
  made: Made | null;
  entry_hash: string | null;
  shipped_hash: string | null;
  values_hash: string | null;
  state: string;
  reason: string | null;
}

/** A reference an entry makes to an earlier entry that made nothing here. */
class MissingRef extends Error {
  constructor(readonly key: string) {
    super(`It refers to ${key}, which made nothing on this business.`);
  }
}

// --- References --------------------------------------------------------------------------------

/** The record id an entry made, for a later entry's `$ref`, or null. */
function madeId(made: Made | null | undefined): string | null {
  if (!made || !("id" in made)) return null;
  return made.id;
}

/** `value` with every `$ref` and `$seed` replaced by the id it names. */
function resolve(value: unknown, ids: ReadonlyMap<string, string | null>): unknown {
  const ref = asRef(value);
  if (ref !== null) {
    const id = ids.get(ref);
    if (!id) throw new MissingRef(ref);
    return id;
  }
  const seed = asSeedRef(value);
  if (seed !== null) {
    const match = SEED_REF_RE.exec(seed);
    if (!match) throw new Error(`${seed} is not a pack seed record (<pack>.<object>.<seedKey>)`);
    return seedRecordId(match[1] as string, match[2] as string, match[3] as string);
  }
  if (Array.isArray(value)) return value.map((v) => resolve(v, ids));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, resolve(v, ids)]));
  }
  return value;
}

// --- Calls -------------------------------------------------------------------------------------

/** How a run calls an operation: for real, or simulated over one overlay (the dry run). */
interface Caller {
  /** Makes the call; `made` is the id it made (a record's), or null. */
  call(
    operation: string,
    input: unknown,
    key: string,
  ): Promise<{ output: unknown; made: string | null }>;
  /** A read, never simulated as a write. */
  read(operation: string, input: unknown, key: string): Promise<unknown>;
}

interface RunOptions {
  db: CrmDb;
  floor?: GateFloor | undefined;
  extensionHost?: ExtensionHost | undefined;
  clock?: (() => Date) | undefined;
}

function contextFor(options: RunOptions, key: string, simulate?: TestSimulation) {
  return {
    actor: "human" as const,
    user: SYSTEM_USER,
    origin: { surface: "system" as const, automationId: PRODUCT_SETUP_JOB, setupKey: key },
    db: options.db,
    ...(options.floor ? { floor: options.floor } : {}),
    ...(options.extensionHost ? { extensionHost: options.extensionHost } : {}),
    ...(options.clock ? { clock: options.clock } : {}),
    ...(simulate ? { simulate } : {}),
  };
}

function liveCaller(options: RunOptions): Caller {
  return {
    async call(operation, input, key) {
      const output = await invokeByName(operation, input, contextFor(options, key));
      const id = (output as { id?: unknown } | null)?.id;
      return { output, made: typeof id === "string" ? id : null };
    },
    read: (operation, input, key) => invokeByName(operation, input, contextFor(options, key)),
  };
}

function simulatedCaller(options: RunOptions, sim: TestSimulation): Caller {
  return {
    async call(operation, input, key) {
      const result = await simulatedCall(sim, operation, input, (name, given) =>
        invokeByName(name, given, contextFor(options, key, sim)),
      );
      const id = (result.output as { id?: unknown } | null)?.id;
      return {
        output: result.output,
        made: typeof id === "string" ? id : (result.made[0] ?? null),
      };
    },
    read: (operation, input, key) => invokeByName(operation, input, contextFor(options, key, sim)),
  };
}

// --- One entry ---------------------------------------------------------------------------------

/** What applying an entry did: what it made, and whether it made nothing because one was found. */
interface Applied {
  made: Made | null;
  found?: true;
}

function recordOf(entry: SetupEntry): SetupRecord {
  return (entry as { record: SetupRecord }).record;
}

function settingsOf(entry: SetupEntry): SetupSettings {
  return (entry as { settings: SetupSettings }).settings;
}

/** Runs `entry` once: makes its record (or updates its seed), sets its settings, or calls. */
async function applyEntry(
  caller: Caller,
  entry: SetupEntry,
  ids: ReadonlyMap<string, string | null>,
): Promise<Applied> {
  const kind = setupKind(entry);
  if (kind === "record") {
    const record = recordOf(entry);
    const values = resolve(record.values, ids) as Record<string, unknown>;
    const fields = Object.keys(record.values);
    if (record.seed !== undefined) {
      const [pack, object] = record.object.split(".") as [string, string];
      const id = seedRecordId(pack, object, record.seed);
      await caller.call("record.update", { object: record.object, id, values }, entry.key);
      return { made: { object: record.object, id, fields } };
    }
    if (record.find) {
      const where = resolve(record.find, ids) as Record<string, unknown>;
      const filter = {
        and: Object.entries(where).map(([field, value]) => ({ field, op: "eq", value })),
      };
      const page = (await caller.read(
        "record.list",
        { object: record.object, filter, limit: 1 },
        entry.key,
      )) as { items: { id: string }[] };
      const hit = page.items[0]?.id;
      if (hit) return { made: { object: record.object, id: hit, fields }, found: true };
    }
    const { made } = await caller.call(
      "record.create",
      { object: record.object, values },
      entry.key,
    );
    if (!made) throw new Error(`record.create of ${record.object} answered no id`);
    return { made: { object: record.object, id: made, fields } };
  }
  if (kind === "settings") {
    const settings = settingsOf(entry);
    const values = resolve(settings.values, ids);
    if (settings.pack === "core") await caller.call("settings.update", values, entry.key);
    else {
      await caller.call(
        "extensionSettings.update",
        { extension: settings.pack, values },
        entry.key,
      );
    }
    return { made: { pack: settings.pack, keys: Object.keys(settings.values) } };
  }
  const call = (entry as { call: { op: string; input: unknown } }).call;
  const { made } = await caller.call(call.op, resolve(call.input, ids), entry.key);
  return { made: { id: made } };
}

/** The hash of the values `made` names as the business has them now; null when they are gone. */
async function valuesNow(caller: Caller, made: Made | null, key: string): Promise<string | null> {
  if (!made) return null;
  const pick = (values: Record<string, unknown>, names: readonly string[]) =>
    setupHash(canonicalJson(Object.fromEntries(names.map((n) => [n, values[n] ?? null]))));
  try {
    if ("fields" in made) {
      const record = (await caller.read(
        "record.get",
        { object: made.object, id: made.id },
        key,
      )) as {
        values: Record<string, unknown>;
      };
      return pick(record.values, made.fields);
    }
    if ("keys" in made) {
      if (made.pack === "core") {
        return pick(
          (await caller.read("settings.get", {}, key)) as Record<string, unknown>,
          made.keys,
        );
      }
      const list = (await caller.read("extensionSettings.list", { extension: made.pack }, key)) as {
        items: { extension: string; values: Record<string, unknown> }[];
      };
      const item = list.items.find((i) => i.extension === made.pack);
      return item ? pick(item.values, made.keys) : null;
    }
  } catch (error) {
    // A record the business deleted (or a pack it uninstalled) is no longer its copy.
    if (toOperationError(error).code === "not_found") return null;
    throw error;
  }
  return null;
}

/** Why an entry failed, in a line for the ledger and the run's result. */
function failure(error: unknown): string {
  if (error instanceof MissingRef) return error.message;
  return toOperationError(error).message.slice(0, 1000);
}

/** `beginProductSetup`'s options deciding the start as `as`. */
function startAs(as: SetupStart, clock: (() => Date) | undefined) {
  return clock ? { as, clock } : { as };
}

// --- The ledger --------------------------------------------------------------------------------

async function ledgerOf(db: CrmDb, product: string): Promise<Map<string, LedgerRow>> {
  const rows = await db.query
    .selectFrom("core_product_setup")
    .select(["key", "kind", "made", "entry_hash", "shipped_hash", "values_hash", "state", "reason"])
    .where("product", "=", product)
    .execute();
  return new Map(
    rows.map((r) => [
      r.key,
      { ...r, made: r.made ? (jsonColumn(r.made) as Made) : null } as LedgerRow,
    ]),
  );
}

async function writeRow(
  db: CrmDb,
  product: string,
  key: string,
  row: Omit<LedgerRow, "key">,
  now: string,
): Promise<void> {
  const values = {
    kind: row.kind,
    made: row.made ? JSON.stringify(row.made) : null,
    entry_hash: row.entry_hash,
    shipped_hash: row.shipped_hash,
    values_hash: row.values_hash,
    state: row.state as "applied",
    reason: row.reason,
    updated_at: now,
  };
  await db.query
    .insertInto("core_product_setup")
    .values({ product, key, ...values, created_at: now })
    .onConflict((oc) => oc.columns(["product", "key"]).doUpdateSet(values))
    .execute();
}

/**
 * Whether the client is a new business on `product`, decided once and kept in the ledger: called
 * before the client's packs install. A database with no extension installed, no record of an
 * install and no product's setup is a new business; any other is running. `as` decides it
 * instead (a test, or an operator's tool). Answers what the ledger holds.
 */
export async function beginProductSetup(
  db: CrmDb,
  product: string,
  options: { as?: SetupStart; clock?: () => Date } = {},
): Promise<SetupStart> {
  const held = await db.query
    .selectFrom("core_product_setup")
    .select(["state"])
    .where("product", "=", product)
    .where("key", "=", SETUP_START_KEY)
    .executeTakeFirst();
  if (held && !options.as) return held.state === "new" ? "new" : "running";
  let start = options.as;
  if (!start) {
    const [extension, install, setup] = await Promise.all([
      db.query.selectFrom("core_extensions").select("id").limit(1).executeTakeFirst(),
      db.query
        .selectFrom("core_meta")
        .select("key")
        .where("key", "=", "shipped_install")
        .executeTakeFirst(),
      db.query.selectFrom("core_product_setup").select("key").limit(1).executeTakeFirst(),
    ]);
    start = extension || install || setup ? "running" : "new";
  }
  const now = (options.clock?.() ?? new Date()).toISOString();
  await writeRow(
    db,
    product,
    SETUP_START_KEY,
    {
      kind: "start",
      made: null,
      entry_hash: null,
      shipped_hash: null,
      values_hash: null,
      state: start,
      reason: null,
    },
    now,
  );
  return start;
}

/**
 * Runs the product's setup on this client by the rule above, writing the ledger as each entry
 * finishes (a run cut off part way keeps what it did). Never throws for an entry: a failed one is
 * in the results, and in the ledger to be tried again. A client with no start row (one
 * `beginProductSetup` was not called for) is taken as running.
 */
export async function runProductSetup(
  options: RunOptions & { product: Pick<Product, "id" | "setup"> },
): Promise<ProductSetupRun> {
  const { db, product } = options;
  const at = () => (options.clock?.() ?? new Date()).toISOString();
  const ledger = await ledgerOf(db, product.id);
  const start: SetupStart =
    ledger.get(SETUP_START_KEY)?.state === "new"
      ? "new"
      : ledger.has(SETUP_START_KEY)
        ? "running"
        : await beginProductSetup(db, product.id, startAs("running", options.clock));
  const caller = liveCaller(options);
  const ids = new Map<string, string | null>(
    [...ledger.values()].map((row) => [row.key, madeId(row.made)]),
  );
  const results: SetupEntryResult[] = [];
  const entries = product.setup ?? [];
  const installed = await installedPacks(db);
  /** The packs each entry skipped this run waits for: an entry that refers to it waits too. */
  const waiting = new Map<string, string[]>();
  for (const entry of entries) {
    const result = await runEntry(
      db,
      product.id,
      caller,
      entry,
      ledger.get(entry.key),
      start,
      ids,
      at,
      installed,
      waiting,
    );
    results.push(result);
  }
  // Entries the product dropped: what they made stays, marked kept.
  const listed = new Set(entries.map((e) => e.key));
  for (const row of ledger.values()) {
    if (row.kind === "start" || row.kind === "starter" || listed.has(row.key)) continue;
    if (row.state === "kept") continue;
    await writeRow(db, product.id, row.key, { ...row, state: "kept" }, at());
    results.push({ key: row.key, outcome: "kept" });
  }
  if (start === "new" && !results.some((r) => r.outcome === "failed")) {
    await beginProductSetup(db, product.id, startAs("running", options.clock));
  }
  return { product: product.id, start, results };
}

/** What an entry's values are, wherever its kind keeps them: where its `$ref`s are. */
function entryValues(entry: SetupEntry): unknown {
  if ("record" in entry) return [entry.record.values, entry.record.find];
  if ("settings" in entry) return entry.settings.values;
  return entry.call.input;
}

/** The ids of the extensions the client has installed. */
async function installedPacks(db: CrmDb): Promise<ReadonlySet<string>> {
  const rows = await db.query.selectFrom("core_extensions").select("id").execute();
  return new Set(rows.map((r) => r.id));
}

async function runEntry(
  db: CrmDb,
  product: string,
  caller: Caller,
  entry: SetupEntry,
  row: LedgerRow | undefined,
  start: SetupStart,
  ids: Map<string, string | null>,
  at: () => string,
  installed: ReadonlySet<string>,
  waiting: Map<string, string[]>,
): Promise<SetupEntryResult> {
  const key = entry.key;
  const kind = setupKind(entry);
  const hash = setupEntryHash(entry);
  const base = { kind, entry_hash: hash, shipped_hash: hash, values_hash: null, reason: null };
  if (row && row.kind !== kind) {
    const reason = `The ledger holds ${key} as a ${row.kind} entry; a key is never reused for another kind.`;
    return { key, outcome: "failed", reason };
  }
  const due =
    !row ||
    row.state === "failed" ||
    (row.state === "skipped" && row.reason?.startsWith(PACK_MISSING)) ||
    (row.state === "skipped" && row.reason === NOT_AN_UPGRADE && entry.upgrade === true);
  if (due) {
    // A new entry reaches a running business only as an upgrade; one that failed, or waited for a
    // pack, is tried again (the business took it when it first came).
    const waited = row?.state === "failed" || Boolean(row?.reason?.startsWith(PACK_MISSING));
    if (start === "running" && entry.upgrade !== true && !waited) {
      await writeRow(
        db,
        product,
        key,
        { ...base, made: null, state: "skipped", reason: NOT_AN_UPGRADE },
        at(),
      );
      ids.set(key, null);
      return { key, outcome: "skipped", reason: NOT_AN_UPGRADE };
    }
    // A pack it needs is not installed here: skipped, and tried again once it is.
    const missing = [
      ...new Set([
        ...setupPacks(entry).filter((pack) => !installed.has(pack)),
        ...setupReferences(entryValues(entry)).refs.flatMap((ref) => waiting.get(ref) ?? []),
      ]),
    ];
    if (missing.length) {
      waiting.set(key, missing);
      const reason = `${PACK_MISSING}: ${missing.join(", ")}`;
      if (row?.state !== "skipped" || row.reason !== reason) {
        console.warn(
          `product setup ${product} ${key} skipped: this client does not have ${missing.join(", ")}, which the entry needs`,
        );
        await writeRow(db, product, key, { ...base, made: null, state: "skipped", reason }, at());
      }
      ids.set(key, null);
      return { key, outcome: "skipped", reason };
    }
    try {
      const applied = await applyEntry(caller, entry, ids);
      const values_hash = applied.found ? null : await valuesNow(caller, applied.made, key);
      await writeRow(
        db,
        product,
        key,
        {
          ...base,
          made: applied.made,
          values_hash,
          state: applied.found ? "skipped" : "applied",
          reason: applied.found ? FOUND : null,
        },
        at(),
      );
      ids.set(key, madeId(applied.made));
      return applied.found
        ? { key, outcome: "skipped", reason: FOUND }
        : { key, outcome: "applied" };
    } catch (error) {
      const reason = failure(error);
      console.error(`product setup ${product} ${key} failed`, reason);
      await writeRow(db, product, key, { ...base, made: null, state: "failed", reason }, at());
      ids.set(key, null);
      return { key, outcome: "failed", reason };
    }
  }
  if (!row) return { key, outcome: "unchanged" };
  if (row.state === "skipped") {
    if (row.shipped_hash !== hash)
      await writeRow(db, product, key, { ...row, shipped_hash: hash }, at());
    return { key, outcome: "unchanged" };
  }
  // Applied (or kept, and listed again).
  const state = "applied";
  if (row.entry_hash === hash) {
    if (row.state !== state || row.shipped_hash !== hash) {
      await writeRow(db, product, key, { ...row, state, shipped_hash: hash }, at());
    }
    return { key, outcome: "unchanged" };
  }
  // The product changed the entry. A call never runs again; a record or settings follows the
  // product where the business's copy is untouched, and is left where it was edited.
  if (kind === "call") {
    await writeRow(db, product, key, { ...row, state, shipped_hash: hash }, at());
    return { key, outcome: "unchanged" };
  }
  try {
    const now = await valuesNow(caller, row.made, key);
    if (now === null || now !== row.values_hash) {
      await writeRow(db, product, key, { ...row, state, shipped_hash: hash }, at());
      const reason = now === null ? "the business removed it" : "the business edited it";
      return { key, outcome: "left", reason };
    }
    if (kind === "record") {
      const record = recordOf(entry);
      const made = row.made as { object: string; id: string } | null;
      if (!made || made.object !== record.object) {
        throw new Error(
          `${key} now makes a ${record.object}: an entry's object never changes, add a new key`,
        );
      }
      const values = resolve(record.values, ids) as Record<string, unknown>;
      await caller.call("record.update", { object: record.object, id: made.id, values }, key);
      const next: Made = { object: record.object, id: made.id, fields: Object.keys(record.values) };
      const values_hash = await valuesNow(caller, next, key);
      await writeRow(db, product, key, { ...base, made: next, values_hash, state }, at());
    } else {
      const applied = await applyEntry(caller, entry, ids);
      const values_hash = await valuesNow(caller, applied.made, key);
      await writeRow(db, product, key, { ...base, made: applied.made, values_hash, state }, at());
    }
    return { key, outcome: "updated" };
  } catch (error) {
    // The business's copy stays as it was; the update is tried again at the next run.
    const reason = failure(error);
    console.error(`product setup ${product} ${key} failed to update`, reason);
    return { key, outcome: "failed", reason };
  }
}

/** Whether `entry` names, through a `$ref`, a record the dry run only pretends to have made. */
function namesProvisional(entry: SetupEntry, ids: ReadonlyMap<string, string | null>): boolean {
  return setupReferences(entry).refs.some((ref) => isProvisionalId(ids.get(ref)));
}

/**
 * Dry-runs the product's setup as a new business would run it (the builder's simulation,
 * `simulatedCall`): every entry in order over one overlay, each `$ref` carried to the id the
 * earlier entry would make. Nothing is written, the ledger included. A `find` entry that matches
 * is `skipped`; an entry that would fail is `failed` with why, keyed by its entry.
 */
export async function dryRunProductSetup(
  options: RunOptions & { product: Pick<Product, "id" | "setup"> },
): Promise<SetupEntryResult[]> {
  const sim = createTestSimulation();
  const caller = simulatedCaller(options, sim);
  const ids = new Map<string, string | null>();
  const results: SetupEntryResult[] = [];
  for (const entry of options.product.setup ?? []) {
    try {
      const applied = await applyEntry(caller, entry, ids);
      ids.set(entry.key, madeId(applied.made));
      results.push(
        applied.found
          ? { key: entry.key, outcome: "skipped", reason: FOUND }
          : { key: entry.key, outcome: "applied" },
      );
    } catch (error) {
      if (namesProvisional(entry, ids)) {
        // What it would make stands as a provisional id, so an entry naming it is deferred too.
        ids.set(entry.key, toProvisionalId(newId("record")));
        results.push({ key: entry.key, outcome: "deferred", reason: failure(error) });
        continue;
      }
      ids.set(entry.key, null);
      results.push({ key: entry.key, outcome: "failed", reason: failure(error) });
    }
  }
  return results;
}
