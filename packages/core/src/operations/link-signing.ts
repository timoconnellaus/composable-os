// What somebody signs from a link of their own, without an account: the one staff email a guest (stage
// 178, ADR 2381) and the one to a place a friend booked for them (stage 183, ADR 2433). Both open one
// page, ask for the same documents and are signed the same way. A child has no such link: a parent or
// guardian signs for them.
import { z } from "zod";
import { planAcceptance } from "../agreements/accept.ts";
import { answersSchema, signatureSchema, typedNameSchema } from "../agreements/capture.ts";
import { isMinor, type PersonFacts, personFacts } from "../agreements/due.ts";
import { dueToSign } from "../agreements/links.ts";
import { ConflictError, ForbiddenError, ValidationError } from "../errors.ts";
import type { HandlerContext } from "../operation.ts";
import { versionsById } from "./agreement-acceptance.ts";

export const linkInput = (what: string) => ({
  id: z.string().min(1).max(64).describe(what),
  token: z.string().max(128).describe("The token in the link"),
});

/** Who holds a link is whoever has it: public, reviewed (ADR 0402). */
export const onLink = {
  audiences: ["staff", "customer", "public"] as ["staff", "customer", "public"],
  actors: ["human"] as ["human"],
  hostInternal: true,
  mcp: { expose: false },
  redact: ["token", "typedName", "agreements"],
};

const signedShape = z.object({
  typedName: typedNameSchema,
  agreements: z
    .array(
      z
        .object({
          versionId: z.string().min(1).max(64).describe("The version read (agv_…)"),
          signature: signatureSchema.optional(),
          answers: answersSchema.optional(),
        })
        .strict(),
    )
    .min(1)
    .max(20),
});
/** One name typed, and each document agreed to. */
export const signedOnLink = signedShape.shape;

/** What is due, in order. `as`: what the link makes them, unless they are a member. */
export async function documentsOn(ctx: HandlerContext, personId: string, as?: PersonFacts["as"]) {
  const facts = await personFacts(ctx.db, personId, ctx.now);
  if (isMinor(facts)) {
    throw new ForbiddenError("A parent or guardian signs for you. Ask them to sign.", {
      rule: "agreement_minor",
    });
  }
  const asked = as && facts.as !== "members" ? { ...facts, as } : facts;
  const due = await dueToSign(ctx.db, personId, asked, ctx.now);
  const versions = await versionsById(ctx, due);
  return due.flatMap((versionId) => versions.get(versionId) ?? []);
}

/** Queues their agreement to all that is due, and gives the copies to send once it is saved. */
export async function signOnLink(
  ctx: HandlerContext,
  who: { personId: string; email: string | null; linkId?: string },
  due: Awaited<ReturnType<typeof documentsOn>>,
  signed: z.output<typeof signedShape>,
): Promise<string[]> {
  if (!due.length) {
    throw new ConflictError("There is nothing left to sign.", { rule: "signing_not_needed" });
  }
  const missing = due.find((d) => !signed.agreements.some((a) => a.versionId === d.id));
  if (missing) {
    throw new ValidationError(`Read and agree to ${missing.title} too.`, {
      rule: "agreements_due",
      versionId: missing.id,
    });
  }
  const copies: string[] = [];
  for (const document of due) {
    const agreed = signed.agreements.find((a) => a.versionId === document.id);
    const planned = await planAcceptance(
      ctx.db,
      {
        ...who,
        versionId: document.id,
        by: "self",
        accountId: null,
        channel: "link",
        typedName: signed.typedName,
        signature: agreed?.signature,
        answers: agreed?.answers,
      },
      ctx.now,
    );
    ctx.write(...planned.statements);
    copies.push(planned.id);
  }
  return copies;
}
