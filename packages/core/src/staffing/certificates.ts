// The certificates staff hold (stage 186, ADR 2460): what the business asks for, what each person
// has, and whether somebody may do some work on a day.
//
// **What is asked for** is `core_certificate` with its needs: a kind of work (a class type, a duty)
// or a staff role. One that is nice to have (`needed` false) is listed and stops nobody.
//
// **What counts** is a certificate that somebody else has checked and that covers the whole shift:
// it began on or before the shift's first local date and ends on or after its last. One waiting to
// be checked counts for nothing. A person may hold several of one certificate, the old and the new.
//
// **Who learns of it**: the person, and whoever rosters. A gap says its end date, so it is never in
// an answer to anyone else (`mayKnow`), and never reaches a member.
//
// Every reader here is set-based: a book is read once for everybody asked about, in at most four
// queries, and one when the business asks for nothing.
import type { CoreDatabase } from "@composable-os/db";
import { formatDay } from "@composable-os/sdk/display";
import type { Kysely } from "kysely";
import { sql } from "kysely";
import type { ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import { packRoleKey } from "../pack-roles.ts";
import { isStaffPersonsCall } from "../records/anyway.ts";
import { jsonList } from "../records/common.ts";
import { loadGeneralSettings } from "../settings.ts";
import { localParts } from "../time/local.ts";
import { kindObjectOf } from "./kinds.ts";
import { certificateSettings } from "./rosterers.ts";

/** What a certificate's file is attached to in `core_record_file`: a held certificate's row. */
export const CERTIFICATE_FILE_OBJECT = "staffCertificate";
export const CERTIFICATE_FILE_FIELD = "file";

/** The need kind that is a staff role, beside the kinds of work. */
export const ROLE_NEED = "role";

/** A certificate the business asks for, with who needs it. */
export interface AskedCertificate {
  id: string;
  name: string;
  needed: boolean;
  lastsMonths: number | null;
  needs: { object: string; record: string }[];
}

/** One certificate a person holds, as the rules read it. */
export interface HeldCertificate {
  id: string;
  account: string;
  certificate: string;
  from: string | null;
  until: string | null;
  checked: boolean;
}

/** Why a certificate somebody needs does not cover a day. */
export interface CertificateGap {
  id: string;
  name: string;
  state: "missing" | "ran_out" | "unchecked" | "not_started";
  /** The date it ran out, or starts on. */
  date: string | null;
}

export interface CertificateBook {
  asked: AskedCertificate[];
  /** Each account's roles, as a need names them. */
  roles: Map<string, string>;
  held: Map<string, HeldCertificate[]>;
}

/** The role a need names for an account: `admin`, `manager`, `member`, or `pack:<role>`. */
export function roleValue(user: {
  role: string;
  pack_role: string | null;
  manager: boolean;
}): string {
  if (user.role === "admin") return "admin";
  if (user.pack_role) return `pack:${packRoleKey(user.pack_role) ?? user.pack_role}`;
  return user.manager ? "manager" : "member";
}

/** Every certificate the business asks for now, by name; only the needed ones with `neededOnly`. */
export async function askedCertificates(
  db: Kysely<CoreDatabase>,
  options: { neededOnly?: boolean } = {},
): Promise<AskedCertificate[]> {
  let query = db
    .selectFrom("core_certificate as c")
    .leftJoin("core_certificate_need as n", "n.certificate_id", "c.id")
    .select(["c.id", "c.name", "c.needed", "c.lasts_months", "n.object_type", "n.record_id"])
    .where("c.removed_at", "is", null)
    .orderBy(sql`lower(c.name)`)
    .orderBy("n.object_type")
    .orderBy("n.record_id");
  if (options.neededOnly)
    query = query.where("c.needed", "=", true).where("n.record_id", "is not", null);
  const out = new Map<string, AskedCertificate>();
  for (const r of await query.execute()) {
    const one = out.get(r.id) ?? {
      id: r.id,
      name: r.name,
      needed: r.needed,
      lastsMonths: r.lasts_months === null ? null : Number(r.lasts_months),
      needs: [],
    };
    if (r.object_type && r.record_id)
      one.needs.push({ object: r.object_type, record: r.record_id });
    out.set(r.id, one);
  }
  return [...out.values()];
}

/** The roles of `accounts`, as a need names them, in one read. */
export async function rolesOf(
  db: Kysely<CoreDatabase>,
  accounts: readonly string[],
): Promise<Map<string, string>> {
  if (!accounts.length) return new Map();
  const rows = await db
    .selectFrom("core_user as u")
    .leftJoin("core_staff_manager as m", "m.account_id", "u.id")
    .select(["u.id", "u.role", "u.pack_role", "m.account_id as manager"])
    .where("u.id", "in", jsonList([...accounts]))
    .execute();
  return new Map(rows.map((r) => [r.id, roleValue({ ...r, manager: r.manager !== null })]));
}

/** What `accounts` hold of `certificates`, the latest to end first, in one read. */
export async function heldCertificates(
  db: Kysely<CoreDatabase>,
  accounts: readonly string[],
  certificates: readonly string[],
): Promise<Map<string, HeldCertificate[]>> {
  const out = new Map<string, HeldCertificate[]>();
  if (!accounts.length || !certificates.length) return out;
  const rows = await db
    .selectFrom("core_staff_certificate")
    .select(["id", "account_id", "certificate_id", "from_date", "until_date", "checked_at"])
    .where("account_id", "in", jsonList([...accounts]))
    .where("certificate_id", "in", jsonList([...certificates]))
    .orderBy(sql`until_date DESC NULLS FIRST`)
    .orderBy("id")
    .execute();
  for (const r of rows) {
    const list = out.get(r.account_id) ?? [];
    list.push({
      id: r.id,
      account: r.account_id,
      certificate: r.certificate_id,
      from: r.from_date,
      until: r.until_date,
      checked: r.checked_at !== null,
    });
    out.set(r.account_id, list);
  }
  return out;
}

/**
 * What the business needs and what `accounts` hold of it, to judge any of their work with
 * `gapsOn`; null when it needs nothing, so a business without certificates pays one small read.
 */
export async function certificateBook(
  db: Kysely<CoreDatabase>,
  accounts: readonly string[],
): Promise<CertificateBook | null> {
  const people = [...new Set(accounts)];
  if (!people.length) return null;
  const asked = await askedCertificates(db, { neededOnly: true });
  if (!asked.length) return null;
  return {
    asked,
    roles: asked.some((c) => c.needs.some((n) => n.object === ROLE_NEED))
      ? await rolesOf(db, people)
      : new Map(),
    held: await heldCertificates(
      db,
      people,
      asked.map((c) => c.id),
    ),
  };
}

/** Whether `account` needs `certificate` for this kind of work (null: for its role alone). */
export function needs(
  certificate: AskedCertificate,
  role: string | undefined,
  kind: { object: string; id: string } | null,
): boolean {
  return certificate.needs.some((n) =>
    n.object === ROLE_NEED
      ? n.record === role
      : kind !== null && n.object === kind.object && n.record === kind.id,
  );
}

/** Why what somebody holds of one certificate does not cover `from` to `until`, or null. */
export function gapIn(
  certificate: Pick<AskedCertificate, "id" | "name">,
  held: readonly HeldCertificate[],
  from: string,
  until: string,
): CertificateGap | null {
  const mine = held.filter((h) => h.certificate === certificate.id);
  const covers = (h: HeldCertificate) =>
    (h.from === null || h.from <= from) && (h.until === null || h.until >= until);
  const gap = (state: CertificateGap["state"], date: string | null = null): CertificateGap => ({
    id: certificate.id,
    name: certificate.name,
    state,
    date,
  });
  if (mine.some((h) => h.checked && covers(h))) return null;
  if (mine.some(covers)) return gap("unchecked");
  // The latest to end that ends too soon, else the first to start that starts too late.
  const ended = mine
    .map((h) => h.until)
    .filter((d): d is string => d !== null && d < until)
    .sort()
    .at(-1);
  const starts = mine
    .map((h) => h.from)
    .filter((d): d is string => d !== null && d > from)
    .sort()[0];
  if (starts && (!ended || starts <= until)) return gap("not_started", starts);
  return ended ? gap("ran_out", ended) : gap("missing");
}

/** Every needed certificate `account` lacks for work of `kind` over these local dates. */
export function gapsOn(
  book: CertificateBook | null,
  account: string,
  kind: { object: string; id: string } | null,
  from: string,
  until: string,
): CertificateGap[] {
  if (!book) return [];
  const held = book.held.get(account) ?? [];
  const role = book.roles.get(account);
  return book.asked
    .filter((c) => needs(c, role, kind))
    .map((c) => gapIn(c, held, from, until))
    .filter((g): g is CertificateGap => g !== null);
}

/** A date as a sentence shows it. */
const day = (date: string) => formatDay(date);

/**
 * One gap in words on the local date `today`, as whoever rosters and the person read it: "Mei's
 * First aid ran out on 14 Mar 2027."
 */
export function gapWords(name: string, gap: CertificateGap, today: string): string {
  const its = `${name}'s ${gap.name}`;
  if (gap.state === "ran_out" && gap.date) {
    return `${its} ${gap.date < today ? "ran" : "runs"} out on ${day(gap.date)}.`;
  }
  if (gap.state === "not_started" && gap.date) return `${its} starts on ${day(gap.date)}.`;
  if (gap.state === "unchecked") return `${its} has not been checked yet.`;
  return `${name} has no ${gap.name}.`;
}

/**
 * The gaps in the words `ctx`'s caller may read. A certificate's dates and state are a person's at
 * the screen: a person reads each gap, and an assistant, an MCP client or an automation learns only
 * that one is lacked.
 */
export async function gapLines(
  ctx: HandlerContext,
  name: string,
  gaps: readonly CertificateGap[],
): Promise<string[]> {
  if (!gaps.length) return [];
  if (!isStaffPersonsCall(ctx)) return [lacksOne(name)];
  const today = await todayOf(ctx);
  return gaps.map((gap) => gapWords(name, gap, today));
}

/** That somebody lacks a certificate, without which, since when or why. */
export const lacksOne = (name: string) => `${name} lacks a certificate this needs.`;

/** The organisation's date now. */
export async function todayOf(ctx: Pick<HandlerContext, "db" | "now">): Promise<string> {
  return localParts(ctx.now, (await loadGeneralSettings(ctx.db)).timezone).date;
}

/** The local dates a shift starts and ends on, in its own zone or the organisation's. */
export function shiftDates(
  starts: number,
  ends: number | null,
  zone: string,
): { from: string; until: string } {
  const last = ends !== null && ends > starts ? ends - 1 : starts;
  return {
    from: localParts(starts * 1000, zone).date,
    until: localParts(last * 1000, zone).date,
  };
}

/** The zone a staffed record's dates are read in. */
export async function zoneOf(
  ctx: Pick<HandlerContext, "db">,
  object: ObjectDefinition,
  values: Record<string, unknown>,
): Promise<string> {
  const field = object.staffed?.zone;
  const own = field ? values[field] : null;
  return typeof own === "string" && own ? own : (await loadGeneralSettings(ctx.db)).timezone;
}

/** One shift's gaps: what its person lacks for its kind of work over its dates. */
export async function shiftGaps(
  ctx: Pick<HandlerContext, "db">,
  object: ObjectDefinition,
  values: Record<string, unknown>,
  shift: {
    account: string | null;
    starts: number | null;
    ends: number | null;
    kind: string | null;
  },
): Promise<CertificateGap[]> {
  if (!shift.account || shift.starts === null) return [];
  const book = await certificateBook(ctx.db, [shift.account]);
  if (!book) return [];
  const kindObject = kindObjectOf(object);
  const { from, until } = shiftDates(shift.starts, shift.ends, await zoneOf(ctx, object, values));
  return gapsOn(
    book,
    shift.account,
    kindObject && shift.kind ? { object: kindObject, id: shift.kind } : null,
    from,
    until,
  );
}

/** Whether a missing certificate stops somebody being put on work (the business's setting). */
export async function certificatesBlock(db: Kysely<CoreDatabase>): Promise<boolean> {
  return (await certificateSettings(db)).rule === "block";
}
