// A record write the host makes by its own rule, inside a call somebody outside the business made: a
// member pauses or cancels, and the classes they booked in those days are cancelled (stage 162). A
// customer's call has no staff account and may only change what its caller may, so the write is the
// host's (ADR 0428) and the caller is kept as who it was for, as the seam's own writes keep them.
import type { HandlerContext, RecordChange } from "./operation.ts";
import { recordHostChange } from "./operation.ts";
import { orgReader } from "./visibility/index.ts";

/** `ctx` for the record code. A staff call's is as it was. Only for a `hostInternal` operation. */
export function asHost(ctx: HandlerContext): HandlerContext {
  const caller = ctx.principal;
  if (caller.kind === "staff") return ctx;
  const id = caller.kind === "customer" ? caller.customerId : "public";
  return Object.create(ctx, {
    user: { value: { id, email: "", name: caller.kind, role: "viewer" } },
    principal: { value: orgReader(ctx.db).principal },
    onBehalfOf: { value: caller },
    recordChange: { value: (change: RecordChange) => recordHostChange(ctx, change) },
  }) as HandlerContext;
}
