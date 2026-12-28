// What a Person holds, for a window's numbers (stage 153, ADR 2130). A holder may give a window of
// what it pays for a number of its own (`allowance.holds.windows`): a plan that books 14 days
// ahead where others book 7. A window that names one with `held` reads it here, from the live
// holders that cover the record at its time, whether or not they have a use left: a member who
// used this week's three visits still holds the plan. A pass with nothing left on it is over.
import type { ObjectDefinition } from "../fields/types.ts";
import { pathReader, UNREADABLE } from "../records/windows.ts";
import type { Reader } from "../visibility/index.ts";
import { TOTAL_PERIOD } from "./periods.ts";
import {
  type Candidate,
  cannotPay,
  holdersOf,
  type Places,
  placesFor,
  readSpender,
  spenderOf,
  type Values,
} from "./records.ts";

/** One holder and the numbers it gives, by name; null where it gives none. */
interface Holding {
  readonly candidate: Candidate;
  readonly windows: Readonly<Record<string, number | null>>;
}

/** What a Person holds, and the locations it is judged by (ADR 2281). */
interface Holdings {
  readonly held: readonly Holding[];
  readonly places: Places;
}

/** What one call has read already, shared between its readers: a page of classes reads once. */
export interface HeldCache {
  /** A Person's holders, by the object they pay for and the Person. */
  readonly holders: Map<string, Promise<Holdings>>;
  /** What the host fills on a record, by the record as the write leaves it. */
  readonly spenders: WeakMap<object, ReturnType<typeof readSpender>>;
  /** Records it reads through a relation, by id, when the caller has them (a page of classes). */
  readonly related: Map<string, Values>;
}

export function heldCache(): HeldCache {
  return { holders: new Map(), spenders: new WeakMap(), related: new Map() };
}

function asNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "" || value === UNREADABLE) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

async function load(ctx: Reader, object: ObjectDefinition, person: string): Promise<Holdings> {
  const out: Holding[] = [];
  // Only one that could be live now or later: an ended or trashed one gives nothing.
  const live = (await holdersOf(ctx, object, person)).filter(
    (c) => c.terms.live && !c.terms.trashed,
  );
  const places = await placesFor(ctx, person, live);
  if (!live.length) return { held: out, places };
  // Nor does a pass with none of its uses left: it never pays for anything again.
  const finished = await ctx.db
    .selectFrom("core_allowance_period")
    .select(["object_type", "record_id"])
    .where("period", "=", TOTAL_PERIOD.key)
    .where(
      "record_id",
      "in",
      live.map((c) => c.id),
    )
    .whereRef("used", ">=", "uses")
    .execute();
  const spent = new Set(finished.map((r) => `${r.object_type}:${r.record_id}`));
  for (const candidate of live) {
    if (spent.has(`${candidate.object.name}:${candidate.id}`)) continue;
    const windows: Record<string, number | null> = {};
    const reader = pathReader(ctx, candidate.object, candidate.values);
    for (const [term, path] of Object.entries(candidate.def.windows ?? {})) {
      windows[term] = asNumber(await reader.read(path));
    }
    out.push({ candidate, windows });
  }
  return { held: out, places };
}

/**
 * The numbers the holders of `after`'s Person give for `term`: one entry for each live holder that
 * covers the record at its time, null where that holder gives none. Empty for nobody (a guest) and
 * for someone who holds nothing that covers it.
 */
export async function heldTerms(
  ctx: Reader & { readonly now?: string },
  object: ObjectDefinition,
  after: Values,
  term: string,
  cache: HeldCache = heldCache(),
): Promise<(number | null)[]> {
  const def = spenderOf(object);
  const person = def ? after[def.person] : null;
  if (!def || typeof person !== "string" || !person) return [];
  const key = `${object.name}:${person}`;
  const holders = cache.holders.get(key) ?? load(ctx, object, person);
  cache.holders.set(key, holders);
  const { held, places } = await holders;
  if (!held.length) return [];
  const now = ctx.now ?? new Date().toISOString();
  const read =
    cache.spenders.get(after) ??
    readSpender({ db: ctx.db, now }, object, def, after, {
      needAt: false,
      overrides: cache.related,
    });
  cache.spenders.set(after, read);
  const { values, at } = await read;
  return held
    .filter(
      (h) => cannotPay(h.candidate, object, { ...after, ...values }, at, now, places) === null,
    )
    .map((h) => h.windows[term] ?? null);
}
