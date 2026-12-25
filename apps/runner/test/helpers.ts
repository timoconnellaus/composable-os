// Helpers for runtime tests: real Postgres, the real extension workspace DO and Worker Loader.

import {
  type ActingUser,
  type Actor,
  type CustomerPrincipal,
  type InvocationContext,
  invokeByName,
  newId,
  type OutsideInvocationContext,
} from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { automationHost } from "../src/automations/host.ts";
import { extensionHost } from "../src/runner.ts";
import { rawSql, statementsDuring } from "./database.ts";

export const db = env.DB;
export const host = extensionHost(env);

let counter = 0;
export function unique(prefix = "t"): string {
  counter += 1;
  return `${prefix}${Date.now().toString(36)}${counter}`;
}

export async function createAdmin(): Promise<ActingUser> {
  const id = newId("user");
  const email = `${unique("admin")}@example.com`;
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_user (id, name, email, email_verified, created_at, updated_at, role) VALUES (?, 'Admin', ?, TRUE, ?, ?, 'admin')",
    id,
    email,
    now,
    now,
  );
  return { id, email, name: "Admin", role: "admin" };
}

/**
 * A Person, made by `staff`, with a verified customer account at `<label…>@<domain>`: the row a
 * customer's first sign-in writes. Its principal and its address.
 */
export async function newCustomer(
  staff: InvocationContext,
  label: string,
  { domain = "members.test", givenName }: { domain?: string; givenName?: string } = {},
): Promise<{ principal: CustomerPrincipal; email: string }> {
  const tag = unique(label).toLowerCase();
  const email = `${tag}@${domain}`;
  const person = (await invokeByName(
    "person.create",
    { givenName: givenName ?? `Given-${tag}`, emails: [{ email }] },
    staff,
  )) as { id: string };
  const customerId = `cus_${tag}`;
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_customer (id, person_id, email, email_verified, created_at, updated_at) VALUES (?, ?, ?, TRUE, ?, ?)",
    customerId,
    person.id,
    email,
    now,
    now,
  );
  return { principal: { kind: "customer", customerId, personId: person.id }, email };
}

/**
 * What a call that must be refused was refused with: its code, message and details, and the inner
 * code of a tool's refusal.
 */
export async function refusal(call: Promise<unknown>) {
  try {
    await call;
  } catch (error) {
    const e = error as { code?: string; message?: string; details?: Record<string, unknown> };
    return { code: e.code, message: e.message, inner: e.details?.code, details: e.details };
  }
  throw new Error("expected a refusal");
}

/** A staff user with the member role. */
export async function createMember(): Promise<ActingUser> {
  const user = await createAdmin();
  await rawSql.run("UPDATE core_user SET role = 'member' WHERE id = ?", user.id);
  return { ...user, role: "member" };
}

export function context(
  user: ActingUser,
  overrides: Partial<InvocationContext> & { actor?: Actor } = {},
): InvocationContext {
  return {
    actor: "human",
    user,
    origin: { surface: "ui" },
    db,
    extensionHost: host,
    automationHost: automationHost(env),
    ...overrides,
  };
}

export function call<T = unknown>(user: ActingUser, name: string, input: unknown): Promise<T> {
  return invokeByName(name, input, context(user)) as Promise<T>;
}

/** Installs a runtime extension from `files` and returns the install result. */
export function install(user: ActingUser, id: string, files: Record<string, string>) {
  return call<{ id: string; commit: string; version: string; changes: unknown[] }>(
    user,
    "extension.install",
    { id, files },
  );
}

export async function extensionRow(id: string) {
  return db.query
    .selectFrom("core_extensions")
    .selectAll()
    .where("id", "=", id)
    .executeTakeFirstOrThrow();
}

export async function auditFor(operation: string, userId: string) {
  const results = await rawSql.all<{
    actor: string;
    outcome: string;
    user_id: string;
    origin: string;
    error: string | null;
  }>(
    "SELECT actor, outcome, user_id, origin, error FROM core_audit WHERE operation = ? AND user_id = ? ORDER BY at, id",
    operation,
    userId,
  );
  return results;
}

/** Source of a small extension; `body` goes inside defineExtension({...}). */
export function source(
  id: string,
  body: string,
  version = "1.0.0",
  extra = "",
): Record<string, string> {
  return {
    "index.ts": `import { defineExtension, defineTool, z } from "@composable-os/sdk";
${extra}
export default defineExtension({
  id: "${id}",
  version: "${version}",
  contractVersion: 1,
  ${body}
});
`,
  };
}

/** How many statements `call` runs (each is one query, on either run), and "ok" or its refusal. */
export async function queriesOf(
  call: () => Promise<unknown>,
): Promise<{ queries: number; outcome: string }> {
  let outcome = "";
  const statements = await statementsDuring(async () => {
    outcome = await call().then(
      () => "ok",
      (e: { code?: string }) => String(e.code),
    );
  });
  return { queries: statements.length, outcome };
}

/**
 * `queriesOf` for a read whose statements cannot be counted on a handle of its own (an extension
 * tool's reads, which the runner's host makes over `env.DB` itself): the file's handle also carries
 * whatever runs beside the call, such as an automation run that a record event queued earlier
 * starts (the queue delivers it within seconds), and a single reading can catch one. Reads until
 * two readings in a row agree and returns that one, so `call` must be safe to repeat. Where the
 * call takes a `db`, count on `meterDatabase()`'s handle instead (today.test.ts).
 */
export async function steadyQueriesOf(
  call: () => Promise<unknown>,
  tries = 6,
): Promise<{ queries: number; outcome: string }> {
  let last = await queriesOf(call);
  const readings = [last.queries];
  for (let i = 1; i < tries; i++) {
    const next = await queriesOf(call);
    readings.push(next.queries);
    if (next.outcome === last.outcome && next.queries === last.queries) return next;
    last = next;
  }
  throw new Error(`No two readings in a row agreed: ${readings.join(", ")} statements`);
}

/** Calls an operation in `ctx`, staff or outside, and returns its output as `T`. */
export function run<T = Record<string, unknown>>(
  name: string,
  input: unknown,
  ctx: InvocationContext | OutsideInvocationContext,
): Promise<T> {
  return invokeByName(name, input, ctx) as Promise<T>;
}

/**
 * A membership plan with one price a month, as `staff`: the plan, then its price's record (stage
 * 151). Its id. Of `values`, `price` is the amount, in the major unit.
 */
export async function createMonthlyPlan(
  staff: InvocationContext,
  { price, ...values }: Record<string, unknown> & { price: number },
): Promise<string> {
  const make = async (object: string, of: Record<string, unknown>) =>
    ((await invokeByName("record.create", { object, values: of }, staff)) as { id: string }).id;
  const plan = await make("memberships.plan", values);
  await make("memberships.price", { plan, amount: price, unit: "month", count: 1 });
  return plan;
}
