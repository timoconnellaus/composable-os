// An emergency contact a business needs (stage 178, ADR 2383): a member's own booking or purchase of
// a plan or pass is refused until there is one. Never staff's, an AI's, a visitor's or the host's own.
import { ValidationError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import { bookedPerson } from "../person-stops/enforce.ts";
import { callerOf, type Mover } from "../records/transitions.ts";
import { loadCareSettings } from "./settings.ts";
import { contactOf } from "./store.ts";

export const CONTACT_RULE = "emergency_contact_needed";

/** Asked as it is, not through a record: a paid place is made as the host (orders/moves.ts). */
export async function requireContact(ctx: HandlerContext, personId: string | null): Promise<void> {
  // Inside a member's own write the principal is the host's; the caller is who asked.
  const caller = callerOf(ctx);
  if (!personId || caller.kind !== "customer") return;
  if ((await loadCareSettings(ctx.db)).emergency !== "needed") return;
  if (await contactOf(ctx.db, personId)) return;
  const self = caller.personId === personId;
  throw new ValidationError(
    self
      ? "Tell us who to call in an emergency first. Add them in Account."
      : "Tell us who to call for them in an emergency first. Add them in Account.",
    { rule: CONTACT_RULE, personId, self },
  );
}

/** Joining: only things with ages (a plan, a pass) are. */
export async function enforceContactPurchase(
  ctx: HandlerContext,
  objects: readonly string[],
  personId: string | null,
): Promise<void> {
  if (objects.some((name) => getObject(name)?.ages)) await requireContact(ctx, personId);
}

/** A record that books a Person, entering a state that books them. */
export async function enforceContactEntry(
  ctx: HandlerContext,
  object: ObjectDefinition,
  before: Record<string, unknown> | null,
  after: Record<string, unknown>,
  by: Mover,
  imported: boolean,
): Promise<void> {
  if (by === "host" || imported) return;
  await requireContact(ctx, bookedPerson(object, before, after));
}
