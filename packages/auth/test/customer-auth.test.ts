// Stage 22 step 4 (ADR 0402): customer sign-in, against real Postgres with a fake email-send gatekeeper.
// Acceptance criteria 7 (sessions apart), 10 (sign-in links, creates, refuses to guess, refuses
// erased addresses), 11 (invite only answers the same and sends nothing) and the part of 14 that
// says no client address is stored.
import { env } from "cloudflare:workers";
import {
  type ActingUser,
  type CallIntegration,
  inviteCustomer,
  invoke,
  memoryRateLimit,
  sendCustomerCode,
} from "@composable-os/core";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  CUSTOMER_COOKIE_PREFIX,
  createCustomerAuth,
  createIdentityProvider,
  customerIdentity,
  getCustomerIdentity,
  IdentityConfigError,
} from "../src/index.ts";
import { rawSql } from "./database.ts";

const ORIGIN = "http://localhost:5173";
const STAFF_SECRET = "test-secret-test-secret-test-secret-123";
const CUSTOMER_SECRET = "customer-secret-customer-secret-456";
const CLIENT_IP = "203.0.113.77";
const CLIENT_AGENT = "TestBrowser/9.9 (client agent)";
const db = env.DB;

// The email-send gatekeeper, faked as other tests fake it: every send applies at once.
type Call = Parameters<CallIntegration>[0];
const calls: Call[] = [];
const fakeCall: CallIntegration = async (input) => {
  calls.push(input);
  return { value: { status: "sent" }, pending: [], applied: [{ action: 1 }] };
};
const TARGET = { connectionId: "con_fake", resource: "sender-key" };

const customers = customerIdentity(
  createCustomerAuth({
    db: env.DB,
    secret: CUSTOMER_SECRET,
    baseURL: ORIGIN,
    sendCode: (message) => sendCustomerCode(fakeCall, TARGET, message),
  }),
  env.DB,
);
const staff = createIdentityProvider({
  DB: env.DB,
  IDENTITY_PROVIDER: "better-auth",
  BETTER_AUTH_SECRET: STAFF_SECRET,
  BETTER_AUTH_URL: ORIGIN,
  AUTH_ALLOW_SIGNUP: "true",
});

let admin: ActingUser;
let counter = 0;
const address = (label: string) => `${label}-${Date.now().toString(36)}-${++counter}@example.com`;

function post(path: string, body: unknown, extra: Record<string, string> = {}) {
  return new Request(`${ORIGIN}${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: ORIGIN,
      "x-forwarded-for": CLIENT_IP,
      "cf-connecting-ip": CLIENT_IP,
      "user-agent": CLIENT_AGENT,
      ...extra,
    },
    body: JSON.stringify(body),
  });
}

async function requestCode(email: string) {
  const sentBefore = calls.length;
  const response = await customers.handle(
    post("/api/customer-auth/email-otp/send-verification-otp", { email, type: "sign-in" }),
  );
  if (!response) throw new Error("not a customer route");
  const sent = calls.slice(sentBefore);
  const text = String((sent[0]?.args[0] as { text?: unknown } | undefined)?.text ?? "");
  return {
    status: response.status,
    body: await response.text(),
    sent,
    code: /\b(\d{6})\b/.exec(text)?.[1] ?? null,
  };
}

function cookieOf(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
}

async function signIn(email: string, code: string) {
  const response = await customers.handle(
    post("/api/customer-auth/sign-in/email-otp", { email, otp: code }),
  );
  if (!response) throw new Error("not a customer route");
  return { response, cookie: cookieOf(response) };
}

/** Requests a code and signs in with it. */
async function signInFully(email: string) {
  const { code } = await requestCode(email);
  if (!code) throw new Error(`no code was sent to ${email}`);
  const { response, cookie } = await signIn(email, code);
  expect(response.status).toBe(200);
  const body = (await response.clone().json()) as { account: string; user: { id: string } };
  return { cookie, body };
}

const asRequest = (cookie: string) => new Request(`${ORIGIN}/`, { headers: { cookie } });

async function customerRow(email: string) {
  return rawSql.first<{ id: string; person_id: string | null; link_state: string; status: string }>(
    "SELECT * FROM core_customer WHERE email = ?",
    email,
  );
}

async function setSignup(mode: "open" | "invite_only") {
  await invoke(
    "customer.settings.update",
    { signup: mode },
    {
      actor: "human",
      user: admin,
      origin: { surface: "ui" },
      db,
    },
  );
}

async function createPerson(email: string) {
  return invoke(
    "person.create",
    { givenName: "Pat", familyName: email.split("@")[0], emails: [{ email }] },
    { actor: "human", user: admin, origin: { surface: "ui" }, db },
  );
}

async function erasedHash(email: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(email.trim().toLowerCase()),
  );
  return `sha256:${[...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}

beforeAll(async () => {
  const id = "usr_01JCUSTOMERADMIN000000000A";
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_user (id, name, email, email_verified, created_at, updated_at) VALUES (?, 'Admin', 'admin@org.example', TRUE, ?, ?)",
    id,
    now,
    now,
  );
  await rawSql.run("UPDATE core_user SET role = 'admin' WHERE id = ?", id);
  admin = { id, email: "admin@org.example", name: "Admin", role: "admin" };
});

beforeEach(async () => {
  await setSignup("invite_only");
});

describe("invite only (criterion 11)", () => {
  it("is the default", async () => {
    await rawSql.run("DELETE FROM core_settings WHERE key = 'customer_signup'");
    expect(
      await invoke(
        "customer.settings.get",
        {},
        {
          actor: "human",
          user: admin,
          origin: { surface: "ui" },
          db,
        },
      ),
    ).toMatchObject({ signup: "invite_only", eraseDueDays: 30, emailConnectionId: null });
  });

  it("answers an uninvited address exactly as an invited one, and sends it nothing", async () => {
    const invited = address("invited");
    const stranger = address("stranger");
    await inviteCustomer(db, invited, admin.id);

    const toInvited = await requestCode(invited);
    const toStranger = await requestCode(stranger);
    expect(toStranger.status).toBe(toInvited.status);
    expect(toStranger.body).toBe(toInvited.body);
    expect(toInvited.sent).toHaveLength(1);
    expect(toInvited.code).toMatch(/^\d{6}$/);
    expect(toStranger.sent).toHaveLength(0);

    // Nothing is kept for the stranger, so no code can be guessed into an account.
    const stored = await rawSql.first<{ n: number }>(
      "SELECT COUNT(*) AS n FROM core_customer_verification WHERE identifier LIKE ?",
      `%${stranger}`,
    );
    expect(stored?.n).toBe(0);
    const guessed = await signIn(stranger, "123456");
    expect(guessed.response.ok).toBe(false);
    expect(await customerRow(stranger)).toBeNull();
  });

  it("sends the code through the email-send gatekeeper, stored only as a hash", async () => {
    const email = address("hash");
    await inviteCustomer(db, email, admin.id);
    const { sent, code } = await requestCode(email);
    expect(sent[0]).toMatchObject({
      connectionId: TARGET.connectionId,
      resource: TARGET.resource,
      method: "send",
    });
    expect(sent[0]?.args[0]).toMatchObject({ to: [email] });
    const row = await rawSql.first<{ value: string }>(
      "SELECT value FROM core_customer_verification WHERE identifier = ?",
      `sign-in-otp-${email}`,
    );
    expect(row?.value).toBeTruthy();
    expect(row?.value).not.toContain(code ?? "missing");
  });

  it("sends a code to an address that already has an account", async () => {
    const email = address("returning");
    await inviteCustomer(db, email, admin.id);
    await signInFully(email);
    await rawSql.run("DELETE FROM core_customer_invite WHERE email = ?", email);
    expect((await requestCode(email)).sent).toHaveLength(1);
  });

  it("refuses a disabled account a code, and resolves its session to the public", async () => {
    const email = address("disabled");
    await inviteCustomer(db, email, admin.id);
    const { cookie } = await signInFully(email);
    expect((await customers.resolve(asRequest(cookie))).kind).toBe("customer");
    await rawSql.run("UPDATE core_customer SET status = 'disabled' WHERE email = ?", email);
    expect(await customers.resolve(asRequest(cookie))).toEqual({ kind: "public" });
    expect((await requestCode(email)).sent).toHaveLength(0);
  });

  it("customer.disable and customer.revokeSessions end a session, so it resolves to the public", async () => {
    const staff = { actor: "human", user: admin, origin: { surface: "ui" }, db } as const;
    const email = address("staffops");
    await inviteCustomer(db, email, admin.id);
    const first = await signInFully(email);
    const id = first.body.user.id;
    expect((await customers.resolve(asRequest(first.cookie))).kind).toBe("customer");

    await invoke("customer.revokeSessions", { id }, staff);
    expect(await customers.resolve(asRequest(first.cookie))).toEqual({ kind: "public" });

    const second = await signInFully(email);
    expect((await customers.resolve(asRequest(second.cookie))).kind).toBe("customer");
    await invoke("customer.disable", { id }, staff);
    expect(await customers.resolve(asRequest(second.cookie))).toEqual({ kind: "public" });
    expect((await requestCode(email)).sent).toHaveLength(0);

    // Enabled again, the old session stays ended; a new sign-in works.
    await invoke("customer.enable", { id }, staff);
    expect(await customers.resolve(asRequest(second.cookie))).toEqual({ kind: "public" });
    const third = await signInFully(email);
    expect((await customers.resolve(asRequest(third.cookie))).kind).toBe("customer");
  });
});

// Stage 48 (ADR 0715, amended 2026-11-26): signing in again in place, as the account blocks do
// before a sensitive act, ends the session the browser held, so it does not live on beside it.
describe("signing in again in place ends the session it replaces", () => {
  async function signInWith(email: string, cookie: string, code: string) {
    const response = await customers.handle(
      post("/api/customer-auth/sign-in/email-otp", { email, otp: code }, { cookie }),
    );
    if (!response) throw new Error("not a customer route");
    return { response, cookie: cookieOf(response) };
  }

  it("ends the cookie's session once the new sign-in works; a wrong code ends nothing", async () => {
    const email = address("again");
    await inviteCustomer(db, email, admin.id);
    const first = await signInFully(email);
    expect((await customers.resolve(asRequest(first.cookie))).kind).toBe("customer");

    // A wrong code: refused, and the session it would have replaced still works.
    await requestCode(email);
    const wrong = await signInWith(email, first.cookie, "000000");
    expect(wrong.response.ok).toBe(false);
    expect((await customers.resolve(asRequest(first.cookie))).kind).toBe("customer");

    const { code } = await requestCode(email);
    const again = await signInWith(email, first.cookie, code as string);
    expect(again.response.status).toBe(200);
    expect((await customers.resolve(asRequest(again.cookie))).kind).toBe("customer");
    expect(await customers.resolve(asRequest(first.cookie))).toEqual({ kind: "public" });
    const sessions = await rawSql.first<{ n: number }>(
      "SELECT COUNT(*) AS n FROM core_customer_session WHERE customer_id = ?",
      first.body.user.id,
    );
    expect(sessions?.n).toBe(1);
  });
});

describe("first sign-in links the account (criterion 10)", () => {
  it("links to the one Person with the address", async () => {
    const email = address("one");
    const person = await createPerson(email);
    await inviteCustomer(db, email, admin.id);
    const { cookie, body } = await signInFully(email);
    expect(body.account).toBe("ready");

    const row = await customerRow(email);
    expect(row).toMatchObject({ person_id: person.id, link_state: "linked", status: "active" });
    expect(row?.id).toMatch(/^cus_[0-9A-Z]{26}$/);
    expect(await customers.resolve(asRequest(cookie))).toEqual({
      kind: "customer",
      customerId: row?.id,
      personId: person.id,
    });
    const audit = await rawSql.first<{ actor: string; result: unknown }>(
      "SELECT actor, user_id, result FROM core_audit WHERE operation = 'customer.link' AND user_id = ?",
      row?.id,
    );
    expect(audit?.actor).toBe("customer");
    expect(audit?.result).toMatchObject({
      linkState: "linked",
      personId: person.id,
      created: false,
    });
  });

  it("creates a Person when none has the address (sign-up open)", async () => {
    await setSignup("open");
    const email = address("new");
    const { cookie, body } = await signInFully(email);
    expect(body.account).toBe("ready");
    const row = await customerRow(email);
    expect(row?.person_id).toMatch(/^per_/);
    const person = await invoke(
      "person.get",
      { id: row?.person_id as string },
      {
        actor: "human",
        user: admin,
        origin: { surface: "ui" },
        db,
      },
    );
    expect(person.emails.map((e) => e.email)).toEqual([email]);
    // Created by the same operation staff use, so it is audited and searchable like any Person.
    // Sign-up is open and nobody invited the address, so it is created for the first admin.
    const created = await rawSql.first<{ actor: string; user_id: string; origin: unknown }>(
      "SELECT actor, user_id, origin FROM core_audit WHERE operation = 'person.create' AND result::text LIKE ?",
      `%${row?.person_id}%`,
    );
    expect(created).toMatchObject({ actor: "automation", user_id: admin.id });
    expect(created?.origin).toMatchObject({
      surface: "system",
      automationId: "customer.link",
    });
    expect((await customers.resolve(asRequest(cookie))).kind).toBe("customer");
  });

  it("links nothing when several people have the address, and notifies the admins", async () => {
    // Live emails are unique, so two live people with one address can only be made by stepping
    // around the index: the case the rule must still not guess at.
    const email = address("several");
    const first = await createPerson(email);
    const second = await createPerson(address("other"));
    await rawSql.run("DROP INDEX core_person_emails_live_email_uq");
    try {
      await rawSql.run(
        "INSERT INTO core_person_emails (id, person_id, email, is_primary, position, created_at) VALUES ('eml_several', ?, ?, FALSE, 1, ?)",
        second.id,
        email,
        new Date().toISOString(),
      );
      await inviteCustomer(db, email, admin.id);
      const { cookie, body } = await signInFully(email);
      expect(body.account).toBe("needs_attention");

      const row = await customerRow(email);
      expect(row).toMatchObject({ person_id: null, link_state: "needs_merge" });
      expect(await customers.resolve(asRequest(cookie))).toEqual({ kind: "public" });
      const notice = await rawSql.first<{ title: string; body: string; link: string }>(
        "SELECT title, body, link FROM core_notifications WHERE user_id = ? AND dedupe_key = ?",
        admin.id,
        `customer.needs_merge:${row?.id}`,
      );
      expect(notice?.title).toBe("A customer account needs a merge");
      expect(notice?.body).toContain("2 people");
      expect([first.id, second.id]).toContain(JSON.parse(notice?.link ?? "{}").id);
    } finally {
      await rawSql.run("DELETE FROM core_person_emails WHERE id = 'eml_several'");
      await rawSql.run(
        "CREATE UNIQUE INDEX core_person_emails_live_email_uq ON core_person_emails (email) WHERE live",
      );
    }
    // Once staff have merged (here: the duplicate address is gone), the next sign-in links.
    const { body } = await signInFully(email);
    expect(body.account).toBe("ready");
    expect(await customerRow(email)).toMatchObject({ person_id: first.id, link_state: "linked" });
  });

  it("answers a young child's address the same, sends nothing, and tells staff to look (stage 163)", async () => {
    await setSignup("open");
    const email = address("young");
    const child = await createPerson(email);
    const birthDate = `${new Date().getUTCFullYear() - 8}-01-01`;
    await invoke(
      "person.birthDate.set",
      { personId: child.id, birthDate },
      { actor: "human", user: admin, origin: { surface: "ui" }, db },
    );
    const other = await requestCode(address("grown"));
    const refused = await requestCode(email);
    expect(refused).toMatchObject({ status: other.status, body: other.body, sent: [] });
    await requestCode(email);
    const notices = await rawSql.all(
      "SELECT id FROM core_notifications WHERE user_id = ? AND title = 'Someone could not sign in' AND CAST(link AS text) LIKE ?",
      admin.id,
      `%${child.id}%`,
    );
    expect(notices).toHaveLength(1);
  });

  it("refuses an erased address: the same answer, nothing sent, no account", async () => {
    await setSignup("open");
    const email = address("erased");
    const control = await requestCode(address("control"));
    await rawSql.run(
      "INSERT INTO core_erased_address (hash, object_type, erased_at, erased_by) VALUES (?, 'person', ?, NULL)",
      await erasedHash(email),
      new Date().toISOString(),
    );
    const refused = await requestCode(email);
    expect(refused.status).toBe(control.status);
    expect(refused.body).toBe(control.body);
    expect(refused.sent).toHaveLength(0);
    expect((await signIn(email, "123456")).response.ok).toBe(false);
    expect(await customerRow(email)).toBeNull();
  });
});

describe("customer and staff sessions are apart (criterion 7)", () => {
  it("a customer cookie is refused by the staff resolver, under its own name or the staff one", async () => {
    const email = address("apart");
    await inviteCustomer(db, email, admin.id);
    const { cookie } = await signInFully(email);
    expect(cookie).toContain(`${CUSTOMER_COOKIE_PREFIX}.session_token=`);
    expect((await customers.resolve(asRequest(cookie))).kind).toBe("customer");

    expect(await staff.resolve(asRequest(cookie))).toBeNull();
    const renamed = cookie.replaceAll(`${CUSTOMER_COOKIE_PREFIX}.`, "better-auth.");
    expect(await staff.resolve(asRequest(renamed))).toBeNull();
  });

  it("a staff cookie is refused by the customer resolver, under its own name or the customer one", async () => {
    // biome-ignore lint/style/noNonNullAssertion: the Better Auth adapter always has routes.
    const response = await staff.handle!(
      post("/api/auth/sign-up/email", {
        email: address("staff"),
        password: "correct-horse-battery",
        name: "Staff",
      }),
    );
    expect(response?.status).toBe(200);
    const cookie = response ? cookieOf(response) : "";
    expect(await staff.resolve(asRequest(cookie))).not.toBeNull();

    expect(await customers.resolve(asRequest(cookie))).toEqual({ kind: "public" });
    const renamed = cookie.replaceAll("better-auth.", `${CUSTOMER_COOKIE_PREFIX}.`);
    expect(await customers.resolve(asRequest(renamed))).toEqual({ kind: "public" });
  });

  it("serves only the customer sign-in routes", async () => {
    const signUp = await customers.handle(
      post("/api/customer-auth/sign-up/email", {
        email: address("pw"),
        password: "correct-horse-battery",
        name: "X",
      }),
    );
    expect(signUp?.status).toBe(404);
    const reset = await customers.handle(
      post("/api/customer-auth/email-otp/request-password-reset", { email: address("pw") }),
    );
    expect(reset?.status).toBe(404);
    expect(await customers.handle(new Request(`${ORIGIN}/api/auth/get-session`))).toBeNull();
  });

  it("refuses to start without its own secret", () => {
    const send = async () => {};
    expect(() => getCustomerIdentity({ DB: env.DB }, send)).toThrow(IdentityConfigError);
    expect(() =>
      getCustomerIdentity(
        { DB: env.DB, CUSTOMER_AUTH_SECRET: STAFF_SECRET, BETTER_AUTH_SECRET: STAFF_SECRET },
        send,
      ),
    ).toThrow(IdentityConfigError);
  });
});

describe("no client address is stored (criterion 14)", () => {
  const TABLES = [
    "core_customer",
    "core_customer_session",
    "core_customer_verification",
    "core_customer_invite",
    "core_erase_request",
  ];

  it("the customer tables have no column for one", async () => {
    for (const table of TABLES) {
      const results = await rawSql.all<{
        name: string;
      }>(
        "SELECT column_name AS name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = ?",
        table,
      );
      expect(results.length).toBeGreaterThan(0);
      for (const { name } of results) expect(name).not.toMatch(/ip|address|agent/i);
    }
  });

  it("no customer row holds the client's address or user agent", async () => {
    const email = address("noip");
    await inviteCustomer(db, email, admin.id);
    await requestCode(address("noip-stranger"));
    await signInFully(email);
    for (const table of TABLES) {
      const results = await rawSql.all(`SELECT * FROM ${table}`);
      const text = JSON.stringify(results);
      expect(text).not.toContain(CLIENT_IP);
      expect(text).not.toContain(CLIENT_AGENT);
    }
  });

  const DEVICE_COLUMNS = new Set([
    "claim_user_agent",
    "claim_address",
    "last_user_agent",
    "last_address",
  ]);
  it("no table anywhere has a client-address column or a row holding the client's address", async () => {
    // Except the staff session table: staff sign-in (better-auth.ts) keeps Better Auth's session
    // columns, and a customer never reaches it.
    const tables = await rawSql.all<{ name: string }>(
      "SELECT table_name AS name FROM information_schema.tables WHERE table_schema = current_schema() AND table_type = 'BASE TABLE' AND table_name <> 'core_session'",
    );
    expect(tables.length).toBeGreaterThan(50);
    for (const { name } of tables) {
      const columns = await rawSql.all<{ name: string }>(
        "SELECT column_name AS name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = ?",
        name,
      );
      for (const column of columns) {
        // Except the enrolled device's own browser and network (stage 51 step 1, ADR 0780): they
        // describe the business's tablet and premises, never a customer's device (stage 44,
        // decision 3), and are shown to admins only. Its rows are still checked below.
        if (name === "core_device" && DEVICE_COLUMNS.has(column.name)) continue;
        expect(`${name}.${column.name}`).not.toMatch(
          /(^|[._])ip($|_)|ip_?address|client_?addr|remote_?addr|forwarded|user_?agent/i,
        );
      }
      const rows = await rawSql.all(`SELECT * FROM "${name}"`);
      expect(JSON.stringify(rows), name).not.toContain(CLIENT_IP);
    }
  });
});

describe("code requests are limited per address asked for (criterion 14)", () => {
  const limited = customerIdentity(
    createCustomerAuth({
      db: env.DB,
      secret: CUSTOMER_SECRET,
      baseURL: ORIGIN,
      sendCode: (message) => sendCustomerCode(fakeCall, TARGET, message),
      codeRateLimit: memoryRateLimit(2),
    }),
    env.DB,
  );
  const ask = async (email: string, ip = CLIENT_IP) => {
    const sentBefore = calls.length;
    const response = await limited.handle(
      post(
        "/api/customer-auth/email-otp/send-verification-otp",
        { email, type: "sign-in" },
        { "x-forwarded-for": ip, "cf-connecting-ip": ip },
      ),
    );
    if (!response) throw new Error("not a customer route");
    return { status: response.status, sent: calls.length - sentBefore };
  };

  it("refuses the third request for one address in the window, whatever its case or sender", async () => {
    const email = address("limited");
    await inviteCustomer(db, email, admin.id);
    expect(await ask(email)).toEqual({ status: 200, sent: 1 });
    expect(await ask(email.toUpperCase(), "198.51.100.1")).toMatchObject({ status: 200 });
    const third = await ask(email, "198.51.100.2");
    expect(third).toEqual({ status: 429, sent: 0 });
    // Nothing was stored for the refused request: still only the codes of the first two.
    const results = await rawSql.all(
      "SELECT id FROM core_customer_verification WHERE identifier = ?",
      `sign-in-otp-${email}`,
    );
    expect(results.length).toBeLessThanOrEqual(2);
    // Another address is counted on its own, and an uninvited one is limited the same way, so
    // the limit says nothing about who is a customer.
    const stranger = address("limited-stranger");
    expect((await ask(stranger)).status).toBe(200);
    expect((await ask(stranger)).status).toBe(200);
    expect(await ask(stranger)).toEqual({ status: 429, sent: 0 });
  });
});

describe("stage 23: per client address, and not set up", () => {
  const keys: string[] = [];
  const counting = memoryRateLimit(2);
  const byAddress = customerIdentity(
    createCustomerAuth({
      db: env.DB,
      secret: CUSTOMER_SECRET,
      baseURL: ORIGIN,
      sendCode: (message) => sendCustomerCode(fakeCall, TARGET, message),
      codeAddressRateLimit: {
        limit: (options: { key: string }) => {
          keys.push(options.key);
          return counting.limit(options);
        },
      },
    }),
    env.DB,
  );
  const ask = async (identity: typeof byAddress, email: string, ip: string) => {
    const response = await identity.handle(
      post(
        "/api/customer-auth/email-otp/send-verification-otp",
        { email, type: "sign-in" },
        { "cf-connecting-ip": ip },
      ),
    );
    if (!response) throw new Error("not a customer route");
    return { status: response.status, body: await response.text() };
  };

  it("limits one client address across every email asked for, keyed by a hash of it", async () => {
    const ip = "203.0.113.77";
    expect((await ask(byAddress, address("a1"), ip)).status).toBe(200);
    expect((await ask(byAddress, address("a2"), ip)).status).toBe(200);
    expect((await ask(byAddress, address("a3"), ip)).status).toBe(429);
    expect((await ask(byAddress, address("a4"), "203.0.113.78")).status).toBe(200);
    // The address itself is never the key.
    expect(keys.length).toBe(4);
    expect(keys.some((k) => k.includes(ip))).toBe(false);
  });

  it("answers that sign-in is not set up, before any code is made, for every address", async () => {
    const notSetUp = customerIdentity(
      createCustomerAuth({
        db: env.DB,
        secret: CUSTOMER_SECRET,
        baseURL: ORIGIN,
        sendCode: async () => {
          throw new Error("must not be called");
        },
        ready: async () => "no email connection is chosen for customer mail",
      }),
      env.DB,
    );
    const email = address("not-set-up");
    await inviteCustomer(db, email, admin.id);
    const invited = await ask(notSetUp, email, "203.0.113.90");
    const stranger = await ask(notSetUp, address("nobody"), "203.0.113.91");
    expect(invited.status).toBe(503);
    expect(invited.body).toContain("Customer sign-in is not set up");
    expect(stranger).toEqual(invited);
    const results = await rawSql.all(
      "SELECT id FROM core_customer_verification WHERE identifier = ?",
      `sign-in-otp-${email}`,
    );
    expect(results).toEqual([]);
  });
});

describe("a code that is not sent never works (ADR 0455)", () => {
  it("is removed when the send is queued for review, so reading it in Approvals signs no one in", async () => {
    // The gatekeeper queues the send for review: its text would sit in the Approvals preview.
    let queued = "";
    const reviewed = customerIdentity(
      createCustomerAuth({
        db: env.DB,
        secret: CUSTOMER_SECRET,
        baseURL: ORIGIN,
        sendCode: (message) => {
          queued = message.code;
          return sendCustomerCode(
            async () => ({ value: null, pending: [{ action: 1 }], applied: [] }),
            TARGET,
            message,
          );
        },
      }),
      env.DB,
    );
    const email = address("queued");
    await inviteCustomer(db, email, admin.id);
    const asked = await reviewed.handle(
      post("/api/customer-auth/email-otp/send-verification-otp", { email, type: "sign-in" }),
    );
    // The same answer as a sent code.
    expect(asked?.status).toBe(200);
    expect(queued).toMatch(/^\d{6}$/);
    const signedIn = await reviewed.handle(
      post("/api/customer-auth/sign-in/email-otp", { email, otp: queued }),
    );
    expect(signedIn?.status).toBe(400);
    expect(await customerRow(email)).toBeNull();
  });
});
