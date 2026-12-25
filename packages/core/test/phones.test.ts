// The phones an app is signed in on (stage 148, ADR 2080): only the app itself turns its phone's
// alerts on, only for its own account; a token is one phone, whoever is signed in on it; ending
// the session, erasing the account and an idle session take it away; and the token is in no
// answer and no audit row.
import { beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, invokeByName, phonesOf } from "../src/index.ts";
import { createCustomer, installShop } from "./customer-fixtures.ts";
import { rawSql } from "./database.ts";
import { context, createUser, db, unique } from "./helpers.ts";

let admin: ActingUser;
type Customer = Awaited<ReturnType<typeof createCustomer>>;
let member: Customer;
let other: Customer;

let seq = 0;
const token = () => {
  seq += 1;
  return `${Date.now().toString(16)}${seq.toString(16)}`.padEnd(64, "a");
};

async function session(owner: { customerId: string } | { userId: string }, lastUsed = new Date()) {
  const id = `dvs_${unique("s")}`;
  const now = lastUsed.toISOString();
  const customer = "customerId" in owner;
  await rawSql.run(
    `INSERT INTO core_device_session (id, audience, ${customer ? "customer_id" : "user_id"}, device_name,
       access_hash, access_expires_at, refresh_hash, created_at, last_used_at)
     VALUES (?, ?, ?, 'Phone', ?, ?, ?, ?, ?)`,
    id,
    customer ? "customer" : "staff",
    customer ? owner.customerId : owner.userId,
    unique("a"),
    now,
    unique("r"),
    now,
    now,
  );
  return id;
}

const call = (who: Customer, name: string, input: unknown, sessionId?: string) =>
  invokeByName(name, input, {
    principal: who.principal,
    db,
    ...(sessionId ? { origin: { surface: "client" as const, sessionId } } : {}),
  });
const phones = (who: Customer) =>
  phonesOf(db.query, { person: who.principal.personId }, new Date().toISOString());

beforeAll(async () => {
  admin = await createUser("admin");
  await installShop();
  member = await createCustomer(admin, "Phones");
  other = await createCustomer(admin, "Other");
  const now = new Date().toISOString();
  for (const { principal } of [member, other]) {
    await rawSql.run(
      "INSERT INTO core_customer (id, person_id, email, email_verified, created_at, updated_at) VALUES (?, ?, ?, TRUE, ?, ?) ON CONFLICT DO NOTHING",
      principal.customerId,
      principal.personId,
      `${principal.customerId.toLowerCase()}@members.test`,
      now,
      now,
    );
  }
}, 60_000);

describe("me.phone.register and me.phone.remove", () => {
  it("the app turns its phone on; a second phone too; removing one leaves the other", async () => {
    const [one, two] = [await session(member.principal), await session(member.principal)];
    const [first, second] = [token(), token()];
    expect(await call(member, "me.phone.alerts", {}, one)).toEqual({
      available: false,
      registered: false,
    });
    const answer = await call(member, "me.phone.register", { platform: "ios", token: first }, one);
    expect(answer).toEqual({ registered: true });
    await call(member, "me.phone.register", { platform: "ios", token: second }, two);
    expect((await phones(member)).map((p) => p.token).sort()).toEqual([first, second].sort());
    // The platform gave the app a new token: the old one goes.
    const renewed = token();
    await call(member, "me.phone.register", { platform: "ios", token: renewed }, one);
    expect((await phones(member)).map((p) => p.token).sort()).toEqual([renewed, second].sort());
    expect(await call(member, "me.phone.remove", {}, one)).toEqual({ removed: true });
    expect((await phones(member)).map((p) => p.token)).toEqual([second]);
    // Signing out takes the phone with the session.
    await call(member, "me.sessions.revoke", { id: two });
    expect(await phones(member)).toEqual([]);
  });

  it("not without the app's own session, nor with someone else's", async () => {
    const theirs = await session(other.principal);
    const input = { platform: "ios", token: token() };
    await expect(call(member, "me.phone.register", input)).rejects.toThrow(/Only the app/);
    await expect(call(member, "me.phone.register", input, theirs)).rejects.toThrow(/Only the app/);
    expect(await phones(other)).toEqual([]);
    expect(await call(member, "me.phone.remove", {}, theirs)).toEqual({ removed: false });
  });

  it("a phone signed in as someone else is theirs alone; an idle session is not told", async () => {
    const shared = token();
    await call(
      member,
      "me.phone.register",
      { platform: "ios", token: shared },
      await session(member.principal),
    );
    await call(
      other,
      "me.phone.register",
      { platform: "ios", token: shared },
      await session(other.principal),
    );
    expect(await phones(member)).toEqual([]);
    expect((await phones(other)).map((p) => p.token)).toEqual([shared]);
    await call(
      member,
      "me.phone.register",
      { platform: "ios", token: token() },
      await session(member.principal, new Date(Date.now() - 200 * 86_400_000)),
    );
    expect(await phones(member)).toEqual([]);
  });

  it("the token is in no audit row, and a token of the wrong kind is refused", async () => {
    const kept = token();
    const mine = await session(member.principal);
    await call(member, "me.phone.register", { platform: "ios", token: kept }, mine);
    const rows = await rawSql.all("SELECT * FROM core_audit WHERE operation LIKE 'me.phone.%'");
    expect(rows.length).toBeGreaterThan(0);
    expect(JSON.stringify(rows)).not.toContain(kept);
    await expect(
      call(member, "me.phone.register", { platform: "ios", token: "not-an-apple-token-123" }, mine),
    ).rejects.toThrow(/not a token/);
  });
});

describe("a person merged or erased", () => {
  it("merging keeps their phone with the account that is kept; erasing leaves none", async () => {
    const made = await createCustomer(admin, "Merged");
    const now = new Date().toISOString();
    await rawSql.run(
      "INSERT INTO core_customer (id, person_id, email, email_verified, created_at, updated_at) VALUES (?, ?, ?, TRUE, ?, ?) ON CONFLICT DO NOTHING",
      made.principal.customerId,
      made.principal.personId,
      `${made.principal.customerId.toLowerCase()}@members.test`,
      now,
      now,
    );
    const kept = token();
    const mine = await session(made.principal);
    await call(made, "me.phone.register", { platform: "ios", token: kept }, mine);
    const survivor = (await invokeByName(
      "person.create",
      { givenName: unique("Survivor") },
      context(admin),
    )) as { id: string };
    await invokeByName(
      "person.merge",
      { survivorId: survivor.id, mergedId: made.principal.personId },
      context(admin),
    );
    const now2 = new Date().toISOString();
    expect((await phonesOf(db.query, { person: survivor.id }, now2)).map((p) => p.token)).toEqual([
      kept,
    ]);
    expect(await phones(made)).toEqual([]);

    await invokeByName("person.erase", { id: survivor.id }, context(admin));
    expect(await rawSql.all("SELECT id FROM core_push_device WHERE token = ?", kept)).toEqual([]);
  });
});

describe("phone.register, for staff", () => {
  it("turns on the phone of the member of staff's own app; an AI acting for them cannot", async () => {
    const id = await session({ userId: admin.id });
    const mine = token();
    const origin = { surface: "client" as const, sessionId: id };
    const input = { platform: "ios", token: mine };
    await expect(
      invokeByName("phone.register", input, context(admin, { origin, actor: "assistant" })),
    ).rejects.toThrow();
    await invokeByName("phone.register", input, context(admin, { origin }));
    const now = new Date().toISOString();
    expect((await phonesOf(db.query, { user: admin.id }, now)).map((p) => p.token)).toEqual([mine]);
    await rawSql.run("UPDATE core_user SET deactivated_at = ? WHERE id = ?", now, admin.id);
    expect(await phonesOf(db.query, { user: admin.id }, now)).toEqual([]);
    await rawSql.run("UPDATE core_user SET deactivated_at = NULL WHERE id = ?", admin.id);
  });
});
