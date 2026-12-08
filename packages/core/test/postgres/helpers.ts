// test/helpers.ts for a test file that runs on Postgres (stage 67 step 1, vitest.postgres.config.ts):
// the same names, over the file's schema on the Postgres handle instead of env.DB. Only what the
// files run on Postgres so far use; step 4 makes one set of helpers for both.
import { sql } from "kysely";
import type { ActingUser, Actor, InvocationContext, Role } from "../../src/index.ts";
import { newId } from "../../src/index.ts";
import { db } from "./schema.ts";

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
  await db.batch([
    sql`INSERT INTO core_user (id, name, email, email_verified, role, created_at, updated_at)
        VALUES (${id}, ${`${role} user`}, ${email}, true, ${role}, ${now}, ${now})`.compile(
      db.query,
    ),
  ]);
  return { id, email, name: `${role} user`, role };
}

export function context(
  user: ActingUser,
  overrides: Partial<InvocationContext> & { actor?: Actor } = {},
): InvocationContext {
  return { actor: "human", user, origin: { surface: "ui" }, db, ...overrides };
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
