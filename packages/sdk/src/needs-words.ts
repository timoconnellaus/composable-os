// What something needs first, in words (stage 157, ADR 2170), with nothing else: the host, a pack's
// tools and the apps' screens all say it the same way, and an app takes no schema with it.

/** One thing asked for: a level (this or higher, or no higher than another), or a skill. */
export interface NeedItem {
  /** The object it is a record of: `levels.level`, `levels.skill`. */
  of: string;
  id: string;
  /** For a level: no higher than this one. */
  upTo?: string | undefined;
}

/** What a record needs, as its field holds it. */
export interface Needs {
  /** Whether they need all of `items`, or any one. */
  match: "all" | "any";
  /** Only people under this age need it; null: everyone. */
  under: number | null;
  /**
   * Only people new since this day (`YYYY-MM-DD`) need it (stage 187, ADR 2473): whoever had been
   * here before it is let past. Left out: everyone.
   */
  since?: string | undefined;
  items: NeedItem[];
}

export const NEEDS_MAX_ITEMS = 10;
export const NEEDS_MAX_UNDER = 100;

const DAY = /^\d{4}-\d{2}-\d{2}$/;

const words = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value : null;

/** What a stored value asks for; null when it asks for nothing. */
export function needsIn(value: unknown): Needs | null {
  let given = value;
  if (typeof given === "string") {
    try {
      given = JSON.parse(given);
    } catch {
      return null;
    }
  }
  if (given === null || typeof given !== "object") return null;
  const { match, under, since, items } = given as Record<string, unknown>;
  if (!Array.isArray(items)) return null;
  const asked = items.flatMap((item): NeedItem[] => {
    const { of, id, upTo } = (item ?? {}) as Record<string, unknown>;
    if (!words(of) || !words(id)) return [];
    return [{ of: String(of), id: String(id), ...(words(upTo) ? { upTo: String(upTo) } : {}) }];
  });
  if (!asked.length) return null;
  return {
    match: match === "any" ? "any" : "all",
    under: typeof under === "number" && under > 0 ? Math.floor(under) : null,
    ...(typeof since === "string" && DAY.test(since) ? { since } : {}),
    items: asked,
  };
}

/** "A", "A and B", "A, B or C". */
export function needsList(names: readonly string[], match: Needs["match"]): string {
  const last = names.at(-1) ?? "";
  if (names.length < 2) return last;
  return `${names.slice(0, -1).join(", ")} ${match === "any" ? "or" : "and"} ${last}`;
}

/** One need by name: "Green belt", "White belt to Orange belt". */
export const needName = (from: string, to?: string | null) =>
  to && to !== from ? `${from} to ${to}` : from;

/**
 * What something needs, as it stands on its own: "Needs Reformer Intro", "Needs Green belt",
 * "Under 17 needs Induction". `names` are each item's, in order.
 */
export function needsWords(needs: Pick<Needs, "match" | "under">, names: readonly string[]) {
  const list = needsList(names, needs.match);
  return needs.under === null ? `Needs ${list}` : `Under ${needs.under} needs ${list}`;
}

/** What a `needs` field is written with: its document, with no age when it is for everyone. */
export function needsStored(needs: Needs | null): Record<string, unknown> | null {
  if (!needs?.items.length) return null;
  const { match, under, since, items } = needs;
  return {
    match,
    ...(under === null ? {} : { under }),
    ...(since ? { since } : {}),
    items: items.map(({ of, id, upTo }) => ({ of, id, ...(upTo ? { upTo } : {}) })),
  };
}
