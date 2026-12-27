// The operations several of which may be saved as one unit (ADR 2601). A list, not a rule worked
// out from the operation, because what matters is what its handler does besides its writes: an
// operation in a unit may be undone after its handler has finished, so it must have sent nothing,
// stored no file and started no work, and what it reads must be right inside the unit.
//
// To add one, read its handler and everything it returns `afterCommit` for: it may only read and
// queue writes, through `ctx.db`, `ctx.records` and `ctx.write`. Nothing that reaches a gatekeeper,
// a model, a file store, mail or another extension's tool belongs here.
import { ForbiddenError, GateDeniedError } from "./errors.ts";

const JOINS: ReadonlySet<string> = new Set([
  "activity.get",
  "activity.log",
  "organisation.get",
  "person.get",
  "record.count",
  "record.create",
  "record.createMany",
  "record.delete",
  "record.get",
  "record.list",
  "record.restore",
  "record.update",
  "task.complete",
  "task.create",
  "task.get",
  "task.list",
  "task.reopen",
  "task.update",
]);

/** Whether the operation may be called in an open unit. */
export function joinsUnit(name: string): boolean {
  return JOINS.has(name);
}

/** The refusal of one that may not. */
export function notInUnit(name: string): ForbiddenError {
  return new ForbiddenError(
    `${name} cannot be saved together with others: it may do something that cannot be undone. Call it before or after.`,
    { rule: "not_in_a_unit", operation: name },
  );
}

/** The refusal of a call in a unit that would wait for a person: no part of a unit can. */
export function needsApprovalInUnit(name: string, source?: string): GateDeniedError {
  return new GateDeniedError(
    `${name} would wait for approval here, and part of a unit cannot wait, so nothing in it ` +
      "was saved. Call it on its own, or have the whole tool approved.",
    { rule: "unit_needs_approval", operation: name, ...(source ? { source } : {}) },
  );
}
