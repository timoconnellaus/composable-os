// A guest signs from a link (stage 178, ADR 2381). Staff send it to somebody who comes as a guest or
// to watch: they need no account. It opens one page, which shows what is due for them, and signs
// once. A wrong id, a wrong token and an old link are one answer. Never for a child: a parent signs
// for them (ADR 2232).
import type { CoreAgreementLinkTable } from "@composable-os/db";
import { type Selectable, sql } from "kysely";
import { sha256Hex, toHex } from "../digest.ts";
import { ForbiddenError, RateLimitedError, ValidationError } from "../errors.ts";
import { hasWebAddress } from "../family/names.ts";
import { newId } from "../ids.ts";
import type { HandlerContext } from "../operation.ts";
import { jsonList } from "../records/common.ts";
import { firstNameOf, paperCopyAddress } from "./copy.ts";
import { bumpRev } from "./documents.ts";
import {
  acceptanceKey,
  acceptancesOf,
  appliesTo,
  attachedDocuments,
  countingAcceptance,
  isMinor,
  type PersonFacts,
  personFacts,
} from "./due.ts";
import { queueWaiverMail } from "./waiver-mail.ts";

export type LinkRow = Selectable<CoreAgreementLinkTable>;
export type LinkAs = LinkRow["as"];

const DAY = 86_400_000;
/** How long an emailed link works. */
export const LINK_DAYS = 14;
/** The most links sent to one person in a day. */
export const LINKS_A_DAY = 3;
const TOKEN = /^[0-9a-f]{64}$/;

/** The versions somebody still has to agree to for themselves, a part straight after its base. */
export async function dueToSign(
  db: HandlerContext["db"],
  personId: string,
  facts: PersonFacts,
  now: string,
): Promise<string[]> {
  // What only a payer agrees to is asked when they pay.
  const docs = (await attachedDocuments(db, null)).filter(
    (d) => d.who === "participant" && appliesTo(d, facts),
  );
  const accepted = await acceptancesOf(
    db,
    [personId],
    docs.map((d) => d.id),
  );
  return docs
    .filter(
      (doc) =>
        !countingAcceptance(doc, facts, accepted.get(acceptanceKey(personId, doc.id)) ?? [], now)
          .acceptance,
    )
    .map((doc) => doc.current.id);
}

/** Emails somebody a link to sign what is due for them. Gives the link and its email, to send now. */
export async function sendLink(
  ctx: HandlerContext,
  personId: string,
  as: LinkAs,
): Promise<{ id: string; mailId: string; to: string; expiresAt: string }> {
  const facts = await personFacts(ctx.db, personId, ctx.now);
  if (isMinor(facts)) {
    throw new ForbiddenError("A parent or guardian signs for them. Ask the parent to sign.", {
      rule: "agreement_minor",
    });
  }
  const to = await paperCopyAddress(ctx.db, personId);
  if (!to) {
    throw new ValidationError("Add their email address first, then send the link.", {
      rule: "signing_no_address",
    });
  }
  if (hasWebAddress(await firstNameOf(ctx.db, personId))) {
    throw new ValidationError("Their name has a web address in it. Put the name right first.", {
      rule: "name_web_address",
    });
  }
  // Asked as what this link makes them, unless they are a member.
  const asked: PersonFacts =
    facts.as === "members" ? facts : { ...facts, as: as === "guest" ? "guests" : "watchers" };
  if (!(await dueToSign(ctx.db, personId, asked, ctx.now)).length) {
    throw new ValidationError("They have nothing to sign.", { rule: "signing_not_needed" });
  }
  const { n } = await ctx.db
    .selectFrom("core_agreement_link")
    .select((eb) => eb.fn.countAll().as("n"))
    .where("person_id", "=", personId)
    .where("created_at", ">", new Date(Date.parse(ctx.now) - DAY).toISOString())
    .executeTakeFirstOrThrow();
  if (Number(n) >= LINKS_A_DAY) {
    throw new RateLimitedError("Enough links were sent to them today. Try again tomorrow.", {
      retryAfterSeconds: DAY / 1000,
    });
  }
  const id = newId("agreementLink");
  const token = toHex(crypto.getRandomValues(new Uint8Array(32)));
  const expiresAt = new Date(Date.parse(ctx.now) + LINK_DAYS * DAY).toISOString();
  ctx.write(
    ctx.db
      .updateTable("core_agreement_link")
      .set({ state: "cancelled", token_hash: null })
      .where("person_id", "=", personId)
      .where("state", "=", "waiting"),
    ctx.db.insertInto("core_agreement_link").values({
      id,
      person_id: personId,
      as,
      state: "waiting",
      email: to,
      token_hash: await sha256Hex(token),
      expires_at: expiresAt,
      sent_by: ctx.user.id,
      created_at: ctx.now,
    }),
    // What they come as is what a document asks by.
    bumpRev(ctx.db),
  );
  const mailId = queueWaiverMail(ctx, {
    what: "link",
    personId,
    toPersonId: personId,
    subjectId: id,
    to,
    token,
  });
  return { id, mailId, to, expiresAt };
}

/** What a link opens: one still to sign, or one that was signed with it; null for all else. */
export async function linkFor(
  ctx: Pick<HandlerContext, "db" | "now">,
  id: string,
  token: string,
): Promise<LinkRow | null> {
  if (!TOKEN.test(token)) return null;
  const row = await ctx.db
    .selectFrom("core_agreement_link as l")
    .innerJoin("core_person as p", "p.id", "l.person_id")
    .selectAll("l")
    .where("l.id", "=", id)
    .where("l.token_hash", "=", await sha256Hex(token))
    .where("l.state", "in", ["waiting", "signed"])
    .where("l.expires_at", ">", ctx.now)
    .where("p.deleted_at", "is", null)
    .executeTakeFirst();
  return row ?? null;
}

/** The newest link of a Person, for staff. */
export async function newestLink(
  db: HandlerContext["db"],
  personId: string,
): Promise<LinkRow | null> {
  const row = await db
    .selectFrom("core_agreement_link")
    .selectAll()
    .where("person_id", "=", personId)
    .where("state", "!=", "cancelled")
    .orderBy("created_at", "desc")
    .orderBy("id", "desc")
    .limit(1)
    .executeTakeFirst();
  return row ?? null;
}

/** Moves the merged Person's links and emails to the survivor, who keeps one waiting link. */
export function queueMergeWaivers(ctx: HandlerContext, survivorId: string, mergedId: string): void {
  const { db } = ctx;
  ctx.write(
    // A link was proof of the merged record's address, so one still waiting ends.
    db
      .updateTable("core_agreement_link")
      .set({ state: "cancelled", token_hash: null })
      .where("person_id", "=", mergedId)
      .where("state", "=", "waiting"),
    db
      .updateTable("core_agreement_link")
      .set({ person_id: survivorId })
      .where("person_id", "=", mergedId),
    db
      .updateTable("core_waiver_mail")
      .set({ person_id: survivorId })
      .where("person_id", "=", mergedId),
    db
      .updateTable("core_waiver_mail")
      .set({ to_person_id: survivorId })
      .where("to_person_id", "=", mergedId),
  );
}

/** Deletes these People's links, and every email to them or about them. */
export function queueEraseWaivers(
  ctx: HandlerContext,
  personIds: readonly string[],
  addresses: readonly string[],
): void {
  if (!personIds.length) return;
  const erased = jsonList(personIds);
  const theirs = jsonList(addresses.map((address) => address.trim().toLowerCase()));
  const { db } = ctx;
  ctx.write(
    db
      .deleteFrom("core_waiver_mail")
      .where((eb) =>
        eb.or([
          eb("person_id", "in", erased),
          eb("to_person_id", "in", erased),
          eb(sql<string>`lower(to_address)`, "in", theirs),
        ]),
      ),
    db.deleteFrom("core_agreement_link").where("person_id", "in", erased),
  );
}
