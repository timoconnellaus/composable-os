// Who may be told why someone is on hold (ADRs 2060 and 2371): the person themselves, and whoever
// answers for them; a person on the staff with `people:hold`, but not for a health check, which is
// for staff with `agreements:health`. Never an AI, an automation or a tool a person only approved.
//
// A child is not told of theirs: their parent or guardian answered it, and is (ADR 0643).
import { isMinor, personFacts } from "../agreements/due.ts";
import type { HandlerContext } from "../operation.ts";
import { holdsPermission } from "../principals.ts";
import { isStaffPersonsCall } from "../records/anyway.ts";
import { callerOf } from "../records/transitions.ts";
import { isLiveDependant } from "../visibility/guardians.ts";
import type { Hears } from "./may.ts";

export async function hearsOf(ctx: HandlerContext, personId: string): Promise<Required<Hears>> {
  const caller = callerOf(ctx);
  if (caller.kind === "customer") {
    const health =
      caller.personId === personId
        ? !isMinor(await personFacts(ctx.db, personId, ctx.now))
        : await isLiveDependant(ctx.db, caller.personId, personId);
    return { why: true, health };
  }
  if (!isStaffPersonsCall(ctx)) return { why: false, health: false };
  const holds = (permission: "people:hold" | "agreements:health") =>
    holdsPermission(ctx.user, ctx.permissionGrants, permission);
  return { why: holds("people:hold"), health: holds("agreements:health") };
}
