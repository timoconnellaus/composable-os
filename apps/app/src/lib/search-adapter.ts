// Global search for the command palette: `search.global`, ranked by the host (people named as
// typed first, each with what they hold; logs and set-up last and capped), with each hit's route.
// Once typing pauses the palette asks again with `related`, which adds hits related by meaning
// after the word matches, and never when nothing matched.
import type { HighlightSegment, MatchKind } from "@composable-os/core";
import { callOp } from "./operations.ts";
import { recordHref } from "./schema.ts";

export type { HighlightSegment, MatchKind };

/** Something a person holds (a membership, a pass), as the host knows it. */
export interface SearchHolding {
  object: string;
  id: string;
  kind: string;
  title: string | null;
}

export interface SearchHit {
  /** person, organisation, activity, task or an extension object (`<extension>.<object>`). */
  object: string;
  id: string;
  title: string;
  subtitle?: string | null;
  /** The title in plain and matching parts (render matches highlighted, never as HTML). */
  titleHighlight?: HighlightSegment[];
  /** A matching excerpt of other text (an email, a domain, a note), or null. */
  snippet?: HighlightSegment[] | null;
  /** How it matched; `meaning` hits come after every word match. */
  match?: MatchKind;
  /** A person's: what they hold now. */
  holds?: SearchHolding[];
  /** Router path to open the hit. */
  href: string;
}

export interface SearchAdapter {
  /**
   * Hits in the host's order. `related` also asks for hits related by meaning after the word
   * matches (slower: once typing pauses, not per keystroke).
   */
  search(query: string, options?: { limit?: number; related?: boolean }): Promise<SearchHit[]>;
}

/** Where a hit opens. Activities and tasks have no page of their own: open a linked record. */
export function hrefFor(hit: { object: SearchHit["object"]; id: string }): string {
  return recordHref(hit.object, hit.id);
}

export const globalSearch: SearchAdapter = {
  async search(query, { limit = 8, related = false } = {}) {
    const q = query.trim();
    if (!q) return [];
    const { hits } = await callOp("search.global", { query: q, limit, related });
    return hits.map((hit) => ({ ...hit, href: hrefFor(hit) }));
  },
};

/** The adapter the palette uses. */
export const searchAdapter: SearchAdapter = globalSearch;
