// Test helpers: users with each role and invocation contexts over the test run's database
// (test/database.ts: the D1 binding, or the file's schema on Postgres).
import { jsonColumn } from "@composable-os/db";
import { generateSeed, type SeedOptions } from "@composable-os/db/seed";
import type { ActingUser, Actor, InvocationContext, Role } from "../src/index.ts";
import { newId } from "../src/index.ts";
import { db, dialect, rawSql } from "./database.ts";

export { db };

let counter = 0;
/** A string unique within this test run, for emails, names and domains. */
export function unique(prefix = "t"): string {
  counter += 1;
  return `${prefix}${Date.now().toString(36)}${counter}`;
}

/** Inserts a user with `role` and returns it as an ActingUser. */
export async function createUser(role: Role): Promise<ActingUser> {
  const id = newId("user");
  const email = `${unique(role)}@example.com`;
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_user (id, name, email, email_verified, created_at, updated_at) VALUES (?, ?, ?, true, ?, ?)",
    id,
    `${role} user`,
    email,
    now,
    now,
  );
  // The first user of a database becomes admin by trigger; pin the role we asked for.
  await rawSql.run("UPDATE core_user SET role = ? WHERE id = ?", role, id);
  return { id, email, name: `${role} user`, role };
}

export function context(
  user: ActingUser,
  overrides: Partial<InvocationContext> & { actor?: Actor } = {},
): InvocationContext {
  return { actor: "human", user, origin: { surface: "ui" }, db, ...overrides };
}

export async function setPreset(preset: "cautious" | "balanced" | "autonomous") {
  await rawSql.run(
    "UPDATE core_settings SET value = ? WHERE key = 'approval_policy'",
    JSON.stringify({ preset }),
  );
}

export async function auditRows(operation: string, userId: string) {
  const results = await rawSql.all<Record<string, unknown>>(
    "SELECT * FROM core_audit WHERE operation = ? AND user_id = ? ORDER BY at, id",
    operation,
    userId,
  );
  return results;
}

export async function auditChanges(recordId: string) {
  const results = await rawSql.all<{
    action: string;
    diff: unknown;
    operation: string;
    object_type: string;
  }>(
    "SELECT c.*, a.operation FROM core_audit_changes c JOIN core_audit a ON a.id = c.audit_id WHERE c.record_id = ? ORDER BY c.id",
    recordId,
  );
  return results.map((row) => ({ ...row, diff: jsonColumn<Record<string, unknown>>(row.diff) }));
}

export async function timeline(objectType: string, recordId: string) {
  const results = await rawSql.all<{
    type: string;
    subject: string;
    payload: unknown;
    author_user_id: string;
  }>(
    `SELECT a.* FROM core_activity a JOIN core_activity_links l ON l.activity_id = a.id
     WHERE l.object_type = ? AND l.record_id = ? ORDER BY a.id`,
    objectType,
    recordId,
  );
  return results.map((row) => ({
    ...row,
    payload: jsonColumn<Record<string, unknown>>(row.payload),
  }));
}

/** The error a call that must be refused was refused with. */
export async function refusal(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return error as { code: string; message: string; details: Record<string, unknown> };
  }
  throw new Error("expected a refusal");
}

/**
 * Seeds the run's database (`@composable-os/db/seed`'s statements, in a form D1 and Postgres
 * both run), 20 statements a batch. Returns the record counts.
 */
export async function seed(options: SeedOptions = {}) {
  const { statements, dealStatements, counts } = generateSeed({
    ...options,
    dialect: dialect === "postgres" ? "postgres" : "sqlite",
  });
  const all = [...statements, ...dealStatements];
  for (let i = 0; i < all.length; i += 20) {
    await rawSql.batch(all.slice(i, i + 20).map((sql) => rawSql.statement(sql)));
  }
  return counts;
}
