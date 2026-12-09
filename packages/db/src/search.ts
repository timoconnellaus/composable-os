// Search by words on Postgres (stage 67 step 6): the statements the search readers run over the
// generated tsvector columns of core_search_docs and core_published_text
// (packages/db/postgres/search.sql). What a word is, the query's grammar and how it differs from
// SQLite's FTS5 are said there and in packages/db/postgres/README.md (Search).
//
// Core's readers (search.global, content.search, hybrid search's lexical lists, the assistant's
// memory lookup) still run FTS5 on SQLite; they move onto these in step 5, with their callers'
// terms passed as typed. Nothing here names a schema: the handle's unit sets the client's path.
import { type RawBuilder, sql } from "kysely";

/** How the typed words are matched. */
export interface SearchMatch {
  /** What was typed, or the words already picked from it (searchTerms). Any text is safe. */
  words: string;
  /** Every word required (true, the default) or any of them. */
  every?: boolean;
  /** Each word matches the start of a word (true, the default), or a whole word. */
  prefix?: boolean;
  /** Only in titles (core_search_docs) or headings (core_published_text). */
  titleOnly?: boolean;
}

/** The snippet's form: the marks around each matching word and its length in words. */
export interface SnippetOptions {
  open: string;
  close: string;
  /** At most this many words (ts_headline's MaxWords). */
  words: number;
}

/** The tsquery for a match: NULL when the words hold no letter or digit, which matches nothing. */
export function searchQuery(match: SearchMatch): RawBuilder<string | null> {
  // Postgres text cannot hold NUL; it is no letter or digit either.
  const words = match.words.replaceAll(String.fromCharCode(0), " ");
  return sql`core_search_query(${words}::text, ${match.every ?? true}::boolean, ${match.prefix ?? true}::boolean, ${match.titleOnly ?? false}::boolean)`;
}

/** ts_headline's options. Its values are written in double quotes, so a mark may be any text. */
export function headlineOptions(snippet: SnippetOptions): string {
  const quoted = (value: string) => `"${value.replace(/"/g, '""')}"`;
  const words = Math.max(2, Math.floor(snippet.words));
  return [
    `StartSel=${quoted(snippet.open)}`,
    `StopSel=${quoted(snippet.close)}`,
    `MaxWords=${words}`,
    `MinWords=${Math.max(1, Math.floor(words / 2))}`,
    "ShortWord=0",
    "HighlightAll=false",
  ].join(", ");
}

/**
 * Ranking weights for ts_rank_cd, {D, C, B, A}: a body (B) word counts a tenth of a title (A) word,
 * as bm25(core_search, 10.0, 1.0) weighed them.
 */
export const DOCS_WEIGHTS = "{0, 0, 0.1, 1}";
/** A section's body a fifth of its heading, as bm25(core_published_text_fts, 5.0, 1.0). */
export const PUBLISHED_WEIGHTS = "{0, 0, 0.2, 1}";

/** A row of core_search_docs that matched, best first. */
export interface SearchDocMatch {
  id: number;
  object_type: string;
  record_id: string;
  title: string;
  /** The body's best fragment with the matching words marked; null when not asked for. */
  snip: string | null;
  rank: number;
}

/**
 * core_search_docs rows matching the words, best first (title hits before body hits), ties by id,
 * as search.global, hybrid search and the assistant's memory read them.
 */
export function searchDocs(
  options: SearchMatch & {
    /** Only these object types (all when absent). */
    objects?: readonly string[];
    limit: number;
    snippet?: SnippetOptions;
  },
): RawBuilder<SearchDocMatch> {
  const objects = options.objects
    ? sql`AND d.object_type = ANY(${[...options.objects]}::text[])`
    : sql``;
  const snip = options.snippet
    ? sql`ts_headline('simple'::regconfig, d.body, q.q, ${headlineOptions(options.snippet)})`
    : sql`NULL::text`;
  return sql<SearchDocMatch>`
    SELECT d.id, d.object_type, d.record_id, d.title, ${snip} AS snip, m.rank
    FROM (
      SELECT d.id, ts_rank_cd(${DOCS_WEIGHTS}::real[], d.words, q.q) AS rank
      FROM core_search_docs d, (SELECT ${searchQuery(options)} AS q) q
      WHERE d.words @@ q.q ${objects}
      ORDER BY rank DESC, d.id
      LIMIT ${options.limit}
    ) m
    JOIN core_search_docs d ON d.id = m.id
    CROSS JOIN (SELECT ${searchQuery(options)} AS q) q
    ORDER BY m.rank DESC, d.id`;
}

/** A section of core_published_text that matched, best first. */
export interface PublishedTextMatch {
  id: number;
  record_id: string;
  version: number;
  field: string;
  anchor: string | null;
  heading: string;
  body: string;
  snip: string | null;
  rank: number;
}

/**
 * core_published_text sections of one object's records matching the words, in the given fields,
 * best first (heading hits before body hits), ties by id, as content.search reads them.
 */
export function searchPublishedText(
  options: SearchMatch & {
    objectType: string;
    fields: readonly string[];
    limit: number;
    snippet?: SnippetOptions;
  },
): RawBuilder<PublishedTextMatch> {
  const snip = options.snippet
    ? sql`ts_headline('simple'::regconfig, t.body, q.q, ${headlineOptions(options.snippet)})`
    : sql`NULL::text`;
  return sql<PublishedTextMatch>`
    SELECT t.id, t.record_id, t.version, t.field, t.anchor, t.heading, t.body, ${snip} AS snip, m.rank
    FROM (
      SELECT t.id, ts_rank_cd(${PUBLISHED_WEIGHTS}::real[], t.words, q.q) AS rank
      FROM core_published_text t, (SELECT ${searchQuery(options)} AS q) q
      WHERE t.words @@ q.q AND t.object_type = ${options.objectType}
        AND t.field = ANY(${[...options.fields]}::text[])
      ORDER BY rank DESC, t.id
      LIMIT ${options.limit}
    ) m
    JOIN core_published_text t ON t.id = m.id
    CROSS JOIN (SELECT ${searchQuery(options)} AS q) q
    ORDER BY m.rank DESC, t.id`;
}
