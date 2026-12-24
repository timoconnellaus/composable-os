// One shared module's everyday work, done on whatever product the host runs (stage 78): what
// `modulesTest` (../modules.ts) runs for each general pack under every kind of business. A journey
// says nothing about the product: no word of a trade, and no record another module made.
import { expect } from "vitest";
import type { Actor, ProductHost } from "../index.ts";

export type Journey = (host: ProductHost) => Promise<void>;

export interface Rec {
  id: string;
  title: string;
  values: Record<string, unknown>;
}

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
/** The business's time zone, as `productHost` sets it. */
export const ZONE = "Australia/Sydney";

/** The business's date at `at`. */
export const dateOf = (at: Date): string =>
  new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(at);

export const create = (who: Actor, object: string, values: Record<string, unknown>) =>
  who.call<Rec>("record.create", { object, values });

export const get = (who: Actor, object: string, id: string) =>
  who.call<Rec>("record.get", { object, id });

export const list = async (who: Actor, object: string) =>
  (await who.call<{ items: Rec[] }>("record.list", { object, limit: 50 })).items;

/** Someone the business deals with, by a name no other journey uses. */
export const person = async (who: Actor, givenName: string) =>
  (
    await who.call<{ id: string }>("person.create", {
      givenName,
      familyName: "Journey",
      emails: [{ email: `${givenName.toLowerCase()}@journey.test` }],
    })
  ).id;

/** The actor holding the pack role `key`. */
export function holding(host: ProductHost, key: string): Actor {
  const actor = host.roles[key];
  if (!actor) throw new Error(`No pack role ${key} on this host`);
  return actor;
}

/** The first of `items`, which the journey cannot go on without. */
export function first<T>(items: readonly T[] | undefined, what: string): T {
  expect(items?.length ?? 0, what).toBeGreaterThan(0);
  return (items as readonly T[])[0] as T;
}
