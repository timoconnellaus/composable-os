// search.global: Cmd-K search over people, organisations, activities and tasks, using the FTS5
// index core_search (migration 0006). Every query word is a prefix match, so it works as you type.
import { sql } from "kysely";
import { z } from "zod";
import { getObject, isCoreObject, listObjects } from "../fields/index.ts";
import { defineOperation } from "../operation.ts";
import { jsonList } from "../records/common.ts";
import { displayNameSql } from "../records/display-name.ts";
import { type Reader, visibleSource } from "../visibility/index.ts";

export const SEARCH_OBJECTS = ["person", "organisation", "activity", "task"] as const;
export type SearchObject = (typeof SEARCH_OBJECTS)[number];

const segmentSchema = z.object({ text: z.string(), match: z.boolean() });
export type HighlightSegment = z.infer<typeof segmentSchema>;

export const searchHitSchema = z.object({
  object: z.string().describe("person, organisation, activity, task or <extension>.<object>"),
  id: z.string(),
  title: z.string(),
  subtitle: z.string().nullable(),
  /** The title split into plain and matching parts, for safe highlighting (no HTML). */
  titleHighlight: z.array(segmentSchema),
  /** A short excerpt of the matching body text (emails, domains, notes), or null. */
  snippet: z.array(segmentSchema).nullable(),
});
export type SearchHit = z.infer<typeof searchHitSchema>;

const MAX_TERMS = 8;
const WORD_RE = /[\p{L}\p{N}]+/gu;
// Snippet markers: control characters that never occur in indexed text.
export const SNIPPET_OPEN = "\u0001";
export const SNIPPET_CLOSE = "\u0002";

/** Lower-cased, accent-free form, matching the index's unicode61 remove_diacritics tokenizer. */
function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/** The query's words, folded, at most MAX_TERMS. */
export function searchTerms(query: string): string[] {
  return [...new Set(fold(query).match(WORD_RE) ?? [])].slice(0, MAX_TERMS);
}

/**
 * The FTS5 MATCH expression: every word as a quoted prefix term, all required. Words contain only
 * letters and digits, so no FTS syntax (quotes, operators, column filters) can get through.
 */
export function ftsQuery(terms: readonly string[]): string {
  return terms.map((term) => `"${term}"*`).join(" ");
}

/** Splits `text` into segments, marking words that start with one of the terms. */
export function highlight(text: string, terms: readonly string[]): HighlightSegment[] {
  const segments: HighlightSegment[] = [];
  const push = (part: string, match: boolean) => {
    if (!part) return;
    const last = segments.at(-1);
    if (last && last.match === match) last.text += part;
    else segments.push({ text: part, match });
  };
  let index = 0;
  for (const word of text.matchAll(WORD_RE)) {
    push(text.slice(index, word.index), false);
    const folded = fold(word[0]);
    push(
      word[0],
      terms.some((term) => folded.startsWith(term)),
    );
    index = word.index + word[0].length;
  }
  push(text.slice(index), false);
  return segments;
}

export function snippetSegments(snippet: string | null): HighlightSegment[] | null {
  if (!snippet?.includes(SNIPPET_OPEN)) return null;
  const segments: HighlightSegment[] = [];
  for (const [i, part] of snippet.split(SNIPPET_OPEN).entries()) {
    if (i === 0) {
      if (part) segments.push({ text: part, match: false });
      continue;
    }
    const [matched = "", rest = ""] = part.split(SNIPPET_CLOSE);
    if (matched) segments.push({ text: matched, match: true });
    if (rest) segments.push({ text: rest, match: false });
  }
  return segments;
}

interface Display {
  title: string;
  subtitle: string | null;
}

/** Titles and subtitles from the rec_* views (live records only), keyed `object:id`. */
export async function loadDisplays(
  reader: Reader,
  ids: Map<string, string[]>,
): Promise<Map<string, Display>> {
  const { db } = reader;
  const out = new Map<string, Display>();
  const tasks: Promise<void>[] = [];
  for (const [type, list] of ids) {
    const object = getObject(type);
    if (!object?.extension || !object.titleField || isCoreObject(type)) continue;
    tasks.push(
      // A record's name, never "(untitled)" (U14): its title, else what it is about.
      sql<{ id: string; title: string }>`
        SELECT id, ${displayNameSql(reader, object, object.source)} AS title FROM ${visibleSource(reader, object)}
        WHERE id IN ${jsonList(list)}
      `
        .execute(db)
        .then((result) => {
          for (const r of result.rows) {
            out.set(`${type}:${r.id}`, { title: r.title, subtitle: object.label });
          }
        }),
    );
  }
  const people = ids.get("person");
  if (people?.length) {
    tasks.push(
      db
        .selectFrom(visibleSource(reader, "person"))
        .select(["id", "display_name", "primary_email", "job_title", "organisation_name"])
        .where("id", "in", jsonList(people))
        .execute()
        .then((rows) => {
          for (const r of rows) {
            const work = [r.job_title, r.organisation_name].filter(Boolean).join(" · ");
            out.set(`person:${r.id}`, {
              title: r.display_name,
              subtitle: work || r.primary_email,
            });
          }
        }),
    );
  }
  const orgs = ids.get("organisation");
  if (orgs?.length) {
    tasks.push(
      db
        .selectFrom(visibleSource(reader, "organisation"))
        .select(["id", "name", "primary_domain", "industry"])
        .where("id", "in", jsonList(orgs))
        .execute()
        .then((rows) => {
          for (const r of rows) {
            const subtitle = [r.primary_domain, r.industry].filter(Boolean).join(" · ");
            out.set(`organisation:${r.id}`, { title: r.name, subtitle: subtitle || null });
          }
        }),
    );
  }
  const activities = ids.get("activity");
  if (activities?.length) {
    tasks.push(
      db
        .selectFrom(visibleSource(reader, "activity"))
        .select(["id", "type", "subject", "body", "occurred_at"])
        .where("id", "in", jsonList(activities))
        .execute()
        .then((rows) => {
          for (const r of rows) {
            const type = r.type[0]?.toUpperCase() + r.type.slice(1);
            const title = r.subject || (r.body ?? "").slice(0, 80) || type;
            out.set(`activity:${r.id}`, {
              title,
              subtitle: `${type} · ${r.occurred_at.slice(0, 10)}`,
            });
          }
        }),
    );
  }
  const taskIds = ids.get("task");
  if (taskIds?.length) {
    tasks.push(
      db
        .selectFrom(visibleSource(reader, "task"))
        .select(["id", "title", "status", "due_at"])
        .where("id", "in", jsonList(taskIds))
        .execute()
        .then((rows) => {
          for (const r of rows) {
            const subtitle =
              r.status === "done"
                ? "Task · done"
                : r.due_at
                  ? `Task · due ${r.due_at.slice(0, 10)}`
                  : "Task";
            out.set(`task:${r.id}`, { title: r.title, subtitle });
          }
        }),
    );
  }
  await Promise.all(tasks);
  return out;
}

// --- Ranking (the second screen review, 2026-12-02) ----------------------------------------------
//
// A hit is ranked by how its name matches what was typed, then by what it is:
//   - how: the name has a word that is a typed word (exact), a word that starts with one
//     (prefix), the typed letters inside it (substring), or only its other text matches (text:
//     an email, a note's body). Meaning (semantic) hits come after every word match, and only
//     when there is one: they never stand in for "nothing matched".
//   - what: People whose name is or starts with the typed words come first, each with what they
//     hold. Records that only follow from other records or set the business up (a log or set-up
//     item, ADR 1080) come after everything else and are capped, so they never crowd people out.
//
// Object roles (ADR 1080, U28) are not declared yet (stage 86 owns them), so the "follows on"
// standing is read from what objects do declare: a set-up list (`navigation: "settings"`), a
// record with no list of its own (`navigation: "none"`), a record that spends a use or takes a
// place (a booking), a record named after a person by default (a booking, a ticket, an
// appointment), and notes and emails (activities).

export const MATCH_KINDS = ["exact", "prefix", "substring", "text", "meaning"] as const;
export type MatchKind = (typeof MATCH_KINDS)[number];

/** People; other records; and records that follow on from others or set the business up. */
export type SearchStanding = "person" | "record" | "follows";

/** The most log and set-up hits one answer holds. */
export const FOLLOWS_MAX = 3;
/** The most meaning hits one answer holds, after its word matches. */
export const MEANING_MAX = 3;
/** Word-match candidates read before ranking: enough that a crowd of bookings cannot hide a person. */
const CANDIDATES = 60;
/** People's names are scanned for the letters inside a word when fewer word matches than this. */
const SUBSTRING_BELOW = 5;

/** How `title` matches the typed words (folded terms). */
export function matchKind(title: string, terms: readonly string[]): Exclude<MatchKind, "meaning"> {
  const folded = fold(title);
  const words: string[] = folded.match(WORD_RE) ?? [];
  if (terms.every((term) => words.includes(term))) return "exact";
  if (terms.every((term) => words.some((word) => word.startsWith(term)))) return "prefix";
  if (terms.every((term) => folded.includes(term))) return "substring";
  return "text";
}

/** Where an object's records stand in search (see above: the best signal until roles exist). */
export function searchStanding(objectName: string): SearchStanding {
  if (objectName === "person") return "person";
  if (objectName === "activity") return "follows";
  const object = getObject(objectName);
  if (!object) return "record";
  if (object.navigation === "settings" || object.navigation === "none") return "follows";
  if (object.allowance?.kind === "spender" || object.claims) return "follows";
  const namedAfterPerson = (object.titleDefault?.from ?? []).some(
    (name) => object.fields.find((f) => f.name === name)?.options?.to === "person",
  );
  return namedAfterPerson ? "follows" : "record";
}

const MATCH_ORDER: Record<MatchKind, number> = {
  exact: 0,
  prefix: 1,
  substring: 2,
  text: 3,
  meaning: 4,
};

export interface RankedHit {
  hit: GlobalSearchHit;
  standing: SearchStanding;
  /** Its place in the word index's own order (bm25), then substring hits after. */
  order: number;
}

/**
 * The answer's order: people named as typed (exact, then prefix) first; then every other word
 * match by how it matches, people before other records at each; log and set-up hits last, at
 * most FOLLOWS_MAX. At most `limit` in all.
 */
export function rankHits(items: readonly RankedHit[], limit: number): GlobalSearchHit[] {
  const named = (r: RankedHit) =>
    r.standing === "person" && (r.hit.match === "exact" || r.hit.match === "prefix");
  const byMatch = (a: RankedHit, b: RankedHit) =>
    MATCH_ORDER[a.hit.match] - MATCH_ORDER[b.hit.match] ||
    Number(a.standing !== "person") - Number(b.standing !== "person") ||
    a.order - b.order;
  const main = items
    .filter((r) => r.standing !== "follows")
    .sort((a, b) => Number(named(b)) - Number(named(a)) || byMatch(a, b));
  const follows = items
    .filter((r) => r.standing === "follows")
    .sort(byMatch)
    .slice(0, FOLLOWS_MAX);
  return [...main, ...follows].slice(0, limit).map((r) => r.hit);
}

const holdingSchema = z.object({
  object: z.string(),
  id: z.string(),
  /** The kind of thing it is (`Membership`, `Pass`): its object's label. */
  kind: z.string(),
  title: z.string().nullable(),
});

export const globalSearchHitSchema = searchHitSchema.extend({
  match: z
    .enum(MATCH_KINDS)
    .describe(
      "How it matched: a word of its name is a typed word (exact), starts with one (prefix), " +
        "holds the typed letters (substring), only its other text matched (text), or it is " +
        "related by meaning (only when asked for, and only after word matches)",
    ),
  holds: z
    .array(holdingSchema)
    .describe("A person's: each pass or membership they hold now. Empty for other records"),
});
export type GlobalSearchHit = z.infer<typeof globalSearchHitSchema>;

/**
 * People whose name holds every term inside a word (substring: "ess" finds Jess). People only: the
 * name a person is looked up by is often half remembered, and the index's object type key keeps
 * the scan to people's rows, never every record's.
 */
async function substringMatches(
  db: Reader["db"],
  terms: readonly string[],
  objects: readonly string[],
): Promise<{ object_type: string; record_id: string }[]> {
  // One or two letters inside a word match nearly everything: a prefix is enough then.
  if (terms.some((term) => term.length < 3) || !objects.includes("person")) return [];
  const conditions = terms.map((term) => sql`instr(lower(d.title), ${term}) > 0`);
  const result = await sql<{ object_type: string; record_id: string }>`
    SELECT d.object_type, d.record_id FROM core_search_docs d
    WHERE d.object_type = 'person' AND ${sql.join(conditions, sql` AND `)}
    ORDER BY length(d.title), d.id
    LIMIT ${CANDIDATES}
  `.execute(db);
  return result.rows;
}

export const searchGlobal = defineOperation({
  name: "search.global",
  description:
    "Search everything by name, email, domain or text: people (names, emails), organisations " +
    "(name, domains), activities (subject, body), tasks (title, notes) and every pack's records " +
    "(by name). Every word must match the start of a word in the record, so partial input works " +
    "('ada lov', 'acme.co'); a word of three letters or more also finds people whose name holds it " +
    "('ess' finds Jess). People named as typed come first, each with what they hold; then other " +
    "matches by how well the name matches; bookings, notes and set-up items last, at most three. " +
    "related adds up to three hits related by meaning after the word matches, never when " +
    "nothing matched. Restrict with objects. Returns typed hits with title, subtitle, how each " +
    "matched and highlighted parts. Read-only.",
  input: z.object({
    query: z.string().max(200).describe("What the user typed"),
    objects: z
      .array(z.string().min(1).max(80))
      .min(1)
      .max(50)
      .optional()
      .describe("Object types to search (default all, including extension objects)"),
    limit: z.number().int().min(1).max(50).default(20),
    related: z
      .boolean()
      .default(false)
      .describe(
        "Also hits related by meaning, after the word matches (slower: ask once typing pauses)",
      ),
  }),
  output: z.object({ hits: z.array(globalSearchHitSchema) }),
  permission: "records:read",
  risk: "read",
  mcp: { curated: true, idempotent: true },
  async handler(input, ctx) {
    const terms = searchTerms(input.query);
    if (!terms.length) return { hits: [] };
    const objects = input.objects ?? listObjects().map((o) => o.name);
    const matches = await sql<{
      object_type: string;
      record_id: string;
      snip: string | null;
    }>`
      SELECT d.object_type, d.record_id,
        snippet(core_search, 1, ${SNIPPET_OPEN}, ${SNIPPET_CLOSE}, '…', 10) AS snip
      FROM core_search
      JOIN core_search_docs d ON d.id = core_search.rowid
      WHERE core_search MATCH ${ftsQuery(terms)}
        AND d.object_type IN ${jsonList([...objects])}
      ORDER BY bm25(core_search, 10.0, 1.0), d.id
      LIMIT ${Math.max(CANDIDATES, input.limit)}
    `.execute(ctx.db);
    const seen = new Set(matches.rows.map((m) => `${m.object_type}:${m.record_id}`));
    // Names holding the letters inside a word rank below every prefix match, so they are looked
    // for (a scan of people's names, a row each) only when the words found next to nothing
    // besides logs and set-up: what was typed is then likely the middle of a name.
    const ahead = matches.rows.filter((m) => searchStanding(m.object_type) !== "follows").length;
    const inside =
      ahead < Math.min(SUBSTRING_BELOW, input.limit)
        ? (await substringMatches(ctx.db, terms, objects)).filter(
            (m) => !seen.has(`${m.object_type}:${m.record_id}`),
          )
        : [];
    const candidates = [
      ...matches.rows,
      ...inside.map((m) => ({ ...m, snip: null as string | null })),
    ];

    const ids = new Map<string, string[]>();
    for (const m of candidates)
      ids.set(m.object_type, [...(ids.get(m.object_type) ?? []), m.record_id]);
    const displays = await loadDisplays(ctx, ids);

    const ranked: RankedHit[] = [];
    for (const [order, m] of candidates.entries()) {
      const display = displays.get(`${m.object_type}:${m.record_id}`);
      if (!display) continue; // deleted between the index read and the view read
      ranked.push({
        hit: {
          object: m.object_type,
          id: m.record_id,
          title: display.title,
          subtitle: display.subtitle,
          titleHighlight: highlight(display.title, terms),
          snippet: snippetSegments(m.snip),
          match: matchKind(display.title, terms),
          holds: [],
        },
        standing: searchStanding(m.object_type),
        order,
      });
    }
    const hits = rankHits(ranked, input.limit);

    // Related by meaning: after word matches, and only when there are some (never a stand-in).
    if (input.related && hits.length > 0 && hits.length < input.limit) {
      const { hybridSearch } = await import("../ai/hybrid.ts");
      const room = Math.min(MEANING_MAX, input.limit - hits.length);
      const shown = new Set(hits.map((h) => `${h.object}:${h.id}`));
      const related = await hybridSearch(
        { db: ctx.db, principal: ctx.principal, models: ctx.models, vectors: ctx.vectors },
        { query: input.query, objects, limit: input.limit + room },
      );
      if (related.semantic) {
        let added = 0;
        for (const r of related.hits) {
          if (added >= room) break;
          // A word match is already ranked above: only what words alone missed is added.
          if (r.matchedBy.includes("text") || shown.has(`${r.object}:${r.id}`)) continue;
          added += 1;
          hits.push({
            object: r.object,
            id: r.id,
            title: r.title,
            subtitle: r.subtitle,
            titleHighlight: r.titleHighlight,
            snippet: r.snippet,
            match: "meaning",
            holds: [],
          });
        }
      }
    }

    // What each person shown holds, read once for them all (never per row in a screen).
    const people = hits.filter((h) => h.object === "person").map((h) => h.id);
    if (people.length) {
      const { holdingsOfPeople } = await import("./person-basics.ts");
      const held = await holdingsOfPeople(ctx, people);
      for (const hit of hits) {
        if (hit.object !== "person") continue;
        hit.holds = (held.get(hit.id) ?? []).map((h) => ({
          object: h.object,
          id: h.id,
          kind: h.kind,
          title: h.title,
        }));
      }
    }
    return { hits };
  },
});

export const searchOperations = [searchGlobal] as const;
