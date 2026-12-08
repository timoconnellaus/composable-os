// The hand-over on the business's phone (stage 39 step 4, ADR 0753; ADR 0649's model): a person on
// the staff starts it for one record and act; the host answers a URL on the desk origin holding a
// one-time token (256 bits, kept only as its SHA-256: a pack's tool starts it in cos-runner, which
// holds the desk origin's address but never its secret). Opening the URL, on the desk origin's own
// handler, exchanges the token for a cookie (kept as its HMAC under DESK_SECRET, as ADR 0649's
// session tokens are), which reaches that one hand-over's
// calls (`handover.show`, `handover.accept`, `handover.decline`) until it ends: at acceptance, at
// decline, 15 minutes after the start, or when another is started for the same record.
//
// The token is in the URL's fragment (`/accept#<token>`), so it never reaches a server's log or a
// referrer; the page sends it once, to `handover.open`, and forgets it.
import type { CoreDatabase } from "@composable-os/db";
import { type Compilable, type Kysely, sql } from "kysely";
import type { DeskHost, DeskRequest } from "../devices/devices.ts";
import { randomSecret, secretHash } from "../devices/secret.ts";
import { ConflictError, ForbiddenError, NotFoundError } from "../errors.ts";
import { newId } from "../ids.ts";

type Db = Kysely<CoreDatabase>;

/** A hand-over opens once, within 15 minutes of its start. */
export const HANDOVER_MS = 15 * 60_000;

export type HandoverRow = Awaited<ReturnType<typeof loadHandover>>;

function loadHandover(db: Db, id: string) {
  return db.selectFrom("core_record_handover").selectAll().where("id", "=", id).executeTakeFirst();
}

/** The SHA-256 of a one-time token, hex: what the row keeps. */
async function tokenHash(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** The desk origin's address, or `no_handover`: no hand-over on this deployment. */
export function handoverDesk(origin: string | null | undefined): { origin: string } {
  if (!origin) {
    throw new ConflictError(
      "Handing the phone to the customer needs the desk hostname on this deployment: the " +
        "customer approves or signs off by their link instead.",
      { rule: "no_handover" },
    );
  }
  return { origin };
}

/**
 * A new hand-over for one record: its row, the end of any other still open for the record, and the
 * URL to open (its token is never stored).
 */
export async function startHandover(
  db: Db,
  desk: { origin: string },
  input: {
    object: string;
    recordId: string;
    point: string;
    startedBy: string;
    customerPresent: boolean;
    personId: string;
    email: string;
    now: string;
  },
): Promise<{ id: string; url: string; endsAt: string; statements: Compilable[] }> {
  const id = newId("recordHandover");
  const token = randomSecret();
  const endsAt = new Date(new Date(input.now).getTime() + HANDOVER_MS).toISOString();
  const statements = [
    // Starting another for the same record ends the earlier one (its URL opens nothing more).
    db
      .updateTable("core_record_handover")
      .set({ ended_at: input.now, end_reason: "replaced", token_hash: null })
      .where("object", "=", input.object)
      .where("record_id", "=", input.recordId)
      .where("ended_at", "is", null),
    db.insertInto("core_record_handover").values({
      id,
      object: input.object,
      record_id: input.recordId,
      point: input.point,
      started_by: input.startedBy,
      // A boolean on Postgres (and 1 or 0 on D1); Kysely's types are SQLite's until the switch.
      customer_present: input.customerPresent as unknown as 0 | 1,
      person_id: input.personId,
      email: input.email,
      started_at: input.now,
      ends_at: endsAt,
      token_hash: await tokenHash(token),
    }),
  ];
  return { id, url: `${desk.origin}/accept#${token}`, endsAt, statements };
}

const gone = () => new NotFoundError("handover", "");

/** The answer to a hand-over that has ended: the page says so and shows nothing more. */
export function handoverEnded(): ConflictError {
  return new ConflictError("This has ended. Hand the phone back.", { rule: "handover_ended" });
}

/**
 * Opens a hand-over by its token, once: within 15 minutes, not ended, never opened before. Sets the
 * page's cookie; a second open, a late one, or a wrong token is the not-found answer.
 */
export async function openHandover(
  db: Db,
  desk: DeskHost,
  request: DeskRequest,
  token: string,
  now: string,
): Promise<NonNullable<HandoverRow>> {
  const hash = await tokenHash(token);
  const page = randomSecret();
  const pageHash = await secretHash(desk.secret, "handover-page", page);
  // One statement claims it, so two opens of one URL cannot both succeed.
  const { rows } = await sql<{ id: string }>`UPDATE core_record_handover
    SET opened_at = ${now}, session_hash = ${pageHash}, token_hash = NULL
    WHERE token_hash = ${hash} AND opened_at IS NULL AND ended_at IS NULL AND ends_at > ${now}
    RETURNING id`.execute(db);
  const id = rows[0]?.id;
  if (!id) throw gone();
  const row = await loadHandover(db, id);
  if (!row) throw gone();
  request.issue({ handover: page });
  return row;
}

/** The open hand-over the request's cookie names, or why not (ended, or not found). */
export async function handoverOf(
  db: Db,
  desk: DeskHost,
  request: DeskRequest,
  now: string,
): Promise<NonNullable<HandoverRow>> {
  const cookie = request.handover;
  if (!cookie) throw gone();
  const hash = await secretHash(desk.secret, "handover-page", cookie);
  const row = await db
    .selectFrom("core_record_handover")
    .selectAll()
    .where("session_hash", "=", hash)
    .executeTakeFirst();
  if (!row) throw gone();
  if (row.ended_at) throw handoverEnded();
  if (row.ends_at <= now) {
    await db
      .updateTable("core_record_handover")
      .set({ ended_at: now, end_reason: "expired", token_hash: null })
      .where("id", "=", row.id)
      .where("ended_at", "is", null)
      .execute();
    throw handoverEnded();
  }
  return row;
}

/** The statement that ends a hand-over with its outcome, in the accepting batch. */
export function endHandover(db: Db, id: string, reason: "accepted" | "declined", now: string) {
  return db
    .updateTable("core_record_handover")
    .set({ ended_at: now, end_reason: reason, token_hash: null })
    .where("id", "=", id)
    .where("ended_at", "is", null);
}

/** A hand-over call needs the desk origin's own request. */
export function handoverRequestOf(desk: DeskHost | undefined): {
  desk: DeskHost;
  request: DeskRequest;
} {
  if (!desk?.request) throw new ForbiddenError("This page opens only on the desk origin.");
  return { desk, request: desk.request };
}
