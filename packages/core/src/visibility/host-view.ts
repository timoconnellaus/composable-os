// The host's own view inside a caller's call: for platform code that writes records the caller may
// not (the order's place, a pair of shoes kept with a booking).
import { type HandlerContext, type RecordChange, recordHostChange } from "../operation.ts";
import { orgReader } from "./index.ts";

/**
 * A view of the context the host writes the record with: org-wide reads (a class type the public
 * cannot read is still the host's to read for the rules), its change recorded as the host's own
 * (ADR 0428), and an author for the row. Not a spread: on a guest's call the context has members
 * that throw when read.
 */
export function hostView(ctx: HandlerContext): HandlerContext {
  if (ctx.principal.kind === "staff") return ctx;
  const caller = ctx.principal;
  return Object.create(ctx, {
    principal: { value: orgReader(ctx.db).principal },
    onBehalfOf: { value: caller },
    actor: { value: "automation" },
    user: {
      value: {
        id: caller.kind === "customer" ? caller.customerId : "public",
        email: "",
        name: caller.kind,
        role: "viewer",
      },
    },
    recordChange: { value: (change: RecordChange) => recordHostChange(ctx, change) },
  }) as HandlerContext;
}
