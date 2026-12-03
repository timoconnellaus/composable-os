// The product test harness (stage 91 Part H, `@composable-os/products/testing`): a host installed
// with a product's packs and setup (and optionally its demo), and the people who work in it, for
// the product's scenarios (`products/<id>/scenarios/*.test.ts`) and the product test
// (`products/test/workerd/`), both run in workerd by cos-runner's suite.
//
// It is built on the runner's own test host, not a second one: `@composable-os/core` depends on
// this package, so the harness cannot import core. cos-runner's test setup gives it the host's
// primitives (`HarnessRuntime`, apps/runner/test/products/runtime.ts): the real install, the real
// setup runner and its ledger, and operation calls through the real pipeline as a staff account
// or a customer. Everything a scenario does is an operation call as one of the actors here.
//
// One product host per test file: each file has its own database (vitest-pool-workers), and the
// deployed product is the runner's for the file.
import { productById } from "../index.ts";
import type { Product } from "../product.ts";
import { type SetupEntry, setupKind } from "../setup.ts";

/** What a call that was refused was refused with. */
export interface Refusal {
  code?: string;
  message?: string;
  details?: Record<string, unknown>;
}

/** Options for one call: a clock stopped at `at` (the call runs as if made then). */
export interface CallOptions {
  at?: Date;
}

/** Someone working in the host (or a customer of it): every call goes through the pipeline. */
export interface Actor {
  /** What the scenario calls them: `admin`, `staff`, a pack role's key, `customer`. */
  readonly name: string;
  /** Their user id (staff) or person id (a customer). */
  readonly id: string;
  /** Calls the operation `op` as them and gives its output. */
  call<T = Record<string, unknown>>(op: string, input?: unknown, options?: CallOptions): Promise<T>;
  /** Calls `op` as them, expecting it refused, and gives what it was refused with. */
  refused(op: string, input?: unknown, options?: CallOptions): Promise<Refusal>;
}

/** A customer: a person with a verified customer account, calling as the customer audience. */
export interface Customer extends Actor {
  readonly personId: string;
  readonly email: string;
}

/** One entry's outcome in a setup run (core's `SetupEntryResult`). */
export interface SetupResult {
  key: string;
  outcome: string;
  reason?: string;
}

/** One row of the client's setup ledger (`core_product_setup`). */
export interface LedgerRow {
  key: string;
  kind: string;
  state: string;
  /** The record id a `record` entry (or a call) made, when it made one. */
  id: string | null;
}

/** A staff account the runtime made, as the pipeline reads it. */
export interface StaffHandle {
  id: string;
  name: string;
}

/** A customer account the runtime made. */
export interface CustomerHandle {
  personId: string;
  customerId: string;
  email: string;
}

/**
 * The host's primitives the harness is built on, given by cos-runner's test setup (the runner's
 * extension host, database, setup runner and pipeline). Not for scenarios: they use `productHost`.
 */
export interface HarnessRuntime {
  /** Deploys `product` on this file's host and installs its packs, as cos-runner's install does. */
  deploy(product: Product): Promise<void>;
  /** Decides the business new or running before setup, as `beginProductSetup` does. */
  beginSetup(product: string, as: "new" | "running"): Promise<void>;
  /** Runs `product`'s setup by simulation, writing nothing (`dryRunProductSetup`). */
  dryRunSetup(product: Product): Promise<SetupResult[]>;
  /** Runs `product`'s setup for real (`runProductSetup`). */
  runSetup(product: Product): Promise<{ start: string; results: SetupResult[] }>;
  /** The client's setup ledger for `product`. */
  ledger(product: string): Promise<LedgerRow[]>;
  /** A staff account with the core role `role`, as a first sign-in writes it. */
  staffAccount(name: string, role: "admin" | "member"): Promise<StaffHandle>;
  /** A person with a verified customer account, made by `by`. */
  customerAccount(by: StaffHandle, label: string): Promise<CustomerHandle>;
  /** Calls `op` as the staff account `as`. */
  callAsStaff(as: StaffHandle, op: string, input: unknown, at?: Date): Promise<unknown>;
  /** Calls `op` as the customer `as`. */
  callAsCustomer(as: CustomerHandle, op: string, input: unknown, at?: Date): Promise<unknown>;
  /** Waits `ms` (a demo step waiting on the pretend provider). */
  wait(ms: number): Promise<void>;
}

const RUNTIME = Symbol.for("composable-os.products.harness");

type RuntimeSlot = { [RUNTIME]?: () => Promise<HarnessRuntime> };

/** Gives the harness its runtime: cos-runner's test setup, once per file. */
export function provideHarnessRuntime(load: () => Promise<HarnessRuntime>): void {
  (globalThis as RuntimeSlot)[RUNTIME] = load;
}

async function runtime(): Promise<HarnessRuntime> {
  const load = (globalThis as RuntimeSlot)[RUNTIME];
  if (!load) {
    throw new Error(
      "No product harness runtime: scenarios and the product test run in workerd on cos-runner's test host (pnpm --filter @composable-os/runner test:products), which provides it.",
    );
  }
  return load();
}

/** How a scenario edits what setup made before it starts (or before upgrade entries run). */
export type SetupEdit = "delete" | Readonly<Record<string, unknown>>;

export interface ProductHostOptions {
  /** Load the product's demo on top of its setup (slow: the gym's takes minutes). */
  demo?: boolean;
  /**
   * The business's own changes to its set-up records, by setup key, before the demo loads:
   * `"delete"`, or the values to update. Only `record` entries have records to edit.
   */
  edits?: Readonly<Record<string, SetupEdit>>;
  /**
   * Hold the product's upgrade entries back (the product test): the business is set up as by a
   * release before them, and they reach it as a running business, with its edits and its demo,
   * when the scenario calls `runSetup()`. The dry run still simulates every entry.
   */
  upgradesLater?: boolean;
  /** The business's time zone and currency (core settings), set before setup runs. */
  timezone?: string;
  currency?: string;
}

/** What loading the demo ended with (`demo.step`'s answer). */
export interface DemoLoad {
  state: string;
  done: number;
  total: number;
  records: number;
}

export interface ProductHost {
  readonly product: Product;
  /** The setup's dry run, its real run and a second run, on the new business. */
  readonly setup: {
    readonly dryRun: readonly SetupResult[];
    readonly run: readonly SetupResult[];
    readonly again: readonly SetupResult[];
  };
  /** The owner: an admin. */
  readonly admin: Actor;
  /** A member of staff with no pack role. */
  readonly staff: Actor;
  /** A member of staff holding each pack role the product's packs declare, by the role's key. */
  readonly roles: Readonly<Record<string, Actor>>;
  /** The demo's load, when asked for. */
  readonly demo: DemoLoad | null;
  /** A new customer (a person with a customer account), made by the admin. */
  customer(label?: string): Promise<Customer>;
  /** The id of the record setup's entry `key` made, or null. */
  setupId(key: string): Promise<string | null>;
  /** The client's setup ledger. */
  ledger(): Promise<LedgerRow[]>;
  /** Runs the product's setup again (a release's run), as `runner` would. */
  runSetup(product?: Product): Promise<SetupResult[]>;
}

function refusalOf(error: unknown): Refusal {
  const e = error as Refusal;
  return { code: e.code, message: e.message, details: e.details };
}

function actor(name: string, id: string, call: Actor["call"]): Actor {
  return {
    name,
    id,
    call,
    async refused(op, input, options) {
      try {
        await call(op, input, options);
      } catch (error) {
        return refusalOf(error);
      }
      throw new Error(`${name} expected ${op} to be refused, and it was not`);
    },
  };
}

/** The setup entries' results that are not `outcome`, keyed for an error message. */
function others(results: readonly SetupResult[], outcomes: readonly string[]): string[] {
  return results
    .filter((r) => !outcomes.includes(r.outcome))
    .map((r) => `${r.key}: ${r.outcome}${r.reason ? ` (${r.reason})` : ""}`);
}

/** The product `id` names, or the product given. */
function productOf(id: string | Product): Product {
  if (typeof id !== "string") return id;
  const product = productById(id);
  if (!product) throw new Error(`No product ${id}`);
  return product;
}

/**
 * A new business on the product `id`: its packs installed, its setup dry-run, run and run again
 * (every entry applied, then unchanged; anything else throws with the entry's key), the business's
 * own `edits`, its demo when asked for, and its people. Call it once per test file, in
 * `beforeAll` (give the hook a few minutes: installing a product's packs is slow).
 */
export async function productHost(
  id: string | Product,
  options: ProductHostOptions = {},
): Promise<ProductHost> {
  const product = productOf(id);
  const rt = await runtime();
  await rt.deploy(product);
  const owner = await rt.staffAccount("Owner", "admin");
  const asStaff =
    (who: StaffHandle): Actor["call"] =>
    async <T>(op: string, input?: unknown, o?: CallOptions) =>
      (await rt.callAsStaff(who, op, input ?? {}, o?.at)) as T;
  const admin = actor("admin", owner.id, asStaff(owner));
  await admin.call("settings.update", {
    timezone: options.timezone ?? "Australia/Sydney",
    baseCurrency: options.currency ?? "AUD",
  });

  // Setup on the new business: by simulation first, then for real, then again.
  await rt.beginSetup(product.id, "new");
  const dryRun = await rt.dryRunSetup(product);
  const failedDry = others(dryRun, ["applied", "deferred"]);
  if (failedDry.length) throw new Error(`${product.id}'s setup dry run: ${failedDry.join("; ")}`);
  const first = options.upgradesLater ? withoutUpgrades(product) : product;
  const run = (await rt.runSetup(first)).results;
  const failed = others(run, ["applied"]);
  if (failed.length) throw new Error(`${product.id}'s setup: ${failed.join("; ")}`);
  const again = (await rt.runSetup(first)).results;
  const changed = others(again, ["unchanged"]);
  if (changed.length) throw new Error(`${product.id}'s setup run twice: ${changed.join("; ")}`);

  const ledger = () => rt.ledger(product.id);
  const setupId = async (key: string) => (await ledger()).find((r) => r.key === key)?.id ?? null;
  await applyEdits(product, admin, setupId, options.edits ?? {});

  const demo = options.demo ? await loadDemo(product, admin, rt) : null;

  const staffAccount = await rt.staffAccount("Staff", "member");
  const staff = actor("staff", staffAccount.id, asStaff(staffAccount));
  const roles: Record<string, Actor> = {};
  const available = await admin.call<{ items: { name: string }[] }>("user.packRoles", {});
  for (const role of available.items) {
    const key = role.name.split(".")[1] as string;
    const account = await rt.staffAccount(`Role ${key}`, "member");
    await admin.call("user.setPackRole", { id: account.id, role: role.name });
    roles[key] = actor(key, account.id, asStaff(account));
  }

  let customers = 0;
  return {
    product,
    setup: { dryRun, run, again },
    admin,
    staff,
    roles,
    demo,
    ledger,
    setupId,
    async customer(label = "customer") {
      customers += 1;
      const made = await rt.customerAccount(owner, `${label}${customers}`);
      const call: Actor["call"] = async <T>(op: string, input?: unknown, o?: CallOptions) =>
        (await rt.callAsCustomer(made, op, input ?? {}, o?.at)) as T;
      return {
        ...actor("customer", made.personId, call),
        personId: made.personId,
        email: made.email,
      };
    },
    async runSetup(next = product) {
      return (await rt.runSetup(next)).results;
    },
  };
}

/** `product` as a release before its upgrade entries shipped. */
export function withoutUpgrades(product: Product): Product {
  return { ...product, setup: (product.setup ?? []).filter((e) => !e.upgrade) };
}

/**
 * A business's edits to every set-up record it can edit by hand: the first plain text value of
 * each `record` entry (a name, a title), with " (ours)" added. What the product test runs the
 * upgrade entries against.
 */
export function editEverySetUpRecord(product: Product): Record<string, SetupEdit> {
  const edits: Record<string, SetupEdit> = {};
  for (const entry of product.setup ?? []) {
    if (entry.upgrade || setupKind(entry) !== "record") continue;
    const values = (entry as Extract<SetupEntry, { record: unknown }>).record.values;
    const text = Object.entries(values).find(([, v]) => typeof v === "string");
    if (text) edits[entry.key] = { [text[0]]: `${text[1]} (ours)` };
  }
  return edits;
}

/** Applies the business's own edits to its set-up records, by setup key. */
async function applyEdits(
  product: Product,
  admin: Actor,
  setupId: (key: string) => Promise<string | null>,
  edits: Readonly<Record<string, SetupEdit>>,
): Promise<void> {
  const entries = new Map((product.setup ?? []).map((e) => [e.key, e] as const));
  for (const [key, edit] of Object.entries(edits)) {
    const entry = entries.get(key);
    if (!entry || setupKind(entry) !== "record") {
      throw new Error(`edits.${key}: not a record entry of ${product.id}'s setup`);
    }
    const object = (entry as Extract<SetupEntry, { record: unknown }>).record.object;
    const id = await setupId(key);
    if (!id) throw new Error(`edits.${key}: setup made no record`);
    if (edit === "delete") await admin.call("record.delete", { object, id });
    else await admin.call("record.update", { object, id, values: edit });
  }
}

/** Loads the product's demo as the admin who pressed Load, a part at a time until done. */
async function loadDemo(product: Product, admin: Actor, rt: HarnessRuntime): Promise<DemoLoad> {
  for (let i = 0; i < 400; i++) {
    const job = await admin.call<DemoLoad & { error: string | null; waiting?: boolean }>(
      "demo.step",
      { dataset: product.id },
    );
    if (job.error)
      throw new Error(`${product.id}'s demo stopped at ${job.done}/${job.total}: ${job.error}`);
    if (job.state === "loaded") return job;
    if (job.waiting) await rt.wait(1_000);
  }
  throw new Error(`${product.id}'s demo never finished`);
}
