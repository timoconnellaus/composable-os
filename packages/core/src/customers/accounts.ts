// Customer accounts (stage 22 step 4, ADR 0402): who may be sent a sign-in code, invites, and
// linking an account to its Person at first sign-in. Sign-in itself is not an operation: it is
// the customer Better Auth configuration in packages/auth, which calls these functions.
//
// Linking reads people only through the existing same-email rule (`checkPerson`, ADR 0247), and
// creates a Person only through `person.create`, so uniqueness, search, assignment and audit hold
// as for any Person.

import { type CoreDatabase, type CrmDb, type CustomerLinkState, flag } from "@composable-os/db";
import { type Compilable, type Kysely, type RawBuilder, sql } from "kysely";
import { z } from "zod";
import { ageOn } from "../ages/dates.ts";
import { loadAgeSettings } from "../ages/settings.ts";
import { birthDatesOf, businessDayAt } from "../ages/store.ts";
import { checkPerson } from "../duplicates/check.ts";
import { ConfigError, ConflictError, NotFoundError, ValidationError } from "../errors.ts";
import { newId } from "../ids.ts";
import { notifyStatements } from "../notifications/send.ts";
import type { ActingUser, Role } from "../principals.ts";
import { erasedAddresses } from "../sync/ingest.ts";
import { loadCustomerSignup, loadCustomerSignupSubscribers } from "./settings.ts";

const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(320));

/** The address as accounts, invites and people store it (lower-cased, trimmed), or null. */
export function normaliseCustomerEmail(email: string): string | null {
  const parsed = emailSchema.safeParse(email);
  return parsed.success ? parsed.data : null;
}

/**
 * The address's folded form (ADR 0692, #225): normalised, with its `+tag` dropped, on every
 * domain (`a+1@x` and `a+2@x` are both `a@x`); dots are not folded. Only for deciding "the same
 * person" in one-per-Person rules, never an identity. `foldedSql` is the same rule in SQL.
 */
export function foldAddress(email: string): string | null {
  const address = normaliseCustomerEmail(email);
  if (!address) return null;
  const plus = address.indexOf("+");
  const at = address.indexOf("@");
  return plus > 0 && plus < at ? address.slice(0, plus) + address.slice(at) : address;
}

/**
 * The folded form of a stored address column (`core_person_emails.email`, already lower-cased
 * and trimmed), as migration 0955 indexes it: it must stay the same expression as the index's,
 * or the index does not serve it. Literals only, nothing bound; `strpos`, as the baseline's index
 * is written.
 */
export function foldedSql(column: string): RawBuilder<string> {
  const e = sql.ref(column);
  const instr = sql.raw("strpos");
  return sql<string>`(CASE WHEN ${instr}(${e}, '+') > 1 AND ${instr}(${e}, '+') < ${instr}(${e}, '@') THEN substr(${e}, 1, ${instr}(${e}, '+') - 1) || substr(${e}, ${instr}(${e}, '@')) ELSE ${e} END)`;
}

/**
 * The People one-per-Person rules count as `personId` (ADR 0692): the Person, and every Person
 * with an address whose folded form is one of theirs (one in the Trash too: their trial and intro
 * offer still count while they could be restored). A subquery of `person_id`, for
 * `where(column, "in", …)`: two bound values, however many People share the address.
 */
export function samePeople(db: Kysely<CoreDatabase>, personId: string) {
  return db
    .selectFrom("core_person_emails as mine")
    .innerJoin("core_person_emails as theirs", (join) =>
      join.on(sql<boolean>`${foldedSql("theirs.email")} = ${foldedSql("mine.email")}`),
    )
    .select("theirs.person_id")
    .where("mine.person_id", "=", personId)
    .union(db.selectFrom("core_person").select("id as person_id").where("id", "=", personId));
}

export interface CustomerAccount {
  id: string;
  personId: string | null;
  email: string;
  status: "active" | "disabled";
  linkState: CustomerLinkState;
}

function toAccount(row: {
  id: string;
  person_id: string | null;
  email: string;
  status: "active" | "disabled";
  link_state: CustomerLinkState;
}): CustomerAccount {
  return {
    id: row.id,
    personId: row.person_id,
    email: row.email,
    status: row.status,
    linkState: row.link_state,
  };
}

const ACCOUNT_COLUMNS = ["id", "person_id", "email", "status", "link_state"] as const;

export async function loadCustomer(
  db: Kysely<CoreDatabase>,
  id: string,
): Promise<CustomerAccount | null> {
  const row = await db
    .selectFrom("core_customer")
    .select(ACCOUNT_COLUMNS)
    .where("id", "=", id)
    .executeTakeFirst();
  return row ? toAccount(row) : null;
}

/**
 * The address a customer signs in with: the one the emailed code went to and was verified on
 * (stage 22). Not the Person's contact email, which staff can change: this is the only address
 * a client may trust to be the customer's own, for linking records it keeps elsewhere.
 */
export interface CustomerSignIn {
  email: string;
  verified: boolean;
}

/** The sign-in address of the account `customerId`, while it is active and linked. */
export async function loadCustomerSignIn(
  db: Kysely<CoreDatabase>,
  customerId: string,
  personId: string,
): Promise<CustomerSignIn | null> {
  const row = await db
    .selectFrom("core_customer")
    .select(["email", "email_verified"])
    .where("id", "=", customerId)
    .where("person_id", "=", personId)
    .where("status", "=", "active")
    .executeTakeFirst();
  return row ? { email: row.email, verified: flag(row.email_verified) } : null;
}

export async function loadCustomerByEmail(
  db: Kysely<CoreDatabase>,
  email: string,
): Promise<CustomerAccount | null> {
  const address = normaliseCustomerEmail(email);
  if (!address) return null;
  const row = await db
    .selectFrom("core_customer")
    .select(ACCOUNT_COLUMNS)
    .where("email", "=", address)
    .executeTakeFirst();
  return row ? toAccount(row) : null;
}

async function isErased(db: Kysely<CoreDatabase>, address: string): Promise<boolean> {
  return (await erasedAddresses(db, [address])).size > 0;
}

/**
 * Why a sign-in code may be sent to an address, or null when it may not:
 * - `account`: it has an active account;
 * - `open`: sign-up is open to anyone;
 * - `invite`: staff invited it;
 * - `buyer`: sign-up is `buyers` and it bought (ADR 0458);
 * - `subscription`: "anyone starting a subscription" is on and a plan is on sale (ADR 0459), for
 *   any address with no account: a stranger's, and also one that already belongs to a Person in
 *   the records (a contact staff entered, a past guest buyer), who after confirming the address
 *   is linked to that Person and sees their own orders, tickets and subscriptions. The only
 *   reason a stranger can bring about for any address, so sign-in also limits how many codes go
 *   out for it host-wide (`CUSTOMER_CODE_NEW_RATE_LIMIT`).
 */
export type CustomerCodeReason = "account" | "open" | "invite" | "buyer" | "subscription";

/**
 * Whether a sign-in code may be sent to `email`, and so whether it may sign in or sign up, and
 * why. The caller answers the same whatever this says, and sends nothing when it is null, so the
 * form cannot tell anyone who is a customer.
 *
 * - An erased person's address: never (checked as `sync.ingest` does).
 * - An address with an account: while the account is active.
 * - Any other address: when sign-up is `open`, or staff invited it, or, when sign-up is `buyers`
 *   (ADR 0458), it is the buyer's address of an order a verified payment was applied to; or,
 *   whatever the mode, when "anyone starting a subscription" is on and the host has a plan on
 *   sale to the public (ADR 0459). Nothing is written for any of them.
 */
export async function customerCodeReason(
  db: Kysely<CoreDatabase>,
  email: string,
  now: string = new Date().toISOString(),
  /** `memo`: a code request may reuse a recent "is a plan on sale" (never at account creation). */
  options: { memo?: boolean } = {},
): Promise<CustomerCodeReason | null> {
  const address = normaliseCustomerEmail(email);
  if (!address) return null;
  if (await isErased(db, address)) return null;
  const account = await loadCustomerByEmail(db, address);
  if (account) return account.status === "active" ? "account" : null;
  if ((await tooYoungToSignIn(db, address, now)).length) return null;
  const signup = await loadCustomerSignup(db);
  if (signup === "open") return "open";
  const invite = await db
    .selectFrom("core_customer_invite")
    .select("email")
    .where("email", "=", address)
    .executeTakeFirst();
  if (invite) return "invite";
  if (signup === "buyers" && (await hasBought(db, address))) return "buyer";
  if (await loadCustomerSignupSubscribers(db)) {
    // Loaded lazily: it prices plans through the orders module, which reaches this one.
    // A plan that cannot be read or priced now (`unknown`) gives no new address a code: shut.
    const { findPlanOnSale } = await import("./plan-on-sale.ts");
    const found = await findPlanOnSale(db, now, options);
    if (found.state === "on_sale") return "subscription";
  }
  return null;
}

/**
 * The people `address` belongs to when every one of them is a child under the age the business gives
 * a sign-in of their own from (stage 163, ADR 2230; Settings, Ages and families); empty otherwise. A
 * parent acts for them until then. Someone with no date of birth held is not known to be a child. Not
 * asked for an account that is there already.
 */
export async function tooYoungToSignIn(
  db: Kysely<CoreDatabase>,
  address: string,
  now: string,
): Promise<string[]> {
  const people = await sameEmailPeople(db, address);
  if (!people.length) return [];
  const { signInFrom } = await loadAgeSettings(db);
  const today = await businessDayAt(db, now);
  const dates = await birthDatesOf(db, people);
  const young = people.every((id) => {
    const held = dates.get(id);
    return held !== undefined && ageOn(held.birthDate, today) < signInFrom;
  });
  return young ? people : [];
}

/**
 * Whether a sign-in code may be sent to `email` (`customerCodeReason` is not null), worked out
 * afresh: the second check when Better Auth creates the account.
 */
export async function customerMayGetCode(
  db: Kysely<CoreDatabase>,
  email: string,
): Promise<boolean> {
  return (await customerCodeReason(db, email)) !== null;
}

/**
 * Whether `address` is the buyer's address of an order a verified payment was applied to, or the
 * address of the live Person whose order it is now (a merge moves orders, #221)
 * (`paid > 0`, ADR 0458): paid and part-paid orders, and ones refunded or cancelled after a
 * payment. Never a checkout that was only started (pending, expired, cancelled unpaid): starting
 * one costs nothing, so it cannot make an address able to sign in.
 */
export async function hasBought(db: Kysely<CoreDatabase>, address: string): Promise<boolean> {
  // Through the seam as the org (no caller: the address is the one being asked about).
  const { orgReader, visibleSource } = await import("../visibility/index.ts");
  const { orderObject } = await import("../fields/order.ts");
  // Placed with this address, or by the live Person who has it now: after a person merge their
  // orders are the survivor's (#221), whichever address each was placed with.
  const owners = db
    .selectFrom("core_person_emails as e")
    .innerJoin("core_person as p", "p.id", "e.person_id")
    .select("e.person_id")
    .where("e.email", "=", address)
    .where("e.live", "=", 1)
    .where("p.deleted_at", "is", null);
  const row = await db
    .selectFrom(visibleSource(orgReader(db), orderObject))
    .select("id")
    .where((eb) => eb.or([eb("email", "=", address), eb("person_id", "in", owners)]))
    .where("paid", ">", 0)
    .executeTakeFirst();
  return Boolean(row);
}

/**
 * The statement that invites `email` (or renews its invite), for a caller's batch. Throws a
 * ValidationError for an address that is not one or that belongs to an erased person: erasure
 * took the address out of the CRM, and an invite would put it back.
 */
export async function inviteCustomerStatement(
  db: Kysely<CoreDatabase>,
  email: string,
  invitedByUserId: string,
  now: string,
): Promise<{ email: string; statement: Compilable }> {
  const address = normaliseCustomerEmail(email);
  if (!address) throw new ValidationError("Not an email address", { field: "email" });
  if (await isErased(db, address)) {
    throw new ValidationError("This address belongs to an erased person", { field: "email" });
  }
  const statement = db
    .insertInto("core_customer_invite")
    .values({ email: address, invited_by: invitedByUserId, invited_at: now })
    .onConflict((oc) =>
      oc.column("email").doUpdateSet({ invited_by: invitedByUserId, invited_at: now }),
    );
  return { email: address, statement };
}

/** Invites `email` to sign up while sign-up is invite only (customer.invite wraps it). */
export async function inviteCustomer(
  db: CrmDb,
  email: string,
  invitedByUserId: string,
  now: string = new Date().toISOString(),
): Promise<{ email: string }> {
  const { email: address, statement } = await inviteCustomerStatement(
    db.query,
    email,
    invitedByUserId,
    now,
  );
  await db.batch([statement]);
  return { email: address };
}

// --- Linking at first sign-in -------------------------------------------------------------------

/** The operation name linking is audited under. It is not in the registry: nobody can call it. */
export const CUSTOMER_LINK_AUDIT = "customer.link";

export interface LinkResult {
  linkState: CustomerLinkState;
  personId: string | null;
  /** True when no Person had the address and one was created. */
  created: boolean;
  /** Why the account was not linked, when it was not. */
  reason?: "several_people" | "person_has_account";
}

/** The live people the same-email rule matches for `address` (ADR 0247), by id. */
export async function sameEmailPeople(
  db: Kysely<CoreDatabase>,
  address: string,
): Promise<string[]> {
  const { conflicts } = await checkPerson(db, { emails: [address] });
  return [...new Set(conflicts.map((c) => c.id))];
}

/**
 * The staff user a Person created at sign-in is created for. `core_person.created_by` names a
 * `core_user`, so the system user cannot create one: it is created for the admin who invited the
 * address, or, when sign-up is open, the account came by another rule (a buyer, anyone starting a
 * subscription) or the inviter is gone, for the first active admin. The call
 * is made with actor `automation` and origin `customer.link`, as notification delivery acts for a
 * connection's owner.
 */
export async function creatorFor(
  db: Kysely<CoreDatabase>,
  address: string,
): Promise<ActingUser | null> {
  const active = db
    .selectFrom("core_user")
    .select(["id", "email", "name", "role"])
    .where("kind", "=", "human")
    .where("deactivated_at", "is", null);
  const invite = await db
    .selectFrom("core_customer_invite")
    .select("invited_by")
    .where("email", "=", address)
    .executeTakeFirst();
  const row =
    (invite ? await active.where("id", "=", invite.invited_by).executeTakeFirst() : undefined) ??
    (await active.where("role", "=", "admin").orderBy("id").limit(1).executeTakeFirst());
  return row ? { id: row.id, email: row.email, name: row.name, role: row.role as Role } : null;
}

/** Creates a Person with only the address, through `person.create`. */
async function createPersonFor(db: CrmDb, address: string, customerId: string, now: Date) {
  const user = await creatorFor(db.query, address);
  if (!user) throw new ConfigError("There is no admin to create the customer's Person for");
  // Loaded lazily: invoke.ts imports every operation, and this module is reachable from one.
  const { invoke } = await import("../invoke.ts");
  const person = await invoke(
    "person.create",
    { emails: [{ email: address, primary: true }] },
    {
      actor: "automation",
      user,
      origin: { surface: "system", automationId: CUSTOMER_LINK_AUDIT, sessionId: customerId },
      db,
      clock: () => now,
    },
  );
  return person.id;
}

/**
 * Links a customer account to its Person, at sign-in. Does nothing for an account that is
 * already linked.
 *
 * The verified address is matched to people by the same-email rule:
 * - exactly one live Person: the account links to it;
 * - none: a Person is created with the address, and the account links to it;
 * - several, or one that already has another account: nothing links, the account is marked
 *   `needs_merge` (it resolves to no customer until staff sort it out and the person signs in
 *   again), and every admin is notified.
 *
 * The outcome is audited as actor `customer`, with the account in `user_id`.
 */
export async function linkCustomer(
  db: CrmDb,
  customerId: string,
  now: Date = new Date(),
): Promise<LinkResult> {
  const account = await loadCustomer(db.query, customerId);
  if (!account) throw new NotFoundError("customer", customerId);
  if (account.personId && account.linkState === "linked") {
    return { linkState: "linked", personId: account.personId, created: false };
  }
  if (await isErased(db.query, account.email)) {
    throw new ValidationError("This address belongs to an erased person");
  }

  let matches = await sameEmailPeople(db.query, account.email);
  let created = false;
  if (matches.length === 0) {
    try {
      matches = [await createPersonFor(db, account.email, account.id, now)];
      created = true;
    } catch (error) {
      // Someone created a Person with the address meanwhile (live emails are unique): use it.
      if (!(error instanceof ConflictError)) throw error;
      matches = await sameEmailPeople(db.query, account.email);
      if (!matches.length) throw error;
    }
  }

  let result: LinkResult;
  if (matches.length === 1) {
    const personId = matches[0] as string;
    const holder = await db.query
      .selectFrom("core_customer")
      .select("id")
      .where("person_id", "=", personId)
      .where("id", "!=", account.id)
      .executeTakeFirst();
    result = holder
      ? { linkState: "needs_merge", personId: null, created, reason: "person_has_account" }
      : { linkState: "linked", personId, created };
  } else {
    result = { linkState: "needs_merge", personId: null, created, reason: "several_people" };
  }

  const at = now.toISOString();
  const statements: Compilable[] = [
    db.query
      .updateTable("core_customer")
      .set({ person_id: result.personId, link_state: result.linkState, updated_at: at })
      .where("id", "=", account.id),
    db.query.insertInto("core_audit").values({
      id: newId("audit"),
      at,
      operation: CUSTOMER_LINK_AUDIT,
      risk: "write",
      actor: "customer",
      user_id: account.id,
      origin: JSON.stringify({ surface: "client" }),
      input: JSON.stringify({ customerId: account.id }),
      result: JSON.stringify({
        linkState: result.linkState,
        personId: result.personId,
        created: result.created,
        ...(result.reason ? { reason: result.reason, people: matches } : {}),
      }),
      gate_decision: "auto",
      outcome: "ok",
      error: null,
    }),
  ];
  if (result.linkState === "needs_merge") {
    const body =
      result.reason === "several_people"
        ? `${account.email} signed in to their customer account, and ${matches.length} people ` +
          "have this address. Merge them: the account links at the next sign-in."
        : `${account.email} signed in to a new customer account, and the person with this ` +
          "address already has another one. Disable one account, then ask them to sign in again.";
    const plan = await notifyStatements(
      db.query,
      {
        to: [{ role: "admin" }],
        type: "system.message",
        title: "A customer account needs a merge",
        body,
        link: matches[0] ? { kind: "record", object: "person", id: matches[0] } : null,
        dedupeKey: `customer.needs_merge:${account.id}`,
        source: { actor: "system" },
      },
      at,
    );
    statements.push(...plan.statements);
  }
  await db.batch(statements);
  return result;
}

/** Records a sign-in on the account. */
export function customerSignedInStatement(
  db: Kysely<CoreDatabase>,
  customerId: string,
  now: string,
): Compilable {
  return db
    .updateTable("core_customer")
    .set({ last_sign_in_at: now, updated_at: now })
    .where("id", "=", customerId);
}
