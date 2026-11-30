// What a demo dataset is: the operations that make it, in order, as plain data. Core's demo job
// (`demo.step`, packages/core/src/operations/demo.ts) runs them a budget at a time, through the
// pipeline, as the admin who pressed "Load", so every behaviour, allowance and audit row is the
// host's own. Nothing here touches a table.
//
// A step names its operation and input. An input may hold references to records an earlier step
// made (`{ $ref: key }`), or to a record the host made itself that the job finds (`{ $find }`):
// a class the timetable generated. `at` runs the call on a past clock, so history happens when it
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
  $find: { key: string; object: string; where: Record<string, unknown> };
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
  /** Why the change is wanted: what an assistant's waiting change says to the person. */
  reason?: string;
}

export interface DemoDataset {
  key: string;
  label: string;
  /** What it holds, said in a line on the button. */
  summary: string;
  /** What it leaves empty and why, in words the admin reads once it is loaded. */
  gaps: string[];
  /**
   * How Clear frees a record that still holds something before deleting it, by object, as staff
   * would: while `field` holds one of `from`, either move it `to` a state (a booking still booked
   * is cancelled, giving its place back) or `call` an operation (a pass is voided with
   * Memberships' own tool), whose input's "$id" is the record's id.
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

export const isMe = (v: unknown): v is Me =>
  typeof v === "object" && v !== null && (v as Me).$me === true;

export const isRef = (v: unknown): v is Ref =>
  typeof v === "object" && v !== null && typeof (v as Ref).$ref === "string";

export const isFind = (v: unknown): v is Find =>
  typeof v === "object" && v !== null && typeof (v as Find).$find === "object";
