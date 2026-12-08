// Sign-in on Postgres (stage 67 step 10): the staff, staff-by-code and customer sign-ins through
// the real Better Auth configurations, given a client's handle over a schema of its own built from
// the baseline (packages/db/postgres), as a fleet on Postgres gives them `env.DB`. Better Auth runs
// through its Kysely adapter over the handle's Kysely, and reads its dates back as Dates
// (src/database.ts); the D1 path is the rest of this package's suite.
import { env } from "cloudflare:workers";
import { CORE_SCHEMA_VERSION, onPostgres } from "@composable-os/db";
import { createPostgresCrmDb, createPostgresPool } from "@composable-os/db/postgres";
import { buildSchema, dropBuiltSchema } from "@composable-os/db/testing/postgres-baseline";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  awaitingFirstUser,
  createCustomerAuth,
  createIdentityProvider,
  customerIdentity,
  getBetterAuth,
  type IdentityEnv,
  provideStaffCodes,
  requestStaffCode,
  staffSignInWithCode,
} from "../src/index.ts";

const ORIGIN = "http://localhost:5173";
const schema = `t_${crypto.getRandomValues(new Uint32Array(2)).join("")}`;
const pool = createPostgresPool(env.HYPERDRIVE.connectionString, { max: 4 });
const db = createPostgresCrmDb({ connection: pool, schema });

/** Codes the host would have emailed, by address. */
const sent = new Map<string, string>();

function staffEnv(overrides: Partial<IdentityEnv> = {}): IdentityEnv {
  const e: IdentityEnv = {
    DB: db,
    IDENTITY_PROVIDER: "better-auth",
    BETTER_AUTH_SECRET: "test-secret-test-secret-test-secret-123",
    BETTER_AUTH_URL: ORIGIN,
    ...overrides,
  };
  provideStaffCodes(e, {
    send: async ({ to, code }) => {
      sent.set(to.toLowerCase(), code);
    },
    ready: async () => null,
  });
  return e;
}

const staff = staffEnv();
const provider = createIdentityProvider(staff);

function post(path: string, body: unknown, headers: Record<string, string> = {}) {
  // biome-ignore lint/style/noNonNullAssertion: the Better Auth adapter always has routes.
  return provider.handle!(
    new Request(`${ORIGIN}/api/auth${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: ORIGIN, ...headers },
      body: JSON.stringify(body),
    }),
  ) as Promise<Response>;
}

const cookieOf = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");

const whoIs = (cookie: string) =>
  provider.resolve(new Request(`${ORIGIN}/`, { headers: { cookie } }));

const ADMIN = {
  email: "first@example.com",
  password: "correct-horse-battery",
  name: "First Admin",
};

beforeAll(async () => {
  await buildSchema(env.HYPERDRIVE.connectionString, schema, {
    schemaVersion: CORE_SCHEMA_VERSION,
  });
});

afterAll(async () => {
  await dropBuiltSchema(env.HYPERDRIVE.connectionString, schema);
  await pool.end();
});

describe("staff sign-in on Postgres", () => {
  it("makes the first admin by password, signs in, reads the session and signs out", async () => {
    expect(onPostgres(db)).toBe(true);
    expect(await awaitingFirstUser(db)).toBe(true);

    const signedUp = await post("/sign-up/email", ADMIN);
    expect(signedUp.status).toBe(200);
    const user = await db.query
      .selectFrom("core_user")
      .select(["id", "role", "email_verified", "created_at"])
      .where("email", "=", ADMIN.email)
      .executeTakeFirstOrThrow();
    expect(user.id).toMatch(/^usr_[0-9A-Z]{26}$/);
    expect(user.role).toBe("admin");
    expect(user.email_verified).toBe(false);
    expect(await awaitingFirstUser(db)).toBe(false);

    // Sign-up stays closed after the first person.
    expect((await post("/sign-up/email", { ...ADMIN, email: "second@example.com" })).ok).toBe(
      false,
    );

    const signedIn = await post("/sign-in/email", { email: ADMIN.email, password: ADMIN.password });
    expect(signedIn.status).toBe(200);
    const cookie = cookieOf(signedIn);
    expect(await whoIs(cookie)).toMatchObject({ userId: user.id, email: ADMIN.email, roles: [] });

    const auth = getBetterAuth(staff);
    if (!auth) throw new Error("no Better Auth");
    const session = await auth.api.getSession({ headers: new Headers({ cookie }) });
    expect(session?.user.id).toBe(user.id);
    // Its dates are Dates, read back from timestamptz.
    expect(session?.session.expiresAt).toBeInstanceOf(Date);
    expect(session?.session.expiresAt.getTime()).toBeGreaterThan(Date.now());
    expect(session?.user.createdAt).toBeInstanceOf(Date);

    // A wrong password is refused.
    expect(
      (await post("/sign-in/email", { email: ADMIN.email, password: "wrong-horse-battery" })).ok,
    ).toBe(false);

    const signedOut = await post("/sign-out", {}, { cookie });
    expect(signedOut.status).toBe(200);
    expect(await whoIs(cookie)).toBeNull();
  });

  it("refuses an expired session and a deactivated person", async () => {
    const signedIn = await post("/sign-in/email", { email: ADMIN.email, password: ADMIN.password });
    const cookie = cookieOf(signedIn);
    expect(await whoIs(cookie)).not.toBeNull();
    const user = await db.query
      .selectFrom("core_user")
      .select("id")
      .where("email", "=", ADMIN.email)
      .executeTakeFirstOrThrow();
    await db.batch([
      db.query
        .updateTable("core_session")
        .set({ expires_at: new Date(Date.now() - 60_000).toISOString() })
        .where("user_id", "=", user.id),
    ]);
    expect(await whoIs(cookie)).toBeNull();

    await db.batch([
      db.query
        .updateTable("core_user")
        .set({ deactivated_at: new Date().toISOString() })
        .where("id", "=", user.id),
    ]);
    try {
      expect(
        (await post("/sign-in/email", { email: ADMIN.email, password: ADMIN.password })).ok,
      ).toBe(false);
    } finally {
      await db.batch([
        db.query.updateTable("core_user").set({ deactivated_at: null }).where("id", "=", user.id),
      ]);
    }
  });

  it("signs an invited person in by code, with the invite's grants, and keeps no session", async () => {
    const email = "coach@example.com";
    const now = new Date().toISOString();
    await db.batch([
      db.query.insertInto("core_user_invite").values({
        id: "uin_01JPOSTGRESINVITE000000001",
        email,
        role: "viewer",
        pack_role: "ticketing.door",
        granted_permissions: JSON.stringify(["records.read"]),
        invited_by: "usr_admin",
        created_at: now,
        updated_at: now,
        expires_at: new Date(Date.now() + 86_400_000).toISOString(),
      }),
    ]);
    const auth = getBetterAuth(staff);
    if (!auth) throw new Error("no Better Auth");
    await requestStaffCode(auth, email, new Headers());
    const code = sent.get(email);
    expect(code).toMatch(/^\d{6}$/);

    const signedIn = await staffSignInWithCode(auth, db, email, code as string, new Headers());
    const row = await db.query
      .selectFrom("core_user")
      .select(["id", "role", "pack_role", "granted_permissions"])
      .where("email", "=", email)
      .executeTakeFirstOrThrow();
    expect(signedIn).toEqual({ userId: row.id });
    expect(row).toMatchObject({ role: "viewer", pack_role: "ticketing.door" });
    expect(row.granted_permissions).toEqual(["records.read"]);
    const sessions = await db.query
      .selectFrom("core_session")
      .select((eb) => eb.fn.countAll<number>().as("n"))
      .where("user_id", "=", row.id)
      .executeTakeFirstOrThrow();
    expect(Number(sessions.n)).toBe(0);
    const invite = await db.query
      .selectFrom("core_user_invite")
      .select(["accepted_at", "accepted_user_id"])
      .where("email", "=", email)
      .executeTakeFirstOrThrow();
    expect(invite.accepted_user_id).toBe(row.id);

    // Used once; and no invite, no account.
    expect(await staffSignInWithCode(auth, db, email, code as string, new Headers())).toBeNull();
    expect(
      await staffSignInWithCode(auth, db, "stranger@example.com", "123456", new Headers()),
    ).toBeNull();
  });
});

describe("customer sign-in on Postgres", () => {
  it("signs an invited customer in by code and keeps no session", async () => {
    const codes = new Map<string, string>();
    const customers = customerIdentity(
      createCustomerAuth({
        db,
        secret: "customer-secret-customer-secret-456",
        baseURL: ORIGIN,
        sendCode: async ({ to, code }) => {
          codes.set(to.toLowerCase(), code);
        },
      }),
      db,
    );
    const email = "customer@example.com";
    await db.batch([
      db.query
        .insertInto("core_customer_invite")
        .values({ email, invited_by: "usr_admin", invited_at: new Date().toISOString() }),
    ]);
    await customers.requestCode(email, new Headers());
    const code = codes.get(email);
    expect(code).toMatch(/^\d{6}$/);

    const signedIn = await customers.signInWithCode(email, code as string, new Headers());
    const account = await db.query
      .selectFrom("core_customer")
      .select(["id", "email_verified", "created_at"])
      .where("email", "=", email)
      .executeTakeFirstOrThrow();
    expect(signedIn?.customerId).toBe(account.id);
    expect(account.email_verified).toBe(true);
    const sessions = await db.query
      .selectFrom("core_customer_session")
      .select((eb) => eb.fn.countAll<number>().as("n"))
      .where("customer_id", "=", account.id)
      .executeTakeFirstOrThrow();
    expect(Number(sessions.n)).toBe(0);
    expect(await customers.signInWithCode(email, code as string, new Headers())).toBeNull();
  });
});
