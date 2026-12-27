// Where a closure shuts (stage 168, ADR 2285): the locations it names in the many relation its
// schedule declares (`closures.at`), or, naming none, every location.
import { jsonColumnOr } from "@composable-os/db";
import { fieldStorage } from "../extensions/schema.ts";
import type { ObjectDefinition } from "../fields/types.ts";

/** The column holding the locations a closure names, when its schedule declares them. */
export function closureAtColumn(
  closure: ObjectDefinition | undefined,
  at: string | undefined,
): string | undefined {
  return closure && at ? (fieldStorage(closure.name, at)?.column ?? undefined) : undefined;
}

/** The locations a closure names, from its column or its value; empty: every one. */
export function closureAt(value: unknown): string[] {
  const list = jsonColumnOr<unknown>(value, []);
  return Array.isArray(list) ? list.filter((v): v is string => typeof v === "string") : [];
}

/** Whether a closure naming `at` shuts what is at `location`. */
export const shuts = (at: readonly string[], location: string | null): boolean =>
  !at.length || (location !== null && at.includes(location));
