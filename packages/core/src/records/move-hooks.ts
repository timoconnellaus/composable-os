// The hooks platform code runs when a record moves (ADR 0426). A module of its own that imports no
// code: the modules that register at load (orders, discounts, stock) are ones the transition engine
// (lifecycle.ts) reaches itself, so a registry kept there could be asked before it exists.
import type { ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import type { Mover, Position } from "./transitions.ts";

/** A move the engine has allowed, as a hook sees it. */
export interface RecordMove {
  readonly object: ObjectDefinition;
  readonly id: string;
  /** The position left; null when the record was created into `to`, or it cannot be read. */
  readonly from: Position | null;
  readonly to: Position;
  readonly by: Mover;
  /** The record's values before the write (null on create) and as the write leaves it. */
  readonly before: Record<string, unknown> | null;
  readonly after: Record<string, unknown>;
}

/**
 * Platform code that acts when a record of one object moves: it queues its own statements with
 * `ctx.write`, so they commit in the batch of the write that made the move, or not at all, and it
 * may throw to refuse the write. It runs for every actor and in the approval queue's dry run.
 */
export type MoveHook = (ctx: HandlerContext, move: RecordMove) => void | Promise<void>;

const moveHooks = new Map<string, MoveHook[]>();

/**
 * Registers a hook for an object's moves. For platform code only, at module load: a behaviour
 * the host enforces (`capacity` confirming and releasing an order's holds, `sellable` granting
 * what a paid line grants). It is not in the SDK or the contract, so no extension can hook a
 * write (ADR 0404). Returns a function that removes the hook (tests).
 */
export function onRecordMove(object: string, hook: MoveHook): () => void {
  const hooks = moveHooks.get(object) ?? [];
  hooks.push(hook);
  moveHooks.set(object, hooks);
  return () => {
    const at = hooks.indexOf(hook);
    if (at >= 0) hooks.splice(at, 1);
  };
}

const everyMoveHooks: MoveHook[] = [];

/**
 * Registers a hook for every object's moves: a behaviour declared on objects the registry learns
 * at run time (`sellable.moves`, ADR 0560), which reads the declaration itself and returns at once
 * for an object without it. Platform code only, at module load, as `onRecordMove`.
 */
export function onEveryRecordMove(hook: MoveHook): () => void {
  everyMoveHooks.push(hook);
  return () => {
    const at = everyMoveHooks.indexOf(hook);
    if (at >= 0) everyMoveHooks.splice(at, 1);
  };
}

/** The hooks a move of `object` runs: its own, then those for every object. */
export function hooksFor(object: string): readonly MoveHook[] {
  return [...(moveHooks.get(object) ?? []), ...everyMoveHooks];
}
