// The interface a lock company's module implements (ADR 2500), and which one this deployment uses.
// The company's key is the business's own, set by a person as a setting of the connections process
// only: never in product.ts, never readable back, never in web or worker. One company to a module.
//
// There is no lock company yet: the fake is the only module, until the first business says what is
// on its wall. A module never sends "lock" for a way out, and gives nobody entry to one: whoever is
// inside can always leave, and the lock itself sees to that with no power and no internet.

import { fakeDoorsProvider } from "./fake.js";
import type { DoorEvent, DoorsState, DoorTime } from "./types.js";

/** A person's entry with the numbers of their cards and codes. Never a name. */
export interface KeyedEntry {
  person: string;
  keys: { id: string; kind: "card" | "code"; value: string }[];
  doors: { door: string; kinds: ("card" | "code")[]; times: DoorTime[] }[];
}

export interface DoorsProvider {
  readonly name: string;
  state(): Promise<DoorsState>;
  /** Replaces what is known of each person. A controller that can't be reached is told later. */
  put(entries: readonly KeyedEntry[]): Promise<void>;
  /** Every door stops taking this card or code. */
  dropKey(id: string): Promise<void>;
  /** Throws when the door can't be reached. `ref` comes back with the event. */
  open(door: string, ref: string): Promise<void>;
  /** What happened after `after`, oldest first, at most a few hundred. */
  events(after: string | null): Promise<{ events: DoorEvent[]; after: string | null }>;
}

/** The settings a provider module reads (the connections process's own). */
export type DoorsEnv = {
  DOORS_PROVIDER?: string | undefined;
  BASE_URL?: string | undefined;
  /** Any value lets the fake run off this machine (a staging host). */
  DOORS_FAKE_SECRET?: string | undefined;
};

export interface ProviderModule {
  title: string;
  /** Why it cannot be used here, if it cannot. Names the setting, never its value. */
  unavailable(env: DoorsEnv): string | undefined;
  open(env: DoorsEnv): DoorsProvider;
}

function local(env: DoorsEnv): boolean {
  try {
    const { protocol, hostname } = new URL(env.BASE_URL || "http://localhost:5173");
    return protocol === "http:" && (hostname === "localhost" || hostname === "127.0.0.1");
  } catch {
    return false;
  }
}

export const DOORS_PROVIDERS: Readonly<Record<string, ProviderModule>> = {
  fake: {
    title: "Made-up doors (development)",
    unavailable: (env) =>
      env.DOORS_FAKE_SECRET || local(env)
        ? undefined
        : "The made-up doors run only on localhost, or where DOORS_FAKE_SECRET is set on the " +
          "connections process.",
    open: () => fakeDoorsProvider(),
  },
};

/** The provider DOORS_PROVIDER names, or why there is none to use. */
export function providerModule(
  env: DoorsEnv,
  modules: Readonly<Record<string, ProviderModule>> = DOORS_PROVIDERS,
): { name: string; module: ProviderModule } | { problem: string } {
  const name = env.DOORS_PROVIDER ?? "";
  if (!name) {
    return {
      problem:
        "Doors are not set up in this deployment: DOORS_PROVIDER names the lock company, and a " +
        "person sets its key as a setting of the connections process.",
    };
  }
  const module = Object.hasOwn(modules, name) ? modules[name] : undefined;
  if (!module) return { problem: "DOORS_PROVIDER names no lock company of this release." };
  const why = module.unavailable(env);
  return why ? { problem: why } : { name, module };
}

/** The provider to use, or an Error saying why there is none. */
export function providerFor(
  env: DoorsEnv,
  modules: Readonly<Record<string, ProviderModule>> = DOORS_PROVIDERS,
): DoorsProvider {
  const found = providerModule(env, modules);
  if ("problem" in found) throw new Error(found.problem);
  return found.module.open(env);
}
