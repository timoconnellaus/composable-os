// Who holds what someone buys (ADR 2231, amending ADRs 0487 and 0540): the payer, unless they name
// someone they may buy for. A customer names a child linked to them now, by the one seam
// (visibility/guardians.ts), and their batch carries the link's guard: a link ended a moment before
// cannot be bought through. Anyone else is not found, as if they were not there. Staff name any
// Person they can read. A visitor signs in first.
import { NotFoundError, ValidationError } from "../errors.ts";
import type { HandlerContext } from "../operation.ts";
import { isLiveDependant, linkGuardStatement } from "../visibility/guardians.ts";

export async function heldBy(
  ctx: HandlerContext,
  payerPersonId: string | null,
  named: string | undefined,
  field: "holderPersonId" | "forPersonId",
): Promise<string | null> {
  if (named === undefined || named === payerPersonId) return payerPersonId;
  const { principal } = ctx;
  if (principal.kind === "customer") {
    if (!(await isLiveDependant(ctx.db, principal.personId, named))) {
      throw new NotFoundError("person", named);
    }
    ctx.write(linkGuardStatement(principal.personId, named));
    return named;
  }
  if (principal.kind !== "staff") {
    throw new ValidationError("Sign in to buy this for someone else", { field, rule: "holder" });
  }
  // Through the seam, as staff read people: one in the Trash (a merged one is) is not found.
  const person = await ctx.records.get("person", named).catch(() => null);
  if (!person) throw new NotFoundError("person", named);
  return named;
}
