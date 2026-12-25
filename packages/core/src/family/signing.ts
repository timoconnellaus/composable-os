// Signing for a child (stage 163, ADR 2232): who asked, who signed, and what they signed. What a
// signature lets a child do is family/signed.ts's.
//
// - A parent on the account signs in the app: the link to the child is the proof of who they are.
// - A child who joins alone gives a parent's name and email. The parent gets a link: they read the
//   page, say what they are to the child, and sign. It opens this one page and signs once. It does
//   not put the child on anyone's account: that stays the parent's or the staff's to do.
// - Staff record one signed on paper.
//
// A link holds 256 random bits, kept as a SHA-256 only, and stops after two weeks, when it is used,
// and when another is sent. A wrong id, a wrong token and an old link are one answer.
import type { CoreGuardianSigningTable } from "@composable-os/db";
import type { Selectable } from "kysely";
import { businessName, firstNameOf, paperCopyAddress } from "../agreements/copy.ts";
import { isMinor, personFacts } from "../agreements/due.ts";
import { usableAddress } from "../customers/address-person.ts";
import { sha256Hex, toHex } from "../digest.ts";
import { ConflictError, ForbiddenError, RateLimitedError, ValidationError } from "../errors.ts";
import { newId } from "../ids.ts";
import type { HandlerContext } from "../operation.ts";
import { queueFamilyMail } from "./mail.ts";
import { hasWebAddress } from "./names.ts";
import { signingOf } from "./signed.ts";

export type SigningRow = Selectable<CoreGuardianSigningTable>;

const DAY = 86_400_000;
/** How long an emailed link works. */
export const SIGNING_LINK_DAYS = 14;
/** The most links sent for one child in a day: nobody's inbox is filled through this. */
export const SIGNING_LINKS_A_DAY = 3;
const TOKEN = /^[0-9a-f]{64}$/;

/** The sentence a parent or guardian signs, kept with their signature as it was shown. */
export async function signingStatement(ctx: HandlerContext, personId: string): Promise<string> {
  const [child, business] = await Promise.all([
    firstNameOf(ctx.db, personId),
    businessName(ctx.db),
  ]);
  return `I am ${child || "this child"}'s parent or guardian, and I agree to them joining ${business.name}.`;
}

/** Refuses unless a parent has to sign for them and nobody has. */
async function requireNeeded(ctx: HandlerContext, personId: string): Promise<void> {
  const state = (await signingOf(ctx.db, [personId], ctx.now)).get(personId)?.state ?? "none";
  if (state === "signed") {
    throw new ConflictError("A parent or guardian has signed already.", { rule: "signing_signed" });
  }
  if (state === "none") {
    throw new ValidationError("Nobody has to sign for them.", { rule: "signing_not_needed" });
  }
}

/** Ends the link that is waiting, if there is one: it is replaced, or somebody has signed. */
function closeWaiting(ctx: HandlerContext, personId: string): void {
  ctx.write(
    ctx.db
      .updateTable("core_guardian_signing")
      .set({ state: "cancelled", token_hash: null })
      .where("person_id", "=", personId)
      .where("state", "=", "waiting"),
  );
}

/** Emails a parent or guardian a link to sign for `personId`. Gives the email's id, to send now. */
export async function askGuardian(
  ctx: HandlerContext,
  personId: string,
  to: { name: string; email: string },
): Promise<string> {
  await requireNeeded(ctx, personId);
  // Both names go into an email to any address the child gives.
  if (hasWebAddress(to.name)) {
    throw new ValidationError(
      "Give just the parent's name. It can't have a web address in it, or a full stop inside a word.",
      { field: "name", rule: "name_web_address" },
    );
  }
  if (hasWebAddress(await firstNameOf(ctx.db, personId))) {
    throw new ValidationError(
      "The child's name on file has a web address in it. Put the name right first.",
      { rule: "name_web_address" },
    );
  }
  const email = await usableAddress(ctx, to.email);
  const own = await ctx.db
    .selectFrom("core_person_emails")
    .select("email")
    .where("person_id", "=", personId)
    .execute();
  if (own.some((e) => e.email === email) || (await paperCopyAddress(ctx.db, personId)) === email) {
    throw new ValidationError("That is the child's own address. Give the parent's.", {
      field: "email",
      rule: "signing_own_address",
    });
  }
  const { n } = await ctx.db
    .selectFrom("core_guardian_signing")
    .select((eb) => eb.fn.countAll().as("n"))
    .where("person_id", "=", personId)
    .where("by", "=", "link")
    .where("created_at", ">", new Date(Date.parse(ctx.now) - DAY).toISOString())
    .executeTakeFirstOrThrow();
  if (Number(n) >= SIGNING_LINKS_A_DAY) {
    throw new RateLimitedError("Enough links were sent today. Try again tomorrow.", {
      retryAfterSeconds: DAY / 1000,
    });
  }
  const id = newId("guardianSigning");
  const token = toHex(crypto.getRandomValues(new Uint8Array(32)));
  closeWaiting(ctx, personId);
  ctx.write(
    ctx.db.insertInto("core_guardian_signing").values({
      id,
      person_id: personId,
      by: "link",
      state: "waiting",
      signer_name: to.name,
      signer_email: email,
      token_hash: await sha256Hex(token),
      expires_at: new Date(Date.parse(ctx.now) + SIGNING_LINK_DAYS * DAY).toISOString(),
      created_at: ctx.now,
    }),
  );
  return queueFamilyMail(ctx, {
    what: "sign",
    childId: personId,
    personId: null,
    subjectId: id,
    to: email,
    token,
  });
}

/** A parent signed in to their own account signs for a child on it. */
export async function signAsParent(
  ctx: HandlerContext,
  personId: string,
  guardianId: string,
  input: { typedName: string; relationship: string },
): Promise<void> {
  await requireNeeded(ctx, personId);
  if (isMinor(await personFacts(ctx.db, guardianId, ctx.now))) {
    throw new ForbiddenError("A parent or guardian signs, and you are not old enough.", {
      rule: "signing_minor",
    });
  }
  closeWaiting(ctx, personId);
  await insertSigned(ctx, personId, {
    by: "guardian",
    guardian_id: guardianId,
    signer_name: input.typedName,
    relationship: input.relationship,
  });
}

/** Staff keep a signature given on paper. */
export async function recordPaper(
  ctx: HandlerContext,
  personId: string,
  input: { signerName: string; relationship: string; signedOn: string },
): Promise<void> {
  await requireNeeded(ctx, personId);
  if (input.signedOn > ctx.now.slice(0, 10)) {
    // A day ahead of UTC is still today somewhere; the database keeps the day as given.
    const tomorrow = new Date(Date.parse(ctx.now) + DAY).toISOString().slice(0, 10);
    if (input.signedOn > tomorrow) {
      throw new ValidationError("That day has not come yet.", { field: "signedOn" });
    }
  }
  closeWaiting(ctx, personId);
  await insertSigned(ctx, personId, {
    by: "paper",
    signer_name: input.signerName,
    relationship: input.relationship,
    signed_on: input.signedOn,
    recorded_by: ctx.user.id,
  });
}

async function insertSigned(
  ctx: HandlerContext,
  personId: string,
  values: Pick<SigningRow, "by" | "signer_name" | "relationship"> & Partial<SigningRow>,
): Promise<void> {
  ctx.write(
    ctx.db.insertInto("core_guardian_signing").values({
      ...values,
      id: newId("guardianSigning"),
      person_id: personId,
      state: "signed",
      statement: await signingStatement(ctx, personId),
      signed_at: ctx.now,
      created_at: ctx.now,
    }),
  );
}

/** What a link opens: one still to sign, or one that was signed with it; null for all else. */
export async function signingForLink(
  ctx: Pick<HandlerContext, "db" | "now">,
  id: string,
  token: string,
): Promise<SigningRow | null> {
  if (!TOKEN.test(token)) return null;
  const row = await ctx.db
    .selectFrom("core_guardian_signing as s")
    .innerJoin("core_person as p", "p.id", "s.person_id")
    .selectAll("s")
    .where("s.id", "=", id)
    .where("s.token_hash", "=", await sha256Hex(token))
    .where("s.state", "in", ["waiting", "signed"])
    .where("p.deleted_at", "is", null)
    .executeTakeFirst();
  if (!row || (row.expires_at ?? "") <= ctx.now) return null;
  return row;
}

/** Signs from the link, in the calling batch, and queues the child's email that they can join. */
export async function signFromLink(
  ctx: HandlerContext,
  row: SigningRow,
  input: { typedName: string; relationship: string },
): Promise<string | null> {
  if (row.state === "signed") {
    throw new ConflictError("This is signed already.", { rule: "signing_signed" });
  }
  if (!isMinor(await personFacts(ctx.db, row.person_id, ctx.now))) {
    throw new ConflictError("They are old enough to sign for themselves.", {
      rule: "signing_not_needed",
    });
  }
  ctx.write(
    // The unique index on a signed child refuses a second signature made meanwhile.
    ctx.db
      .updateTable("core_guardian_signing")
      .set({
        state: "signed",
        signer_name: input.typedName,
        relationship: input.relationship,
        statement: await signingStatement(ctx, row.person_id),
        signed_at: ctx.now,
      })
      .where("id", "=", row.id)
      .where("state", "=", "waiting"),
  );
  const to = await paperCopyAddress(ctx.db, row.person_id);
  return to
    ? queueFamilyMail(ctx, {
        what: "signed",
        childId: row.person_id,
        personId: row.person_id,
        subjectId: row.id,
        to,
      })
    : null;
}

/** Whether the child is emailed that this one was signed: false when they have no address. */
export async function childEmailed(db: HandlerContext["db"], signingId: string): Promise<boolean> {
  const mail = await db
    .selectFrom("core_family_mail")
    .select("id")
    .where("what", "=", "signed")
    .where("subject_id", "=", signingId)
    .where("state", "not in", ["failed", "cancelled"])
    .executeTakeFirst();
  return mail !== undefined;
}
