// The builder's preview (stage 87 step 2, ADR 1091): who a preview frame shows the app as, and the
// ticket that signs the frame in on the client's preview hostname.
//
// - **Viewers.** Owner is the admin who opened Build, on the copy (the copy has their account, as
//   live does). Staff and Customer are a sample staff member and a sample customer that exist only
//   in the copy: made when it is filled (`makePreviewViewers`), named as samples, at addresses
//   under `.invalid`, and recorded in the copy's `core_meta` (`preview_viewers`). They are the
//   host's, written as a first sign-in writes its rows, never through a person's operation: an
//   invitation would send mail, and nothing sends from a draft.
// - **Tickets.** `<payload>.<signature>`, both base64url, like a live ticket (ADR 1030): the
//   client, the viewer, who it signs in as and an expiry 15 minutes away, signed with an HMAC key
//   derived per client from its staff auth secret under its own purpose. A ticket for one client
//   is no ticket at another's preview hostname, and the key signs nothing else.
import type { CrmDb } from "@composable-os/db";
import { sql } from "kysely";
import { base64url, fromBase64url } from "../digest.ts";
import { newId } from "../ids.ts";

/** Who a preview frame shows the app as. */
export const PREVIEW_VIEWERS = ["owner", "staff", "customer"] as const;
export type PreviewViewer = (typeof PREVIEW_VIEWERS)[number];

/** How long a ticket signs a frame in for; the Build page asks for a new one while it is open. */
export const PREVIEW_TICKET_TTL_MS = 15 * 60_000;

/** A preview ticket's content. */
export interface PreviewTicket {
  v: 1;
  /** The client it is for: its id on a many-client host, "" on a single client. */
  c: string;
  /** The viewer. */
  w: PreviewViewer;
  /** Who it signs in as: a staff user's id (owner, staff), or a customer's id (customer). */
  u: string;
  /** When it lapses, epoch milliseconds. */
  e: number;
  /** The origin of the Build page it was made for: the one page that may frame the preview. */
  f?: string;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const keys = new Map<string, Promise<CryptoKey>>();

/** The HMAC key of preview tickets for the client whose staff auth secret is `secret`. */
export function previewTicketKey(secret: string): Promise<CryptoKey> {
  if (!secret) throw new Error("previewTicketKey needs the client's staff auth secret");
  let key = keys.get(secret);
  if (!key) {
    key = (async () => {
      const base = await crypto.subtle.importKey("raw", encoder.encode(secret), "HKDF", false, [
        "deriveKey",
      ]);
      return crypto.subtle.deriveKey(
        {
          name: "HKDF",
          hash: "SHA-256",
          salt: new Uint8Array(32),
          info: encoder.encode("cos-preview-ticket:v1"),
        },
        base,
        { name: "HMAC", hash: "SHA-256", length: 256 },
        false,
        ["sign", "verify"],
      );
    })();
    if (keys.size > 64) keys.clear();
    keys.set(secret, key);
  }
  return key;
}

/** A ticket for `viewer`, signing in as `subject`, for `client`, good for 15 minutes from `now`. */
export async function signPreviewTicket(
  key: CryptoKey,
  input: {
    client: string;
    viewer: PreviewViewer;
    subject: string;
    now: number;
    /** The Build page's origin, which alone may frame the preview. */
    framer?: string;
  },
): Promise<{ ticket: string; expiresAt: string }> {
  const payload: PreviewTicket = {
    v: 1,
    c: input.client,
    w: input.viewer,
    u: input.subject,
    e: input.now + PREVIEW_TICKET_TTL_MS,
    ...(input.framer ? { f: input.framer } : {}),
  };
  const body = base64url(encoder.encode(JSON.stringify(payload)));
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(body));
  return {
    ticket: `${body}.${base64url(signature)}`,
    expiresAt: new Date(payload.e).toISOString(),
  };
}

/** The payload of a well-formed ticket, unverified; null when it is not one. */
export function readPreviewTicket(ticket: unknown): PreviewTicket | null {
  if (typeof ticket !== "string" || ticket.length > 4_000) return null;
  const [body, signature, extra] = ticket.split(".");
  if (!body || !signature || extra !== undefined) return null;
  try {
    const value = JSON.parse(decoder.decode(fromBase64url(body))) as Partial<PreviewTicket>;
    if (
      value.v !== 1 ||
      typeof value.c !== "string" ||
      !(PREVIEW_VIEWERS as readonly unknown[]).includes(value.w) ||
      typeof value.u !== "string" ||
      !value.u ||
      typeof value.e !== "number" ||
      (value.f !== undefined && typeof value.f !== "string")
    ) {
      return null;
    }
    return value as PreviewTicket;
  } catch {
    return null;
  }
}

/**
 * The ticket's payload when it is signed with `key`, for `client`, and not lapsed at `now`; null
 * otherwise. Nothing says which check failed.
 */
export async function verifyPreviewTicket(
  key: CryptoKey,
  ticket: unknown,
  client: string,
  now: number,
): Promise<PreviewTicket | null> {
  const payload = readPreviewTicket(ticket);
  if (!payload) return null;
  const [body, signature] = (ticket as string).split(".") as [string, string];
  let good = false;
  try {
    good = await crypto.subtle.verify("HMAC", key, fromBase64url(signature), encoder.encode(body));
  } catch {
    return null;
  }
  if (!good || payload.c !== client || payload.e <= now) return null;
  return payload;
}

// --- The copy's sample viewers -------------------------------------------------------------------

/** Where the copy records its sample viewers (`core_meta`). */
export const PREVIEW_VIEWERS_KEY = "preview_viewers";

/** The copy's sample viewers. */
export interface PreviewViewers {
  /** The sample staff member's user id. */
  staff: string;
  /** The sample customer: its customer account and its Person. */
  customer: { customerId: string; personId: string };
}

/** The sample viewers' names and addresses: plainly samples, at a domain that never receives mail. */
export const SAMPLE_STAFF = { name: "Sample staff member", email: "staff@preview.invalid" };
export const SAMPLE_CUSTOMER = {
  givenName: "Sample",
  familyName: "Customer",
  email: "customer@preview.invalid",
};

/** The copy's sample viewers, or null when they have not been made. */
export async function previewViewersOf(db: CrmDb): Promise<PreviewViewers | null> {
  const row = await db.query
    .selectFrom("core_meta")
    .select("value")
    .where("key", "=", PREVIEW_VIEWERS_KEY)
    .executeTakeFirst();
  if (!row) return null;
  try {
    // postgres-forms: core_meta's value is text.
    const parsed = JSON.parse(String(row.value)) as PreviewViewers;
    return typeof parsed.staff === "string" && typeof parsed.customer?.customerId === "string"
      ? parsed
      : null;
  } catch {
    return null;
  }
}

/**
 * Makes the copy's sample staff member and sample customer, once, in one batch: a member account,
 * and a Person with a verified customer account. Only ever called on a copy (its caller fills the
 * copy first); the rows live and die with it. Answers the ones already made.
 */
export async function makePreviewViewers(db: CrmDb, now = new Date()): Promise<PreviewViewers> {
  const made = await previewViewersOf(db);
  if (made) return made;
  const at = now.toISOString();
  const viewers: PreviewViewers = {
    staff: newId("user"),
    customer: { customerId: newId("customer"), personId: newId("person") },
  };
  const { staff, customer } = viewers;
  // Two calls at once on a new copy (the preview's requests arrive together) both find none: the
  // later batch fails on the sample's unique email and the viewers are the earlier one's.
  try {
    await db.batch([
      sql`INSERT INTO core_user (id, name, email, email_verified, role, created_at, updated_at) VALUES (${staff}, ${SAMPLE_STAFF.name}, ${SAMPLE_STAFF.email}, true, 'member', ${at}, ${at})`.compile(
        db.query,
      ),
      // A member always, even in a copy whose first account this would be (that one is made admin).
      db.query.updateTable("core_user").set({ role: "member" }).where("id", "=", staff),
      db.query.insertInto("core_person").values({
        id: customer.personId,
        given_name: SAMPLE_CUSTOMER.givenName,
        family_name: SAMPLE_CUSTOMER.familyName,
        display_name: `${SAMPLE_CUSTOMER.givenName} ${SAMPLE_CUSTOMER.familyName}`,
        created_at: at,
        updated_at: at,
      }),
      sql`INSERT INTO core_customer (id, person_id, email, email_verified, created_at, updated_at) VALUES (${customer.customerId}, ${customer.personId}, ${SAMPLE_CUSTOMER.email}, true, ${at}, ${at})`.compile(
        db.query,
      ),
      db.query
        .insertInto("core_meta")
        .values({ key: PREVIEW_VIEWERS_KEY, value: JSON.stringify(viewers) }),
    ]);
  } catch (error) {
    const earlier = await previewViewersOf(db);
    if (earlier) return earlier;
    throw error;
  }
  return viewers;
}
