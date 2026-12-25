// "Book anyway" (stage 144, ADR 2041): a person on the staff lets one person past a rule that would
// refuse them. One shape for every such rule: the call carries `anyway`, with a reason when they
// give one; it is a person's act, never an AI's or an automation's; and what was let past is kept
// where the thing itself is kept (a booking's own fields), and in the audit log with the call.
import type { Anyway } from "@composable-os/sdk";
import { ForbiddenError } from "../errors.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import { callerOf } from "./transitions.ts";

const personOnly = () =>
  new ForbiddenError("Only a person on the staff may go ahead anyway", { rule: "anyway_person" });

/** Whether a person on the staff made this call themselves, or made it to the pack's tool. */
export function isStaffPersonsCall(ctx: HandlerContext): boolean {
  // A customer's write runs under the host's view: it is theirs, and has no staff member.
  if (callerOf(ctx).kind !== "staff" || ctx.markStanding === "ai") return false;
  return ctx.extension ? ctx.extension.tool?.calledBy?.actor === "human" : ctx.actor === "human";
}

/**
 * Refuses a record that says someone was let past a rule unless a person on the staff said so: by
 * their own call, or by one they made to the pack's tool. An assistant's, an automation's, a
 * member's, and an assistant's that a person approved, are refused.
 */
export function assertPersonLetsPast(ctx: HandlerContext): void {
  if (!isStaffPersonsCall(ctx)) throw personOnly();
}

/** The rules of `rules` that `anyway` names, for a person on the staff; none when it is not given. */
export function letPast<R extends string>(
  ctx: Pick<HandlerContext, "principal" | "actor">,
  anyway: Anyway | undefined,
  rules: readonly R[],
): readonly R[] {
  if (!anyway) return [];
  if (ctx.principal.kind !== "staff" || ctx.actor !== "human") {
    throw personOnly();
  }
  return rules.filter((rule) => anyway.rules.some((shown) => shown === rule));
}

/** The rules a record says someone was let past (`anywayRules`), as read or as written. */
export const rulesIn = (value: unknown): ReadonlySet<string> => {
  let list = value;
  if (typeof list === "string") {
    try {
      list = JSON.parse(list);
    } catch {
      list = [];
    }
  }
  return new Set(Array.isArray(list) ? list.map(String) : []);
};

/** The two fields of `anywayFields` (SDK), emptied: the rules let past and the reason. */
export const anywayCleared = (object: ObjectDefinition, rules: string | undefined) =>
  Object.fromEntries(
    [rules, "anywayReason"]
      .filter((name) => name && object.fields.some((f) => f.name === name))
      .map((name) => [name, null]),
  );
