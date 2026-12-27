// What a pack's tool may ask about records kept private to one person (ADR 2320).
import { z } from "zod";
import { isMinor, personFacts } from "../agreements/due.ts";
import { NotFoundError, UnknownOperationError, ValidationError } from "../errors.ts";
import { isShippedPack } from "../extensions/is-shipped.ts";
import { defineOperation } from "../operation.ts";
import { looksAfterOwner } from "../visibility/private.ts";
import { objectName, requireExtensionObject } from "./record-shape.ts";

/**
 * Whether records of an object kept for adults (`customer.adults`) may be made for a person, so a
 * tool offers them only where the host would take one. The host refuses the write whatever a tool
 * answers; an unknown age is an adult's here as it is there.
 */
export const recordAdultMayKeep = defineOperation({
  name: "record.adultMayKeep",
  description:
    "From a tool of the extension that owns it: whether private records of an object kept for " +
    "adults may be made for a person: the caller, for a customer; for a member of staff, someone " +
    "they look after now; for a shipped pack's automation, anyone (ADR 2360). Never an age or a " +
    "date. Read-only.",
  input: z.object({
    object: objectName,
    personId: z.string().min(1).max(64).optional().describe("Staff: the Person (per_…)"),
  }),
  output: z.object({ may: z.boolean() }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer"],
  toolOnly: true,
  // Reads the host's own answer to who is a child, not a record of the object (ADR 2320).
  hostInternal: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const object = requireExtensionObject(input.object);
    const caller = ctx.callingTool?.extension ?? ctx.extension?.id;
    if (!object.customer?.adults || object.extension !== caller) {
      throw new ValidationError("Only the extension that keeps these records for adults may ask");
    }
    const { principal } = ctx;
    if (principal.kind === "customer") {
      return { may: !isMinor(await personFacts(ctx.db, principal.personId, ctx.now)) };
    }
    if (ctx.actor === "automation") {
      // Nobody is asked for what the host would not take from them: the pack's own daily work.
      if (!(await isShippedPack(ctx.db, caller))) {
        throw new UnknownOperationError("record.adultMayKeep");
      }
      const facts = await personFacts(ctx.db, input.personId ?? "", ctx.now);
      if (!facts.exists) throw new NotFoundError("person", input.personId ?? "");
      return { may: !isMinor(facts) };
    }
    if (!input.personId || !(await looksAfterOwner(ctx, object, input.personId))) {
      throw new NotFoundError("person", input.personId ?? "");
    }
    return { may: !isMinor(await personFacts(ctx.db, input.personId, ctx.now)) };
  },
});
