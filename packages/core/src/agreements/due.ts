// The one question (stage 44 step 2, ADR 0641 as amended): what must this Person still agree to at
// this agreement point. `agreementsDue` is the only place it is answered; every caller (the
// Person tab, a customer's "before you go on", step 3's checks at checkout, subscription start
// and booking) asks here, and a write that relied on the answer carries `agreementsGuard(rev)`
// in its own batch, so a publish, a version taking effect, an attach, a detach or a retire
// committed between the read and the commit fails the batch (`core_agreements_changed`).
//
// An acceptance of document D counts for D while (spec 44, "When an acceptance is current"):
//   1. its version has taken effect and its number is at least D's agree_from;
//   2. for a health document with "ask again after" set, it was made less than that many months ago;
//      for any other, the day it ends has not passed (`ends_on`, ADR 2380);
//   3. it is for that Person, and for a minor (a live dependant, or a Person staff marked) it was
//      made by a guardian (with a live link at the time: the insert trigger checks it) or on paper;
//   4. its Person is not in the Trash.
// A newer counting acceptance replaces an older one for every purpose; both are kept.
import { type CoreDatabase, flag } from "@composable-os/db";
import { CompiledQuery, type Kysely, sql } from "kysely";
import { ValidationError } from "../errors.ts";
import { listObjects } from "../fields/index.ts";
import { mainLocation } from "../locations/home.ts";
import { jsonList } from "../records/common.ts";
import { dependantsSql, GUARDIAN_LINK } from "../visibility/guardians.ts";
import { readRev } from "./documents.ts";
import { ALONE_POINT, type AskedOf, DOOR_POINT, loadRules } from "./rules.ts";

type Db = Kysely<CoreDatabase>;

/** A version as a person is asked to read it. */
export interface DueVersion {
  id: string;
  number: number;
  effectiveFrom: string;
}

/**
 * Why a document is due: never agreed, agreed to a version before "agree again", answered too long
 * ago, only by themselves as a child, run out (ADR 2380), or, to get in, not witnessed yet.
 */
export type DueReason = "never" | "agree_again" | "ask_again" | "guardian" | "ended" | "witness";

export interface DueDocument {
  documentId: string;
  kind: string;
  title: string;
  /** Whom it is for: the participant or the payer the point was asked about. */
  personId: string;
  who: "participant" | "payer";
  version: DueVersion;
  /** A published version that takes effect later, which may be accepted early. */
  scheduled: DueVersion | null;
  reason: DueReason;
}

/** One live document attached somewhere, with what its current version says. */
export interface Attached {
  id: string;
  kind: string;
  title: string;
  agreeFrom: number;
  who: "participant" | "payer";
  forWhom: "everyone" | "dependants";
  askAgainMonths: number | null;
  current: DueVersion;
  scheduled: DueVersion | null;
  points: string[];
  /** Who is asked (ADR 2380); null is everyone. */
  asks: readonly AskedOf[] | null;
  /** How many months a signature lasts; null is for ever. */
  lastsMonths: number | null;
  /** Staff witness what is signed from this moment on, before it lets anyone in; null: nobody. */
  witnessFrom: string | null;
  /** The document it is signed with. */
  partOf: string | null;
  /** The locations it is asked at; none is all of them. */
  places: ReadonlySet<string>;
  /** Number and effective moment of every version, by id. */
  versions: Map<string, { number: number; effectiveFrom: string }>;
}

/**
 * Points whose documents are agreed to once per document they come with, never once per person:
 * the platform's `quote` point (stage 35 step 6, ADR 0736), whose terms are accepted with each
 * quote. They are never "due" for anyone, so asking about every point leaves them out.
 */
export const PER_DOCUMENT_POINTS: readonly string[] = Object.freeze(["quote"]);

/**
 * The live documents attached to `point` (or to any point a person is asked about: every one but
 * `PER_DOCUMENT_POINTS` and the points asked for a record), with what is in effect.
 */
export async function attachedDocuments(db: Db, point: string | null): Promise<Attached[]> {
  // A part is asked wherever the document it belongs to is (ADR 2380).
  let query = db
    .selectFrom("core_agreement_document as d")
    .leftJoin("core_agreement_rule as r", "r.document_id", "d.id")
    .innerJoin("core_agreement_point as p", (join) =>
      join.on(sql<boolean>`p.document_id = coalesce(r.part_of, d.id)`),
    )
    .select(["d.id", "d.kind", "d.agree_from", "d.current_version_id", "p.point"])
    .where("d.state", "=", "live")
    .where("d.current_version_id", "is not", null);
  // A point asked for a record (ADR 0753) is never due for a person: it is asked of one record.
  const recordPoints = listObjects()
    .filter((o) => o.agreements?.record)
    .map((o) => o.agreements?.point as string);
  query =
    point !== null
      ? query.where("p.point", "=", point)
      : query.where("p.point", "not in", [...new Set([...PER_DOCUMENT_POINTS, ...recordPoints])]);
  const rows = await query.orderBy("d.created_at").orderBy("d.id").execute();
  const ids = [...new Set(rows.map((r) => r.id))];
  if (!ids.length) return [];
  const versions = await db
    .selectFrom("core_agreement_version")
    .select([
      "id",
      "document_id",
      "number",
      "title",
      "who",
      "for_whom",
      "ask_again_months",
      "effective_from",
    ])
    .where("document_id", "in", jsonList(ids))
    .orderBy("number")
    .execute();
  const rules = await loadRules(db, ids);
  const out = new Map<string, Attached>();
  for (const row of rows) {
    const had = out.get(row.id);
    if (had) {
      had.points.push(row.point);
      continue;
    }
    const own = versions.filter((v) => v.document_id === row.id);
    const current = own.find((v) => v.id === row.current_version_id);
    if (!current) continue;
    const later = own.filter((v) => v.number > current.number).at(-1);
    out.set(row.id, {
      id: row.id,
      kind: row.kind,
      title: current.title,
      agreeFrom: row.agree_from,
      who: current.who,
      forWhom: current.for_whom,
      askAgainMonths: current.ask_again_months,
      current: { id: current.id, number: current.number, effectiveFrom: current.effective_from },
      scheduled: later
        ? { id: later.id, number: later.number, effectiveFrom: later.effective_from }
        : null,
      points: [row.point],
      ...rules(row.id),
      versions: new Map(
        own.map((v) => [v.id, { number: v.number, effectiveFrom: v.effective_from }]),
      ),
    });
  }
  // Each part straight after the document it belongs to, which is how they are read and signed.
  const all = [...out.values()];
  return all
    .filter((d) => !d.partOf || !out.has(d.partOf))
    .flatMap((d) => [d, ...all.filter((part) => part.partOf === d.id)]);
}

/** What the host knows about a Person that changes what counts for them. */
export interface PersonFacts {
  exists: boolean;
  inTrash: boolean;
  /** Marked a minor by staff (core_agreement_minor). */
  marked: boolean;
  /** A live dependant of a family link (ADR 0540). */
  dependant: boolean;
  /**
   * A child at the moment asked about (ADR 2040): by their date of birth, under the age the
   * business says a parent signs until; with no date held, a live dependant. The database's
   * `core_person_child`, which its triggers read too.
   */
  child: boolean;
  /** What they are to the business, for who a document asks (ADR 2380). */
  as: AskedOf;
  /** The location they call home, for a document asked at some locations only. */
  home: string | null;
  /** The business's own day at the moment asked about, YYYY-MM-DD. */
  today: string;
}

/** Whether a parent or guardian agrees for them: staff marked them, or they are a child. */
export const isMinor = (facts: PersonFacts) => facts.marked || facts.child;

/** `now` is the caller's own moment (`ctx.now`) wherever it writes or refuses. */
export async function personFacts(
  db: Db,
  personId: string,
  now: string = new Date().toISOString(),
): Promise<PersonFacts> {
  return (await peopleFacts(db, [personId], now)).get(personId) ?? NO_PERSON;
}

/**
 * Whether a date of birth says they were a child on a day (`YYYY-MM-DD`): a paper form signed then
 * was a parent's, whatever their age now. False when no date is held.
 */
export async function wasChildOn(db: Db, personId: string, day: string): Promise<boolean> {
  const { rows } = await sql<{ child: boolean | null }>`SELECT
    core_age_on(b.birth_date, CAST(${day} AS date)) < core_signing_age() AS child
    FROM core_person_birth_date b WHERE b.person_id = ${personId}`.execute(db);
  return Boolean(rows[0]?.child);
}

export const NO_PERSON: PersonFacts = {
  exists: false,
  inTrash: false,
  marked: false,
  dependant: false,
  child: false,
  as: "visitors",
  home: null,
  today: "",
};

/** `personFacts` for many People in one statement, their ids bound as one parameter. */
export async function peopleFacts(
  db: Db,
  personIds: readonly string[],
  now: string = new Date().toISOString(),
): Promise<Map<string, PersonFacts>> {
  if (!personIds.length) return new Map();
  const { rows } = await sql<{
    id: string;
    deleted_at: string | null;
    marked: number;
    dependant: number;
    child: number;
    member: boolean;
    guest: boolean;
    link_as: "guest" | "watching" | null;
    home: string | null;
    today: string;
  }>`SELECT p.id, p.deleted_at,
      EXISTS (SELECT 1 FROM core_agreement_minor m WHERE m.person_id = p.id) AS marked,
      EXISTS (SELECT 1 FROM core_person_link l
        JOIN core_person g ON g.id = l.guardian_id AND g.deleted_at IS NULL
        WHERE l.dependant_id = p.id AND l.kind = ${GUARDIAN_LINK} AND l.ended_at IS NULL
          AND p.deleted_at IS NULL) AS dependant,
      core_person_child(p.id, CAST(${now} AS timestamptz)) AS child,
      (EXISTS (SELECT 1 FROM core_subscription s WHERE s.holder_person_id = p.id
          AND s.state IN ('trialing', 'active', 'past_due', 'paused'))
        OR EXISTS (SELECT 1 FROM core_allowance a WHERE a.person_id = p.id
          AND a.per <> 'total' AND a.live AND NOT a.trashed)) AS member,
      EXISTS (SELECT 1 FROM core_guest_visit v WHERE v.person_id = p.id
        AND v.state IN ('coming', 'came') AND v.ends_at > CAST(${now} AS timestamptz)) AS guest,
      (SELECT l."as" FROM core_agreement_link l WHERE l.person_id = p.id
        AND l.state <> 'cancelled' AND l.expires_at > CAST(${now} AS timestamptz) ORDER BY l.created_at DESC, l.id DESC LIMIT 1) AS link_as,
      coalesce((SELECT h.location_id FROM core_person_location h WHERE h.person_id = p.id),
        (SELECT id FROM core_location WHERE main)) AS home,
      CAST(core_business_day(CAST(${now} AS timestamptz)) AS text) AS today
    FROM core_person p WHERE p.id IN ${jsonList(personIds)}`.execute(db);
  const out = new Map<string, PersonFacts>();
  for (const row of rows) {
    out.set(row.id, {
      exists: true,
      inTrash: row.deleted_at !== null,
      marked: Boolean(row.marked),
      dependant: Boolean(row.dependant),
      child: Boolean(row.child),
      as: flag(row.member)
        ? "members"
        : row.guest || row.link_as === "guest"
          ? "guests"
          : row.link_as === "watching"
            ? "watchers"
            : "visitors",
      home: row.home,
      today: row.today,
    });
  }
  return out;
}

/** An acceptance as the question reads it: no name typed, no signature, no answers. */
export interface AcceptanceFact {
  id: string;
  documentId: string;
  versionId: string;
  by: "self" | "guardian" | "guest" | "paper";
  acceptedAt: string;
  /**
   * When it counts from, for "ask again after": the host's time, or for paper the date written on
   * the form (a form signed long ago is not new because it was typed in today).
   */
  countsFrom: string;
  /** A guest's: what it was taken with (its order or subscription checkout). */
  orderId?: string | null;
  subscriptionCheckout?: string | null;
  /** The last day it counts (ADR 2380); null is for ever. */
  endsOn: string | null;
  /** Staff signed as its witness. */
  witnessed: boolean;
}

/**
 * Whether a guest's acceptance, settled to its Person, counts for them at a later point
 * (the owner's decision of 2026-11-24, on the review of PR #280; ADR 0644).
 * It does not: a guest's acceptance is the evidence for the purchase it came with (checked in
 * that buying call, `enforcePurchase`), never for anything after it. Anyone may type an address,
 * so counting it later would let a stranger's cheap guest purchase stand in for a member's own
 * agreement, or a minor's own guest purchase for a guardian's. The one place to relax it.
 */
export function guestAcceptanceCountsLater(_acceptance: AcceptanceFact): boolean {
  return false;
}

/** `now` less `months` calendar months (the host's clock, UTC). */
export function monthsBefore(now: string, months: number): string {
  const date = new Date(now);
  date.setUTCMonth(date.getUTCMonth() - months);
  return date.toISOString();
}

/**
 * The acceptance that counts for a document now, newest first, or why none does. `acceptances`
 * are the Person's own, of this document.
 */
export function countingAcceptance(
  doc: Attached,
  facts: PersonFacts,
  acceptances: readonly AcceptanceFact[],
  now: string,
): { acceptance: AcceptanceFact | null; reason: DueReason } {
  if (!facts.exists || facts.inTrash) return { acceptance: null, reason: "never" };
  const minor = isMinor(facts);
  const cutoff = doc.askAgainMonths ? monthsBefore(now, doc.askAgainMonths) : null;
  let reason: DueReason = "never";
  const newest = [...acceptances].sort((a, b) => (a.countsFrom < b.countsFrom ? 1 : -1));
  for (const a of newest) {
    const version = doc.versions.get(a.versionId);
    if (!version || version.effectiveFrom > now) continue;
    if (minor && a.by !== "guardian" && a.by !== "paper") {
      if (reason === "never") reason = "guardian";
      continue;
    }
    // A guest's counts only for its own purchase (ADR 0644, the owner's decision of 2026-11-24).
    if (a.by === "guest" && !guestAcceptanceCountsLater(a)) continue;
    if (version.number < doc.agreeFrom) {
      reason = "agree_again";
      continue;
    }
    if (cutoff && a.countsFrom <= cutoff) {
      if (reason !== "agree_again") reason = "ask_again";
      continue;
    }
    if (a.endsOn && a.endsOn < facts.today) {
      if (reason !== "agree_again") reason = "ended";
      continue;
    }
    return { acceptance: a, reason: "never" };
  }
  return { acceptance: null, reason };
}

/** Whether a signature waits for its witness: only one made since the business asked for that. */
export const waitsForWitness = (
  doc: { witnessFrom: string | null },
  a: { acceptedAt: string; witnessed: boolean },
) => doc.witnessFrom !== null && !a.witnessed && a.acceptedAt >= doc.witnessFrom;

/** What a document is asked for, where it changes who is asked (ADR 2380). */
export interface AskedFor {
  /** Where: the class's location, or the door's. Left out: the person's home. */
  location?: string | null | undefined;
  /** They are buying a plan, so they are asked what members are. */
  joining?: boolean | undefined;
  /** They book, buy or come in: never somebody who only watches, whatever link they were sent. */
  takingPart?: boolean | undefined;
  /** Whatever location it is for: what they signed there still runs out. */
  anywhere?: boolean | undefined;
  /** Whoever is asked it and wherever: may they agree to it at all. */
  anyone?: boolean | undefined;
}

/** Whether a document asks somebody who is this to the business. */
const asksFor = (doc: Attached, as: AskedOf, at: AskedFor) =>
  !doc.asks ||
  doc.asks.includes(at.joining ? "members" : at.takingPart && as === "watchers" ? "visitors" : as);

/** Whether a document is asked at a location. */
const askedAt = (doc: Attached, location: string | null | undefined) =>
  !doc.places.size || (location != null && doc.places.has(location));

/**
 * Whether a document applies (one rule for every caller): a `dependants` document only when the
 * participant is a minor, and a `payer` document only to a Person who may pay, never a minor. In
 * a Person's own standing (the Person tab, "before you go on") they are both participant and
 * the one it is for.
 */
export const appliesTo = (
  doc: Attached,
  participant: PersonFacts,
  person: PersonFacts = participant,
  at: AskedFor = {},
) =>
  (doc.forWhom === "everyone" || isMinor(participant)) &&
  (doc.who !== "payer" || !isMinor(person)) &&
  (at.anyone === true ||
    (asksFor(doc, participant.as, at) &&
      (at.anywhere === true || askedAt(doc, at.location ?? participant.home))));

const ACCEPTANCE_COLUMNS = [
  "id",
  "person_id",
  "document_id",
  "version_id",
  "by",
  "accepted_at",
  "signed_on",
  "order_id",
  "subscription_checkout",
  "ends_on",
] as const;

/** Whether staff witnessed an acceptance, read beside it. */
const witnessed = sql<boolean>`EXISTS (SELECT 1 FROM core_agreement_witness w
  WHERE w.acceptance_id = core_agreement_acceptance.id)`.as("witnessed");

type AcceptanceRow = {
  id: string;
  person_id: string;
  document_id: string;
  version_id: string;
  by: AcceptanceFact["by"];
  accepted_at: string;
  signed_on: string | null;
  order_id: string | null;
  subscription_checkout: string | null;
  ends_on: string | null;
  witnessed: boolean;
};

/** Acceptance rows keyed by Person and document, as the question reads them. */
function byPersonAndDocument(rows: readonly AcceptanceRow[]): Map<string, AcceptanceFact[]> {
  const out = new Map<string, AcceptanceFact[]>();
  for (const row of rows) {
    const key = `${row.person_id}\u0000${row.document_id}`;
    const list = out.get(key) ?? [];
    list.push({
      id: row.id,
      documentId: row.document_id,
      versionId: row.version_id,
      by: row.by,
      acceptedAt: row.accepted_at,
      countsFrom: row.signed_on ? `${row.signed_on}T00:00:00.000Z` : row.accepted_at,
      orderId: row.order_id,
      subscriptionCheckout: row.subscription_checkout,
      endsOn: row.ends_on,
      witnessed: flag(row.witnessed),
    });
    out.set(key, list);
  }
  return out;
}

/** A Person's acceptances of these documents, without anything they typed or drew. */
export async function acceptancesOf(
  db: Db,
  personIds: readonly string[],
  documentIds: readonly string[],
): Promise<Map<string, AcceptanceFact[]>> {
  if (!personIds.length || !documentIds.length) return new Map();
  const rows = await db
    .selectFrom("core_agreement_acceptance")
    .select([...ACCEPTANCE_COLUMNS, witnessed])
    .where("person_id", "in", jsonList(personIds))
    // An erased acceptance (its Person's, or the guardian's who made it) no longer counts.
    .where("erased_at", "is", null)
    .where("document_id", "in", jsonList(documentIds))
    .execute();
  return byPersonAndDocument(rows as AcceptanceRow[]);
}

/**
 * The acceptances of a guardian and of their live dependants (ADR 0540), of every document, in
 * one statement whose bound variables do not grow with the family or the documents (stage 48,
 * ADR 0711: me.attention). Callers keep only the documents they ask about.
 */
export async function familyAcceptances(
  db: Db,
  guardianId: string,
): Promise<Map<string, AcceptanceFact[]>> {
  const rows = await db
    .selectFrom("core_agreement_acceptance")
    .select([...ACCEPTANCE_COLUMNS, witnessed])
    .where((eb) =>
      eb.or([
        eb("person_id", "=", guardianId),
        eb("person_id", "in", sql<string>`(${dependantsSql(guardianId)})`),
      ]),
    )
    .where("erased_at", "is", null)
    .execute();
  return byPersonAndDocument(rows as AcceptanceRow[]);
}

export const acceptanceKey = (personId: string, documentId: string) =>
  `${personId}\u0000${documentId}`;

export interface DueQuery extends AskedFor {
  /** The agreement point; null asks about every point (a customer's "before you go on"). */
  point: string | null;
  /** The Person it is for. */
  participant: string | null;
  /** The Person who pays (null for a record that is not bought). */
  payer: string | null;
  now: string;
}

/**
 * What must still be agreed to at a point (ADR 0641 as amended), and the counter it was read at.
 * The counter is read first, so anything that changes what is due after it fails the guard.
 */
export async function agreementsDue(
  db: Db,
  query: DueQuery,
): Promise<{ rev: number; due: DueDocument[] }> {
  const rev = await readRev(db);
  const docs = await attachedDocuments(db, query.point);
  if (!docs.length) return { rev, due: [] };
  const people = [...new Set([query.participant, query.payer].filter((p): p is string => !!p))];
  const facts = new Map<string, PersonFacts>();
  for (const id of people) facts.set(id, await personFacts(db, id, query.now));
  const accepted = await acceptancesOf(
    db,
    people,
    docs.map((d) => d.id),
  );
  const participantFacts = query.participant ? facts.get(query.participant) : undefined;
  const due: DueDocument[] = [];
  for (const doc of docs) {
    const personId = doc.who === "payer" ? query.payer : query.participant;
    if (!personId) continue;
    const personFact = facts.get(personId) as PersonFacts;
    if (!appliesTo(doc, participantFacts ?? personFact, personFact, query)) continue;
    const { acceptance, reason } = countingAcceptance(
      doc,
      personFact,
      accepted.get(acceptanceKey(personId, doc.id)) ?? [],
      query.now,
    );
    // Nobody gets in on a signature that still waits for its witness; they may book on it.
    const waits =
      acceptance !== null &&
      waitsForWitness(doc, acceptance) &&
      (query.point === DOOR_POINT || query.point === ALONE_POINT);
    if (acceptance && !waits) continue;
    due.push({
      documentId: doc.id,
      kind: doc.kind,
      title: doc.title,
      personId,
      who: doc.who,
      version: doc.current,
      scheduled: doc.scheduled,
      reason: waits ? "witness" : reason,
    });
  }
  return { rev, due };
}

/**
 * The statement a write that relied on `agreementsDue` carries in its own batch: it fails unless
 * the counter is still `rev` at commit (migration 0851, kind `agreements`).
 */
export function agreementsGuard(rev: number): CompiledQuery {
  // The row shape of every core_write_guard kind (recurring/bookkeeping.ts); this kind reads the
  // agreements counter and ignores the record.
  return CompiledQuery.raw(
    "INSERT INTO core_write_guard (kind, object_type, record_id, expected) VALUES (?, ?, ?, ?)",
    ["agreements", "core_agreement_rev", "1", rev],
  );
}

/**
 * For a write that needs nothing due (step 3: an order, a subscription, a booking): refused with
 * `rule: "agreements_due"` and the due documents by id and title, or the guard to queue.
 */
export async function requireNothingDue(db: Db, query: DueQuery): Promise<CompiledQuery> {
  const { rev, due } = await agreementsDue(db, query);
  if (due.length) throw dueRefusal(due);
  return agreementsGuard(rev);
}

/**
 * The refusal when something is due: `invalid_input`, `rule: "agreements_due"`, and the documents
 * by id, title and the version to read. A known Person's carry whose each is (the caller's own,
 * their dependant's, or for staff the Person's); a guest's carry no Person at all.
 */
export function dueRefusal(
  due: readonly {
    documentId: string;
    title: string;
    version: DueVersion;
    personId?: string | null;
  }[],
  message?: string,
): ValidationError {
  return new ValidationError(
    message ?? `Something must be agreed to first: ${due.map((d) => d.title).join(", ")}`,
    {
      rule: "agreements_due",
      documents: due.map((d) => ({
        documentId: d.documentId,
        title: d.title,
        versionId: d.version.id,
        ...(d.personId ? { personId: d.personId } : {}),
      })),
    },
  );
}

/** A document a guest must agree to with their purchase: no Person is read for it. */
export interface GuestDueDocument {
  documentId: string;
  kind: string;
  title: string;
  who: "participant" | "payer";
  version: DueVersion;
}

/**
 * What a guest (the public, buying without an account) must agree to at these points in the
 * buying call, and the counter, read first (stage 44 step 3, ADR 0644). No Person is read: a guest
 * is an unknown adult paying for themselves, so every live document attached there that is for
 * everyone is due, whatever the address matches, and the answer says nothing about whether the
 * address has agreed before (spec 44: "a guest who is already a member and has agreed is asked
 * again"). A `dependants` document never applies: a guest buys for no one else.
 */
export async function guestDue(
  db: Db,
  points: readonly string[],
  at: AskedFor = {},
): Promise<{ rev: number; due: GuestDueDocument[] }> {
  const rev = await readRev(db);
  const seen = new Set<string>();
  const due: GuestDueDocument[] = [];
  for (const point of new Set(points)) {
    for (const doc of await attachedDocuments(db, point)) {
      if (seen.has(doc.id) || doc.forWhom !== "everyone") continue;
      if (!asksFor(doc, "visitors", at)) continue;
      if (doc.places.size && !askedAt(doc, at.location ?? (await mainLocation(db)))) continue;
      seen.add(doc.id);
      due.push({
        documentId: doc.id,
        kind: doc.kind,
        title: doc.title,
        who: doc.who,
        version: doc.current,
      });
    }
  }
  return { rev, due };
}

/**
 * `agreementsDue` at several points at once (an order with lines at different points): each
 * document once per Person, with the counter read before any of them.
 */
export async function agreementsDueAt(
  db: Db,
  points: readonly string[],
  query: Omit<DueQuery, "point">,
): Promise<{ rev: number; due: DueDocument[] }> {
  const rev = await readRev(db);
  const seen = new Set<string>();
  const due: DueDocument[] = [];
  for (const point of new Set(points)) {
    for (const doc of (await agreementsDue(db, { ...query, point })).due) {
      const key = `${doc.personId}\u0000${doc.documentId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      due.push(doc);
    }
  }
  return { rev, due };
}

/**
 * A payer document that a minor would be the payer for (stage 44 step 3, the review of PR
 * #280): a Person a parent or guardian agrees for (marked a minor, or a live dependant) cannot be
 * the one who pays where the business asks the payer to agree, and nothing they do satisfies it.
 * A parent or guardian buys it for them ("A parent or guardian needs to buy this for you": the
 * owner's decision of 2026-11-24, ADR 0644). Returns the documents, or none.
 *
 * Whether a guardian's own earlier agreement could let a minor pay instead is the owner's to
 * decide: this is the one place to relax it.
 */
export async function minorPayerDocuments(
  db: Db,
  points: readonly string[],
  payer: string | null,
  now?: string,
): Promise<{ documentId: string; title: string; version: DueVersion }[]> {
  if (!payer || !points.length) return [];
  if (!isMinor(await personFacts(db, payer, now))) return [];
  const seen = new Set<string>();
  const out: { documentId: string; title: string; version: DueVersion }[] = [];
  for (const point of new Set(points)) {
    for (const doc of await attachedDocuments(db, point)) {
      if (doc.who !== "payer" || seen.has(doc.id)) continue;
      seen.add(doc.id);
      out.push({ documentId: doc.id, title: doc.title, version: doc.current });
    }
  }
  return out;
}

/** The refusal for a minor paying where the payer must agree: no acceptance of theirs counts. */
export function minorPayerRefusal(
  documents: readonly { documentId: string; title: string; version: DueVersion }[],
): ValidationError {
  return new ValidationError(
    "A parent or guardian needs to buy this for you: the person who pays must agree to " +
      documents.map((d) => d.title).join(", "),
    {
      rule: "agreements_due",
      reason: "minor_payer",
      documents: documents.map((d) => ({
        documentId: d.documentId,
        title: d.title,
        versionId: d.version.id,
        reason: "minor_payer",
      })),
    },
  );
}
