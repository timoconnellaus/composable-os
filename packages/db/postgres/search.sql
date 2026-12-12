-- Search by words on Postgres (stage 67 step 6, decision 6), by hand, in place of SQLite's two FTS5
-- tables (core_search over core_search_docs, migration 0006; core_published_text_fts over
-- core_published_text, 0970) and the six triggers that kept them in step (core_search_docs_ai/ad/au,
-- core_published_text_ai/ad/au). Each indexed table gains a generated tsvector column, "words", with
-- a GIN index: Postgres keeps it in step with the row, so no sync trigger and no rowid join is
-- left. The triggers that rebuild a record's row in core_search_docs are ported in
-- triggers/records.sql. Applied after seeds.sql, before views.sql (README.md, the order).
--
-- What a word is, on both sides (core_search_words): accents taken off (NFD, then the combining
-- accents U+0300-U+036F dropped, then NFC), and everything but letters and digits made a space, so
-- ada@example.com is ada, example and com, as FTS5's unicode61 tokenizer split it (Postgres's own
-- parser keeps an email whole). Letters and digits are the database's: its LC_CTYPE must be a
-- UTF-8 locale (C.UTF-8, en_US.UTF-8), never C, or only ASCII letters would count
-- (search.test.ts checks it). Then the simple configuration: lower case, no stemming and no stop
-- words, as FTS5 did none. A title (a heading) is weight A, a body weight B.
--
-- A query (core_search_query) is the words of what was typed, reduced the same way, at most 8,
-- each a prefix term ('ada':*), all required (&) or any (|), or only in titles (:A). The words are
-- letters and digits only by then, so nothing typed reaches to_tsquery's syntax.
-- packages/db/src/search.ts builds the readers' statements over these.

-- core_search_words: the text search sees, from a title, a body or what was typed.
CREATE FUNCTION core_search_words(t text) RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE
RETURN regexp_replace(normalize(regexp_replace(normalize(coalesce(t, ''), NFD), '[̀-ͯ]+', '', 'g'), NFC) COLLATE "default", '[^[:alnum:]]+', ' ', 'g');

-- core_search_vector: a row's words, the title (or heading) above the body.
CREATE FUNCTION core_search_vector(title text, body text) RETURNS tsvector LANGUAGE sql IMMUTABLE PARALLEL SAFE
RETURN setweight(to_tsvector('simple'::regconfig, core_search_words(title)), 'A') || setweight(to_tsvector('simple'::regconfig, core_search_words(body)), 'B');

-- core_search_query: what was typed as a tsquery, or NULL when it has no word (which matches
-- nothing). every: all words required, else any. prefix: each word the start of a word. title_only:
-- only in titles (headings).
CREATE FUNCTION core_search_query(typed text, every boolean, prefix boolean, title_only boolean) RETURNS tsquery LANGUAGE sql IMMUTABLE PARALLEL SAFE
RETURN (SELECT to_tsquery('simple'::regconfig, string_agg(quote_literal(w) || CASE WHEN prefix OR title_only THEN ':' || CASE WHEN prefix THEN '*' ELSE '' END || CASE WHEN title_only THEN 'A' ELSE '' END ELSE '' END, CASE WHEN every THEN ' & ' ELSE ' | ' END ORDER BY n)) FROM (SELECT w, min(n) AS n FROM regexp_split_to_table(lower(core_search_words(left(typed, 2000))), ' ') WITH ORDINALITY AS s(w, n) WHERE w <> '' GROUP BY w ORDER BY min(n) LIMIT 8) AS words);

-- core_search_docs (0006): one row per live record, its words for search.global, hybrid search
-- and the assistant's memory.
ALTER TABLE core_search_docs ADD COLUMN words tsvector GENERATED ALWAYS AS (core_search_vector(title, body)) STORED;
CREATE INDEX core_search_docs_words ON core_search_docs USING gin (words);

-- core_published_text (0970): one row per section of a published record, for content.search.
ALTER TABLE core_published_text ADD COLUMN words tsvector GENERATED ALWAYS AS (core_search_vector(heading, body)) STORED;
CREATE INDEX core_published_text_words ON core_published_text USING gin (words);
