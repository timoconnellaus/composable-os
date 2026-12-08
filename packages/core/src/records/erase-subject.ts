// Who an erase is about (ADR 0019, amended 2026-11-05 by ADR 0320): the strings that identify a
// person or organisation wherever its data was copied, and the matchers that find and blank them.
//
// - Terms (ids, emails, phone numbers, social profile URLs; an organisation's domains, website and
//   street lines) are matched case-insensitively everywhere, and only when 6+ characters long,
//   so redaction stays targeted. They include values the record held before (from its audit
//   change rows), so an address the person changed away from is found too.
// - A former address is the subject's only while no other identified Person holds it now (issue
//   #302, stage 48, ADR 0712): one they moved away from (by changing their sign-in address, staff
//   editing their emails, or the Trash freeing it) that another live Person, or another Person's
//   customer account, has since taken is left out of the terms and the erased-address list, so
//   erasing the first never takes the second's account or redacts their address. A live address
//   of theirs is always theirs.
// - Names are matched as whole words, and only in contexts known to be about the subject (a run
//   whose record was the subject, a notification that links to them, an extension row related to
//   them, an assistant conversation that looked them up). Never across the database.

import { type CoreDatabase, type CrmDb, flag, jsonColumn, onPostgres } from "@composable-os/db";
import { type Kysely, type RawBuilder, type SqlBool, sql } from "kysely";
import { scrubPattern } from "../assistant/scrub.ts";
import { escapeLike } from "../filter.ts";
import { jsonList } from "./common.ts";
import { sha256Ref } from "./erase-log.ts";

export const ERASED = "[erased]";
export const MIN_TERM_LENGTH = 6;
/** Terms per erase (the SQL matching is linear in their number). */
export const MAX_TERMS = 200;

export interface EraseSubject {
  /** Emails, phone numbers and other identifying strings (not the ids; queueErase adds them). */
  terms: string[];
  /** Names, for contexts known to be about the subject. */
  names: string[];
  /** Email addresses (current and former) to add to the erased-address list. People only. */
  addresses: string[];
}

const digitsOf = (value: string) => value.replace(/\D/g, "");
const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Lower-cased, trimmed, de-duplicated terms of at least MIN_TERM_LENGTH characters. */
export function normaliseTerms(values: readonly (string | null | undefined)[]): string[] {
  return [
    ...new Set(
      values
        .filter((v): v is string => typeof v === "string")
        .map((v) => v.trim().toLowerCase())
        .filter((v) => v.length >= MIN_TERM_LENGTH && v !== ERASED),
    ),
  ].slice(0, MAX_TERMS);
}

/** Strings found under `keys` anywhere inside a JSON value (e.g. `email` in an emails list). */
function collect(value: unknown, keys: ReadonlySet<string>, out: string[], key = ""): void {
  if (typeof value === "string") {
    if (keys.has(key)) out.push(value);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collect(item, keys, out, key);
    return;
  }
  if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) collect(v, keys, out, k);
  }
}

/**
 * Values the records held at any time, from their audit change rows (before and after each
 * change). `fields` maps a diff field to the keys whose strings identify the subject inside it
 * (`""` for a field whose value is itself a string, such as `website`).
 */
async function formerValues(
  db: Kysely<CoreDatabase>,
  object: "person" | "organisation",
  ids: readonly string[],
  fields: Record<string, readonly string[]>,
): Promise<string[]> {
  const rows = await db
    .selectFrom("core_audit_changes")
    .select("diff")
    .where("object_type", "=", object)
    .where("record_id", "in", ids)
    .execute();
  const out: string[] = [];
  for (const row of rows) {
    let diff: Record<string, { before?: unknown; after?: unknown }>;
    try {
      diff = jsonColumn(row.diff) as typeof diff;
    } catch {
      continue;
    }
    for (const [field, keys] of Object.entries(fields)) {
      const change = diff[field];
      if (!change) continue;
      const wanted = new Set(keys);
      for (const side of [change.before, change.after]) collect(side, wanted, out);
    }
  }
  return out.filter((v) => v !== ERASED);
}

/**
 * Of `addresses`, the ones another identified Person holds now: a live email of a Person outside
 * `ids`, or the sign-in address of a customer account not linked to a Person in `ids`.
 */
export async function addressesHeldByOthers(
  db: Kysely<CoreDatabase>,
  addresses: readonly string[],
  ids: readonly string[],
): Promise<Set<string>> {
  if (!addresses.length) return new Set();
  const list = jsonList([...addresses]);
  const subject = jsonList([...ids]);
  const [people, accounts] = await Promise.all([
    db
      .selectFrom("core_person_emails")
      .select("email")
      .where("live", "=", 1)
      .where("email", "in", list)
      .where("person_id", "not in", subject)
      .execute(),
    // An account not linked to the subject, linked to someone else or to nobody yet (a sign-up
    // whose link failed, one waiting for a merge): not the subject's to take.
    db
      .selectFrom("core_customer")
      .select("email")
      .where("email", "in", list)
      .where((eb) => eb.or([eb("person_id", "is", null), eb("person_id", "not in", subject)]))
      .execute(),
  ]);
  return new Set([...people, ...accounts].map((row) => row.email));
}

/**
 * Addresses the subject's customer accounts held before a sign-in address change (stage 48):
 * the old address of every confirmed change, and the new address of every change never
 * confirmed (an address they typed, mentioned in the audit). Read before erase deletes them.
 */
async function changedSignInAddresses(
  db: Kysely<CoreDatabase>,
  ids: readonly string[],
): Promise<{ former: string[]; asked: string[] }> {
  const rows = await db
    .selectFrom("core_customer_email_change as x")
    .innerJoin("core_customer as c", "c.id", "x.customer_id")
    .select(["x.old_email", "x.new_email", "x.confirmed_at"])
    .where("c.person_id", "in", jsonList([...ids]))
    .execute();
  return {
    former: rows.filter((r) => r.confirmed_at !== null).map((r) => r.old_email),
    asked: rows.filter((r) => r.confirmed_at === null).map((r) => r.new_email),
  };
}

/** A person (and anyone merged into them): emails, phones and profiles, now and before. */
export async function personSubject(
  db: Kysely<CoreDatabase>,
  ids: readonly string[],
): Promise<EraseSubject> {
  const [people, emails, phones, former, changed] = await Promise.all([
    db
      .selectFrom("core_person")
      .select(["display_name", "given_name", "family_name", "social_profiles"])
      .where("id", "in", ids)
      .execute(),
    db
      .selectFrom("core_person_emails")
      .select(["email", "live"])
      .where("person_id", "in", ids)
      .execute(),
    db
      .selectFrom("core_person_phones")
      .select(["number", "number_normalised"])
      .where("person_id", "in", ids)
      .execute(),
    formerValues(db, "person", ids, {
      emails: ["email"],
      phones: ["number"],
      socialProfiles: ["url"],
    }),
    changedSignInAddresses(db, ids),
  ]);
  const profiles = people.flatMap((p) => {
    try {
      return (jsonColumn(p.social_profiles) as { url?: unknown }[])
        .map((s) => s.url)
        .filter((u): u is string => typeof u === "string");
    } catch {
      return [];
    }
  });
  const lower = (values: readonly string[]) => values.map((e) => e.trim().toLowerCase());
  // A live address of theirs is theirs. One they held before (in the audit, an address change, or
  // left behind in the Trash) is theirs only while no other identified Person holds it now (#302).
  const current = lower(emails.filter((e) => flag(e.live)).map((e) => e.email));
  const before = lower([
    ...emails.filter((e) => !flag(e.live)).map((e) => e.email),
    ...former.filter((v) => v.includes("@")),
    ...changed.former,
  ]).filter((a) => !current.includes(a));
  const held = await addressesHeldByOthers(db, [...before, ...changed.asked], ids);
  const addresses = [...new Set([...current, ...before.filter((a) => !held.has(a))])];
  const asked = changed.asked.filter((a) => !held.has(a));
  const numbers = [
    ...phones.flatMap((p) => [p.number, p.number_normalised]),
    ...former.filter((v) => !v.includes("@") && !/[a-z]/i.test(v)),
  ];
  return {
    terms: normaliseTerms([
      ...addresses,
      ...asked,
      ...numbers,
      ...numbers.map(digitsOf),
      ...profiles,
      ...former.filter((v) => /[a-z]/i.test(v) && !v.includes("@")),
    ]),
    names: people.flatMap((n) =>
      [n.display_name, n.given_name, n.family_name].filter((v): v is string => Boolean(v)),
    ),
    addresses,
  };
}

/** An organisation (and any merged into it): domains, website and street lines, now and before. */
export async function organisationSubject(
  db: Kysely<CoreDatabase>,
  ids: readonly string[],
): Promise<EraseSubject> {
  const [orgs, domains, addresses, former] = await Promise.all([
    db.selectFrom("core_organisation").select(["name", "website"]).where("id", "in", ids).execute(),
    db
      .selectFrom("core_organisation_domains")
      .select("domain")
      .where("organisation_id", "in", ids)
      .execute(),
    db
      .selectFrom("core_organisation_addresses")
      .select(["line1", "line2"])
      .where("organisation_id", "in", ids)
      .execute(),
    formerValues(db, "organisation", ids, {
      domains: ["domain", ""],
      website: [""],
      addresses: ["line1", "line2"],
    }),
  ]);
  return {
    terms: normaliseTerms([
      ...domains.map((d) => d.domain),
      ...orgs.map((o) => o.website),
      ...orgs.map((o) => o.website?.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "").replace(/\/+$/, "")),
      ...addresses.flatMap((a) => [a.line1, a.line2]),
      ...former,
    ]),
    names: orgs.map((o) => o.name),
    addresses: [],
  };
}

/** Recognises and blanks out the subject's identifying strings (lower-cased terms). */
export function subjectMatcher(terms: readonly string[]) {
  const phoneDigits = new Set(
    terms.map(digitsOf).filter((digits) => digits.length >= MIN_TERM_LENGTH),
  );
  const pattern = terms.length
    ? new RegExp(
        [...terms]
          .sort((a, b) => b.length - a.length)
          .map(escapeRegExp)
          .join("|"),
        "gi",
      )
    : null;
  return {
    /** A whole value that is the subject's email, phone number (any formatting) or id. */
    identifies(value: string): boolean {
      if (terms.includes(value.trim().toLowerCase())) return true;
      return !/[a-z@]/i.test(value) && phoneDigits.has(digitsOf(value));
    },
    text(value: string | null): string | null {
      return value === null || !pattern ? value : value.replace(pattern, ERASED);
    },
  };
}
export type SubjectMatcher = ReturnType<typeof subjectMatcher>;

/**
 * Removes the subject from a JSON payload: array items and properties whose value identifies
 * them, or that are objects holding such a value (`{ email, name }`, an attendee), are dropped;
 * mentions inside other strings are blanked out.
 */
export function scrubJson(
  value: unknown,
  m: SubjectMatcher,
): { value: unknown; identifies: boolean } {
  if (typeof value === "string") {
    return m.identifies(value)
      ? { value, identifies: true }
      : { value: m.text(value), identifies: false };
  }
  if (Array.isArray(value)) {
    const kept = value.map((v) => scrubJson(v, m)).filter((r) => !r.identifies);
    return { value: kept.map((r) => r.value), identifies: false };
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    let identifies = false;
    for (const [key, child] of Object.entries(value)) {
      const r = scrubJson(child, m);
      if (r.identifies) {
        if (typeof child === "string") identifies = true;
        continue;
      }
      out[key] = r.value;
    }
    return { value: out, identifies };
  }
  return { value, identifies: false };
}

/** Scrubs a stored JSON text with scrubJson; returns the input when it is not JSON. */
export function scrubJsonText(text: string, m: SubjectMatcher): string {
  try {
    return JSON.stringify(scrubJson(JSON.parse(text), m).value);
  } catch {
    return m.text(text) ?? text;
  }
}

/** The pattern for contexts about the subject: terms anywhere, names as whole words. */
export function aboutPattern(terms: readonly string[], names: readonly string[]): RegExp | null {
  return scrubPattern({ terms: [...terms], names: [...names] });
}

/** Terms bound one by one; past this many, one json_each parameter (D1 binds 100 per query). */
const INLINE_TERMS = 60;

/** `%term%` for `LIKE … ESCAPE '\'`: the term's own `%`, `_` and `\` match only themselves. */
const containing = (term: string) => `%${escapeLike(term)}%`;

/**
 * Does `text` (an SQL expression; a `jsonb` one cast to text by the caller) contain one of the
 * lower-cased terms? Bound as `lower(text) LIKE '%term%' OR …` (both databases run it), not a
 * json_each join, because D1 counts every json_each row it walks as a row read: a join would bill
 * each scanned row once per term. Past INLINE_TERMS, D1's limit on bound values makes it one JSON
 * parameter; Postgres has no such limit, so with `db` given it stays inline there.
 */
export function mentionsSql(
  terms: readonly string[],
  text: RawBuilder<unknown> | ReturnType<typeof sql>,
  // biome-ignore lint/suspicious/noExplicitAny: any Kysely, of core's tables or of none.
  db?: CrmDb | Kysely<any>,
): RawBuilder<SqlBool> {
  if (!terms.length) return sql<SqlBool>`1 = 0`;
  const lowered = sql`lower(CAST(${text} AS text))`;
  if (terms.length > INLINE_TERMS && !(db && onPostgres(db))) {
    return sql<SqlBool>`EXISTS (SELECT 1 FROM json_each(${JSON.stringify(terms.map(containing))}) t
      WHERE ${lowered} LIKE t.value ESCAPE '\\')`;
  }
  return sql<SqlBool>`(${sql.join(
    terms.map((t) => sql`${lowered} LIKE ${containing(t)} ESCAPE '\\'`),
    sql` OR `,
  )})`;
}

/** A SQL-ready JSON array of terms, for `json_each` matching with `instr(lower(text), value)`. */
export function termsJson(terms: readonly string[]): string {
  return JSON.stringify(terms);
}

/** The erased-address list's key for an address: `sha256:` and the hex digest, never the address. */
export function erasedAddressHash(address: string): Promise<string> {
  return sha256Ref(address.trim().toLowerCase());
}
