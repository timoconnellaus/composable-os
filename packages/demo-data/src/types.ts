// What a demo dataset is: the operations that make it, in order, as plain data. Core's demo job
// (`demo.step`, packages/core/src/operations/demo.ts) runs them a budget at a time, through the
// pipeline, as the admin who pressed "Load", so every behaviour, allowance and audit row is the
// host's own. Nothing here touches a table.
//
// A step names its operation and input. An input may hold references to records an earlier step
// made (`{ $ref: key }`), to a record the host made itself that the job finds (`{ $find }`): a
// class the timetable generated, or to a set-up record the product's setup made (`{ $setup }`,
// stage 91 Part G): the demo runs on top of setup and makes no set-up record of its own. `at` runs the call on a past clock, so history happens when it
// happened (booked two days before a class eight weeks ago, ticked during it), with the host's
// windows and allowances as they were then.

/** The id of the record an earlier step made under this key. */
export interface Ref {
  $ref: string;
}

/**
 * A record the host made (not a step), found by exact field values (`record.list`), kept under
 * `key` once found so a re-run and Clear know it. `where` values may themselves be refs.
 */
export interface Find {
  /**
   * `kept`: a record the demo only uses, never made (a delivery option the pack seeded): Clear
   * leaves it.
   */
  $find: { key: string; object: string; where: Record<string, unknown>; kept?: true };
}

/**
 * A record the client's product's setup made (stage 91 Part G, ADR 1160): its `record` entry by
 * key, read from the client's setup ledger (`core_product_setup`). The demo job keeps it as used,
 * never made, so Clear leaves it. Where setup made nothing here (a business already running when
 * the entry shipped, or one that deleted the record), the job makes the entry's record itself, as
 * the entry says, and Clear removes that one.
 */
export interface SetupRef {
  $setup: string;
}

/** The id of the staff account that pressed Load (a coach profile that is theirs). */
export interface Me {
  $me: true;
}

/**
 * Who makes the call: the admin who pressed Load (default); the host's own step (its timetable
 * generating classes); or the assistant asking for the admin (a change that waits for a person:
 * what "Waiting for you" shows).
 */
export type DemoActor = "admin" | "host" | "assistant";

export interface DemoStep {
  /** Unique in the dataset: what the job records it made under, and what refs name. */
  key: string;
  /** The operation (`person.create`, `x.bookings.bookFor`, `record.import`). */
  op: string;
  input: unknown;
  /** The clock the call runs on (ISO), for history; absent, now. */
  at?: string;
  actor?: DemoActor;
  /**
   * What the step makes, read from its output: `object` and the output's id field (default `id`).
   * A `record.import` step makes each of its records, keyed by their keys. Absent: the step
   * makes nothing Clear must remove (a tick, a state move, a generated batch).
   */
  makes?: { object: string; idField?: string };
  /** A refusal the step may meet and still go on (a full class, a window): its result values. */
  tolerate?: string[];
  /**
   * Steps next to each other with the same word here depend on none of the others, so the job may
   * run a few of them at once.
   */
  together?: string;
  /** Why the change is wanted: what an assistant's waiting change says to the person. */
  reason?: string;
  /**
   * A paid part (a subscription, an order): run only when the demo's payments are the pretend
   * provider (`PAYMENTS_STEP`); skipped, and said in the result, when a real provider is connected.
   */
  paid?: true;
  /**
   * After the call, pay the checkout it opened (its output's `url`) through the pretend provider,
   * as the page's Pay does: the provider's verified events then make what a payment makes.
   */
  pay?: true;
}

/**
 * The step that readies the demo's payments: connects the pretend (fake) provider when the client
 * has no payments connection, and sets the order settings a sale needs when they are unset; or,
 * when a real provider is connected, notes that the paid parts are skipped. Run by the demo job.
 */
export const PAYMENTS_STEP = "demo:payments";

/**
 * Many records of one object at once, as the host (core's `demo.records`): a past class's
 * bookings and then who came, by the object's own rules, without a run of a pack's tool for each.
 * One refused by a rule is left out, and a later `update` of it with it.
 */
export const DEMO_RECORDS_STEP = "demo.records";

/** A step that has the pretend provider fail a person's next charge (a failing payment). */
export const FAIL_CHARGE_STEP = "demo:fail-charge";

export interface DemoDataset {
  /** The product it is the demo of (stage 91 Part G): one dataset per product, by its id. */
  key: string;
  label: string;
  /** What it holds, said in a line on the button. */
  summary: string;
  /** What it leaves empty and why, in words the admin reads once it is loaded. */
  gaps: string[];
  /** Said too when its paid parts were skipped (a real payment provider is connected). */
  paidGap?: string;
  /**
   * How Clear frees a record that still holds something before deleting it, by object, as staff
   * would: while `field` holds one of `from`, either move it `to` a state (a booking still booked
   * is cancelled, giving its place back) or `call` an operation (a pass is voided with
   * Memberships' own tool), whose input's "$id" is the record's id and
   * "$values.event" what its field `event` holds.
   */
  release?: Record<
    string,
    {
      field: string;
      from: string[];
      to?: string;
      call?: { op: string; input: Record<string, unknown> };
    }[]
  >;
  /** The operations to run, in order, for this anchor day, zone and seed. */
  steps(options: DemoOptions): DemoStep[];
}

export interface DemoOptions {
  /** The local date the dataset's dates are relative to (YYYY-MM-DD): "today". */
  anchor: string;
  /** The business's IANA time zone. */
  timeZone: string;
  /** The business's base currency (ISO 4217): what its prices are in. */
  currency: string;
  seed: number;
}

export const ref = (key: string): Ref => ({ $ref: key });

export const me: Me = { $me: true };

/** The record the product's setup entry `key` made (`SetupRef`). */
export const setup = (key: string): SetupRef => ({ $setup: key });

export const isSetup = (v: unknown): v is SetupRef =>
  typeof v === "object" && v !== null && typeof (v as SetupRef).$setup === "string";

/** Every `$setup` key `steps` name, in the order first named. */
export function setupKeys(steps: readonly DemoStep[]): string[] {
  const keys = new Set<string>();
  const walk = (v: unknown): void => {
    if (isSetup(v)) keys.add(v.$setup);
    else if (Array.isArray(v)) for (const x of v) walk(x);
    else if (v && typeof v === "object") for (const x of Object.values(v)) walk(x);
  };
  for (const step of steps) walk(step.input);
  return [...keys];
}

export const isMe = (v: unknown): v is Me =>
  typeof v === "object" && v !== null && (v as Me).$me === true;

export const isRef = (v: unknown): v is Ref =>
  typeof v === "object" && v !== null && typeof (v as Ref).$ref === "string";

export const isFind = (v: unknown): v is Find =>
  typeof v === "object" && v !== null && typeof (v as Find).$find === "object";
