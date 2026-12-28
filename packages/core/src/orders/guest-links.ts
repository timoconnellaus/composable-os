// A guest's own link (stage 183, ADR 2433): somebody a buyer booked a place for reads what the
// business asks of them and signs for themselves, with no account.
//
// - The link holds 256 random bits, kept as a SHA-256 only. A wrong id, a wrong token and an old link
//   are one answer, and it stops when the place is given up.
// - A guest booked with an address has it emailed there, and nobody else is given it. The buyer
//   learns only that it was sent: whether that person had signed before is theirs.
// - A guest with no address is somebody new, so the buyer is given the link to pass on. Asking again
//   makes another and ends the one before. When staff merge that guest with somebody else, the link
//   ends and there is no other: it would open what somebody the buyer may not know owes.
// - The buyer is told the same whoever an address belongs to, and when it leads to nobody.

import { sha256Hex, toHex } from "../digest.ts";
import { RateLimitedError } from "../errors.ts";
import { queueFamilyMail } from "../family/mail.ts";
import type { HandlerContext } from "../operation.ts";
import type { OrderPersonRow } from "./people.ts";

const DAY = 86_400_000;
/** How long a guest's link works. */
export const GUEST_LINK_DAYS = 60;
/** The most links made for one place: nobody's inbox is filled through this. */
export const GUEST_LINKS = 5;
const TOKEN = /^[0-9a-f]{64}$/;

function countLink(place: Pick<OrderPersonRow, "links_sent">): void {
  if (Number(place.links_sent) >= GUEST_LINKS) {
    throw new RateLimitedError("Enough links were made for this guest. Message us instead.", {
      retryAfterSeconds: DAY / 1000,
    });
  }
}

/** Makes the place's link, in the calling batch, and gives its token. */
export async function newGuestLink(
  ctx: Pick<HandlerContext, "db" | "write" | "now">,
  place: Pick<OrderPersonRow, "id" | "links_sent">,
): Promise<string> {
  countLink(place);
  const token = toHex(crypto.getRandomValues(new Uint8Array(32)));
  const hash = await sha256Hex(token);
  ctx.write(
    ctx.db
      .updateTable("core_order_person")
      .set((eb) => ({
        token_hash: hash,
        token_until: new Date(Date.parse(ctx.now) + GUEST_LINK_DAYS * DAY).toISOString(),
        links_sent: eb("links_sent", "+", 1),
        updated_at: ctx.now,
      }))
      .where("id", "=", place.id)
      // Merged with somebody else a moment before: this one opens nothing.
      .where("link_ended", "=", false),
  );
  return token;
}

/** Counts one asked for and not made: there is nobody to send it to, or one is on its way. */
export function countGuestLink(
  ctx: Pick<HandlerContext, "db" | "write" | "now">,
  place: Pick<OrderPersonRow, "id" | "links_sent">,
): void {
  countLink(place);
  ctx.write(
    ctx.db
      .updateTable("core_order_person")
      .set((eb) => ({ links_sent: eb("links_sent", "+", 1), updated_at: ctx.now }))
      .where("id", "=", place.id),
  );
}

/** Emails a guest their link. Gives the email's id; null when one is on its way already. */
export async function mailGuestLink(
  ctx: Pick<HandlerContext, "db" | "write" | "now">,
  place: Pick<OrderPersonRow, "id" | "links_sent" | "email">,
  personId: string,
): Promise<string | null> {
  const waiting = await ctx.db
    .selectFrom("core_family_mail")
    .select("state")
    .where("what", "=", "guest")
    .where("subject_id", "=", place.id)
    .executeTakeFirst();
  if (waiting && ["queued", "sending", "waiting"].includes(waiting.state)) {
    countGuestLink(ctx, place);
    return null;
  }
  const token = await newGuestLink(ctx, place);
  // One email for each thing it is about: the settled one before it makes room.
  if (waiting) {
    ctx.write(
      ctx.db
        .deleteFrom("core_family_mail")
        .where("what", "=", "guest")
        .where("subject_id", "=", place.id)
        .where("state", "not in", ["queued", "sending", "waiting"]),
    );
  }
  return queueFamilyMail(ctx, {
    what: "guest",
    childId: personId,
    personId,
    subjectId: place.id,
    to: place.email as string,
    token,
  });
}

/** The place a link opens; null for a wrong one, an old one, and one given up. */
export async function placeForLink(
  ctx: Pick<HandlerContext, "db" | "now">,
  id: string,
  token: string,
): Promise<OrderPersonRow | null> {
  if (!TOKEN.test(token)) return null;
  const row = await ctx.db
    .selectFrom("core_order_person as g")
    .innerJoin("core_person as p", "p.id", "g.person_id")
    .selectAll("g")
    .where("g.id", "=", id)
    .where("g.token_hash", "=", await sha256Hex(token))
    .where("g.state", "=", "going")
    .where("p.deleted_at", "is", null)
    .executeTakeFirst();
  return row && (row.token_until ?? "") > ctx.now ? row : null;
}
