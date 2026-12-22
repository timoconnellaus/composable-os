// Stage 61 steps 4 to 6: what the accounting tests share. The fake books (packages/gatekeeper-
// accounting, served by the connections process's accounting module) are connected for the org and bound, the sync is on with a start date, and the
// runner reaches them through the real integration host as the host (`callAsHost`, purpose
// `accounting`). Entries are queued as steps 5 and 6 will queue them (`queuePost`), with the
// mapping's keys where the books' refs go.
import {
  type ActingUser,
  type Actor,
  invokeByName,
  type QueuePostInput,
  queuePost,
  type RunnerDeps,
  runAccounting,
} from "@composable-os/core";
import type { CrmDb } from "@composable-os/db";
import { env as testEnv } from "@composable-os/db/testing/env";
import { type FakeBooksControl, fakeBooksControl } from "../src/connections/modules/accounting.ts";
import { integrationRuntime } from "../src/integrations/runtime.ts";
import { rawSql } from "./database.ts";
import { createAdmin, unique } from "./helpers.ts";

const env = testEnv as unknown as Env;

export const integrations = integrationRuntime(env);

/** The fake books' controls, as a bookkeeper (or a failing network) would use them. */
export interface FakeRecord {
  ref: string;
  kind: string;
  reference: string | null;
  date: string;
  voided: boolean;
  document?: string;
  input: Record<string, unknown> & { text?: string; date?: string; lines?: { text: string }[] };
}
type Control = Record<string, (...args: unknown[]) => Promise<unknown>>;
async function control(name: string, method: string, args: unknown[]): Promise<unknown> {
  const c = (await fakeBooksControl(env.DB, name)) as unknown as Control;
  return c[method]?.(...args);
}
/** The controls of the fake books bound as a name, each call finding them then. */
export const books = {
  reset: (name: string, overrides?: { baseCurrency?: string; lockDate?: string | null }) =>
    control(name, "reset", [overrides ?? {}]) as Promise<void>,
  failNext: (
    name: string,
    method: string,
    failure: { refuse: string } | "unknown" | "unknown_after_write",
  ) => control(name, "failNext", [method, failure]) as Promise<void>,
  writesOf: (name: string, reference: string) =>
    control(name, "writesOf", [reference]) as Promise<number>,
  setLockDate: (name: string, date: string | null) =>
    control(name, "setLockDate", [date]) as Promise<void>,
  setUnavailable: (name: string, on: boolean) =>
    control(name, "setUnavailable", [on]) as Promise<void>,
  setLookupLag: (name: string, lookups: number) =>
    control(name, "setLookupLag", [lookups]) as Promise<void>,
  hangNext: (name: string, ms: number) => control(name, "hangNext", [ms]) as Promise<void>,
  recordPaymentInBooks: (name: string, document: string, amount: number, date: string) =>
    control(name, "recordPaymentInBooks", [document, amount, date]) as Promise<string>,
  state: (name: string) =>
    control(name, "state", []) as Promise<{
      records: FakeRecord[];
      writes: Record<string, number>;
    }>,
};
export type { FakeBooksControl };

export const ZONE = "Australia/Sydney";
export const START = "2026-11-01";

export interface Books {
  admin: ActingUser;
  name: string;
  connectionId: string;
  resource: string;
}

export type Caller = { actor: Actor; user: ActingUser };

/** Calls an operation as `actor` (a person at the screen by default). */
export function op<T>(
  name: string,
  input: unknown,
  user: ActingUser,
  actor: Actor = "human",
  db: CrmDb = env.DB,
): Promise<T> {
  const origin =
    actor === "extension"
      ? { surface: "extension" as const, extensionId: "x" }
      : actor === "assistant"
        ? { surface: "assistant" as const, sessionId: "ath_accounting" }
        : actor === "mcp"
          ? { surface: "mcp" as const, clientId: "c", clientName: "T", sessionId: "cap_accounting" }
          : actor === "automation"
            ? { surface: "automation" as const, automationId: "x.accounting" }
            : { surface: "ui" as const };
  return invokeByName(name, input, { actor, user, origin, db, integrations }) as Promise<T>;
}

async function setting(key: string, value: unknown): Promise<void> {
  await rawSql.run(
    "INSERT INTO core_settings (key, value, updated_at) VALUES (?, ?, 'now') ON CONFLICT (key) DO UPDATE SET value = excluded.value",
    key,
    JSON.stringify(value),
  );
}

/** The accounts and tax rate the fake books keep, mapped as a person would from their lists. */
const MAPPING = [
  { kind: "clearing", booksRef: "acc-clearing", booksName: "Card clearing" },
  { kind: "bank", booksRef: "acc-bank", booksName: "Business account" },
  { kind: "fees", booksRef: "acc-fees", booksName: "Card fees" },
  {
    kind: "category",
    hostKey: "memberships",
    booksRef: "acc-memberships",
    booksName: "Memberships",
  },
  { kind: "tax", hostKey: "gst", booksRef: "tax-gst", booksName: "GST on income" },
] as const;

/**
 * The fake books, connected and bound, chosen as the books by a human admin, mapped, with a
 * start date, and on. Approval is over (`approved` days) unless a test puts it back on.
 */
export async function connectBooks(
  options: { approved?: boolean; map?: boolean } = {},
): Promise<Books> {
  const admin = await createAdmin();
  await setting("org_timezone", ZONE);
  await setting("order_currency", "AUD");
  const name = unique("outbox")
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "-")
    .slice(0, 40);
  await op("integration.setVendor", { vendor: "accounting-fake", enabled: true }, admin);
  const created = await op<{ connection: { id: string } }>(
    "connection.create",
    { vendor: "accounting-fake", scope: "org" },
    admin,
  );
  const bound = await op<{ resource: { key: string } }>(
    "connection.bindResource",
    { id: created.connection.id, url: `accounting-fake://books/${name}` },
    admin,
  );
  await op(
    "accounting.settings.update",
    {
      books: { connectionId: created.connection.id, resource: bound.resource.key },
      startDate: START,
      enabled: true,
    },
    admin,
  );
  if (options.map !== false) {
    for (const row of MAPPING) await op("accounting.map.set", row, admin);
  }
  if (options.approved !== false) {
    await rawSql.run("UPDATE core_accounting_settings SET approved_days = approve_until");
  }
  return { admin, name, connectionId: created.connection.id, resource: bound.resource.key };
}

/**
 * Leaves the outbox and the books as a fresh test wants them: the fake books empty and up, and
 * every entry earlier tests left unsent skipped (an entry is never deleted), so none holds the
 * next test's up.
 */
export async function clearOutbox(b: Books): Promise<void> {
  await books.reset(b.name);
  const at = new Date().toISOString();
  await rawSql.batch([
    // An entry the host knows was applied is in the books: it is only ever sent (never skipped).
    rawSql.statement(
      "UPDATE core_accounting_post SET state = 'sent', books_ref = 'cleared', sent_at = ? WHERE applied_at IS NOT NULL AND state NOT IN ('sent', 'skipped')",
      at,
    ),
    rawSql.statement("UPDATE core_accounting_post SET state = 'unknown' WHERE state = 'sending'"),
    rawSql.statement("UPDATE core_accounting_post SET state = 'queued' WHERE state = 'unknown'"),
    rawSql.statement(
      "UPDATE core_accounting_post SET state = 'skipped', skipped_by = 'test', skipped_at = ?, skip_reason = 'cleared between tests' WHERE state NOT IN ('sent', 'skipped')",
      at,
    ),
    rawSql.statement(
      "UPDATE core_accounting_settings SET approved_days = approve_until, blocked = NULL, daily_date = '2099-12-31', automatic_told_at = coalesce(automatic_told_at, ?)",
      at,
    ),
  ]);
}

let counter = 0;
/** A source id, unique in the test run. */
export const source = (prefix = "s") => `${prefix}${Date.now().toString(36)}${++counter}`;

/** A balanced summary for `day`: memberships and their tax against the clearing account. */
export function summaryEntry(
  b: Books,
  day: string,
  {
    net = 1000,
    sourceId = source("day"),
    dependsOn,
  }: {
    net?: number;
    sourceId?: string;
    dependsOn?: string;
  } = {},
): QueuePostInput {
  const tax = net / 10;
  return {
    connectionId: b.connectionId,
    kind: "summary",
    sourceKind: "day",
    sourceId,
    belongsDate: day,
    amount: net + tax,
    lines: [
      { account: { map: "clearing" }, taxRate: null, net: net + tax, tax: 0, text: "Card sales" },
      {
        account: { map: "category", key: "memberships" },
        taxRate: { map: "tax", key: "gst" },
        net: -net,
        tax: -tax,
        text: "Memberships",
      },
    ],
    body: { text: `Card sales for ${day}` },
    ...(dependsOn ? { dependsOn } : {}),
  };
}

export async function queue(input: QueuePostInput, now = new Date().toISOString()) {
  const queued = await queuePost(env.DB.query, input, now);
  if (!queued) throw new Error("not queued");
  return queued;
}

/** One run of the runner at `at`, through the real integration host. */
export function runAt(at: string | Date, extra: Partial<RunnerDeps> = {}) {
  const when = typeof at === "string" ? new Date(at) : at;
  return runAccounting({
    db: env.DB.query,
    integrations,
    clock: () => when,
    ...extra,
  });
}

export interface PostRow {
  id: string;
  state: string;
  applied_at: string | null;
  lookups: number;
  unknowns: number;
  pending_action_id: string | null;
  detail: string | null;
  body: string;
  reference: string;
  attempts: number;
  next_attempt_at: string | null;
  error_code: string | null;
  error_text: string | null;
  books_ref: string | null;
  carries_date: string;
  belongs_date: string;
  request: string | null;
}

export async function post(id: string): Promise<PostRow> {
  const row = await rawSql.first<PostRow>("SELECT * FROM core_accounting_post WHERE id = ?", id);
  if (!row) throw new Error(`no post ${id}`);
  return row;
}

export const minutes = (iso: string, n: number) =>
  new Date(Date.parse(iso) + n * 60_000).toISOString();

/** What a call that must be refused was refused with. */
export async function refusal(call: Promise<unknown>) {
  try {
    await call;
  } catch (error) {
    const e = error as { code?: string; message?: string; details?: Record<string, unknown> };
    return { code: e.code, message: e.message, details: e.details };
  }
  throw new Error("expected a refusal");
}

type HostCall = NonNullable<typeof integrations.callAsHost>;

/**
 * The real integration runtime with the host's call changed for writes only (`postSummary` and
 * the rest): what an integration host could answer that the fake books cannot be made to (an
 * applied action without its ref, a configuration error, an entry left in Approvals).
 */
export function changedWrites(
  change: (input: Parameters<HostCall>[0], real: HostCall) => ReturnType<HostCall>,
) {
  const real = integrations.callAsHost?.bind(integrations) as HostCall;
  return new Proxy(integrations, {
    get(target, key, receiver) {
      if (key !== "callAsHost") return Reflect.get(target, key, receiver);
      return (input: Parameters<HostCall>[0]) =>
        input.method.startsWith("post") || input.method === "upsertContact"
          ? change(input, real)
          : real(input);
    },
  });
}

export async function writesAt(b: Books, reference: string): Promise<number> {
  return books.writesOf(b.name, reference);
}

export async function noticesTitled(user: ActingUser, title: string): Promise<number> {
  const row = await rawSql.first<{ n: number }>(
    "SELECT count(*) AS n FROM core_notifications WHERE user_id = ? AND title = ?",
    user.id,
    title,
  );
  return row?.n ?? 0;
}

/** A payout as step 5 will queue it: clearing to the bank (a `postTransfer`, apart from summaries). */
export function transferEntry(b: Books, day: string, amount = 1000): QueuePostInput {
  return {
    connectionId: b.connectionId,
    kind: "transfer",
    sourceKind: "payout",
    sourceId: source("po"),
    belongsDate: day,
    amount,
    body: {
      text: `Payout of ${day}`,
      clearingAccount: { map: "clearing" },
      bankAccount: { map: "bank" },
      amount,
    },
  };
}
