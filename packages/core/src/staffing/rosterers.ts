// Who may roster, who the roster's caller is, the roster's numbers, and the roster's notices
// (stage 45, ADRs 0622 to 0626).
//
// **Who may roster** is decided here and nowhere else (step 4, ADR 0625): an active staff account
// that is an admin, or that a human admin granted the rosterers' permission, which a shipped pack
// declares (`staffing.rosters`, restricted and grantable: Rostering's `rostering:manage`). With
// no such pack installed, the admins. Every rule that asks "may this caller roster?" or "who are
// the rosterers?" reads these functions.
//
// **Who the caller is.** An operation a pack's tool calls runs as the extension's own account; the
// staff account the tool was called for is the pipeline's verified caller, carried on the run
// (`ctx.extension.tool.calledBy`, ADR 0625), never the input. `actingAccount` gives it.
//
// **The numbers** (the offer cut-off, the uncovered window) are the pack's settings, read by the
// host through the same declaration (`staffing.settings`), with the host's defaults otherwise.
//
// **The notices** are the host's own (in-app, delivered by email as each person's preferences
// say), written in the batch of the write that causes them, so a take or a reassignment made by
// any path tells the same people. Nothing here writes to a member.

import { type CoreDatabase, jsonColumn } from "@composable-os/db";
import { type Kysely, sql } from "kysely";
import { ForbiddenError } from "../errors.ts";
import { notifyStatements } from "../notifications/send.ts";
import type { NotificationLink } from "../notifications/types.ts";
import type { HandlerContext } from "../operation.ts";
import { loadStaffRights, parseGrants } from "../pack-roles.ts";
import { jsonList } from "../records/common.ts";
import { extensionSettingValues } from "../records/windows.ts";

/** Offers close this many minutes before a shift starts unless a pack's setting says (decision 21). */
export const DEFAULT_OFFER_CUTOFF_MINUTES = 60;
/** Shifts with nobody on them are surfaced this many days ahead unless a pack's setting says. */
export const DEFAULT_UNCOVERED_DAYS = 14;

/** The actors whose call of a tool is a staff account's own (or made for it by an AI). */
const STAFF_ACTORS: ReadonlySet<string> = new Set(["human", "assistant", "mcp"]);

/**
 * The staff account a call is for: in a pack tool's run, the account the tool was called for (the
 * pipeline's verified caller); otherwise the calling account itself.
 */
export function actingAccount(
  ctx: Pick<HandlerContext, "actor" | "extension" | "user"> &
    Partial<Pick<HandlerContext, "onBehalfOf">>,
): string {
  // The host writing for a customer or the public (ADR 0426): no staff account acts, and the
  // context has no actor to read; its user is the caller's stand-in.
  if (ctx.onBehalfOf && ctx.onBehalfOf.kind !== "staff") return ctx.user.id;
  const tool = ctx.extension?.tool;
  if (ctx.actor === "extension" && tool?.calledBy) return tool.calledBy.account;
  return ctx.user.id;
}

/**
 * The staff account a tool-only staffing operation acts for, or null when the tool was not
 * called for one (an automation's run, another extension's code, a customer): those are refused.
 */
export function toolCaller(ctx: Pick<HandlerContext, "actor" | "extension">): string | null {
  const calledBy = ctx.actor === "extension" ? ctx.extension?.tool?.calledBy : undefined;
  return calledBy && STAFF_ACTORS.has(calledBy.actor) && calledBy.account ? calledBy.account : null;
}

interface StaffingDeclaration {
  extension: string;
  rosters: string;
  grantable: boolean;
  /** Who handles pay (ADR 0627), when declared and still grantable. */
  pays: string | null;
  settings: {
    offerCutoffMinutes?: string;
    uncoveredDays?: string;
    payPeriod?: string;
    payPeriodStart?: string;
    payPeriodDay?: string;
    recordsTime?: string;
    enterDays?: string;
    finishMissingHours?: string;
    matchMinutes?: string;
    recordedFrom?: string;
    certificateRule?: string;
    certificateRemindFirst?: string;
    certificateRemindLast?: string;
  };
}

const SETTING_KEYS = [
  "offerCutoffMinutes",
  "uncoveredDays",
  "payPeriod",
  "payPeriodStart",
  "payPeriodDay",
  "recordsTime",
  "enterDays",
  "finishMissingHours",
  "matchMinutes",
  "recordedFrom",
  "certificateRule",
  "certificateRemindFirst",
  "certificateRemindLast",
] as const;

/** The permissions whose grant makes an account a rosterer now (a manager starts with them). */
export function rosterPermissions(db: Kysely<CoreDatabase>): Promise<string[]> {
  return rosterGrants(db);
}

/** The installed, active, shipped packs that declare the roster's rules (ADR 0626). */
async function declarations(db: Kysely<CoreDatabase>): Promise<StaffingDeclaration[]> {
  const rows = await sql<{ id: string; staffing: unknown; grantable: unknown }>`
    SELECT id, manifest -> 'staffing' AS staffing, manifest -> 'grantable' AS grantable
    FROM core_extensions
    WHERE status = 'active' AND source = 'shipped'
      AND manifest -> 'staffing' IS NOT NULL
    ORDER BY id
  `.execute(db);
  const out: StaffingDeclaration[] = [];
  for (const row of rows.rows) {
    try {
      const staffing = jsonColumn(row.staffing ?? null) as {
        rosters?: unknown;
        pays?: unknown;
        settings?: Record<string, unknown>;
      } | null;
      const grantable = parseGrants(row.grantable);
      if (typeof staffing?.rosters !== "string") continue;
      const settings = staffing.settings ?? {};
      const named: StaffingDeclaration["settings"] = {};
      for (const k of SETTING_KEYS) {
        const value = settings[k];
        if (typeof value === "string") named[k] = value;
      }
      out.push({
        extension: row.id,
        rosters: staffing.rosters,
        grantable: grantable.includes(staffing.rosters),
        // A pay permission no longer declared grantable is nobody's grant (admins still hold it).
        pays:
          typeof staffing.pays === "string" && grantable.includes(staffing.pays)
            ? staffing.pays
            : null,
        settings: named,
      });
    } catch {
      // A manifest that does not parse declares nothing (fail closed: admins only).
    }
  }
  return out;
}

/** The permissions whose grant makes an account a rosterer (still declared grantable). */
const rosterGrantsOf = (declared: readonly StaffingDeclaration[]) =>
  declared.filter((d) => d.grantable).map((d) => d.rosters);

async function rosterGrants(db: Kysely<CoreDatabase>): Promise<string[]> {
  return rosterGrantsOf(await declarations(db));
}

/**
 * Whether `account` is an active person who is an admin, or who was granted one of the
 * permissions `grantsOf` picks from the declarations (read only when the account has grants).
 */
async function holdsDeclared(
  db: Kysely<CoreDatabase>,
  account: string,
  grantsOf: (declared: readonly StaffingDeclaration[]) => readonly string[],
  declared?: readonly StaffingDeclaration[],
): Promise<boolean> {
  const row = await db
    .selectFrom("core_user")
    .select(["role", "kind", "deactivated_at", "granted_permissions"])
    .where("id", "=", account)
    .executeTakeFirst();
  if (!row || row.kind !== "human" || row.deactivated_at) return false;
  if (row.role === "admin") return true;
  const grants = parseGrants(row.granted_permissions);
  if (!grants.length) return false;
  return grantsOf(declared ?? (await declarations(db))).some((p) => grants.includes(p));
}

/** Whether the staff account `account` may roster other people (ADR 0625). */
export function isRosterer(db: Kysely<CoreDatabase>, account: string): Promise<boolean> {
  return holdsDeclared(db, account, rosterGrantsOf);
}

/** Whether the caller (the account the call is for) may roster other people. */
export function mayRoster(ctx: HandlerContext): Promise<boolean> {
  return isRosterer(ctx.db, actingAccount(ctx));
}

/**
 * Whether an installed, active, shipped pack declares who rosters (Rostering's `staffing`). Where
 * none does (a product with Bookings alone), who is on a shift stays whoever may write the record,
 * as before stage 45 step 4 (ADR 0626).
 */
export async function rosteringDeclared(db: Kysely<CoreDatabase>): Promise<boolean> {
  return (await declarations(db)).length > 0;
}

/** The installed, active, shipped packs that declare the roster's rules (Rostering), by id. */
export async function rosteringPacks(db: Kysely<CoreDatabase>): Promise<string[]> {
  return (await declarations(db)).map((d) => d.extension);
}

/**
 * Whether the staff account `account` holds the pack permission `permission` (a `workedOn`
 * object's `readers`, stage 58 step 7): an active person who is an admin, who was granted it, or
 * whose pack role holds it. A permission every member's role reaches is not "held" here: who
 * reads and approves a job's time is someone chosen for it.
 */
export async function holdsPackPermission(
  db: Kysely<CoreDatabase>,
  account: string,
  permission: string,
): Promise<boolean> {
  const row = await db
    .selectFrom("core_user")
    .select(["role", "kind", "deactivated_at"])
    .where("id", "=", account)
    .executeTakeFirst();
  if (!row || row.kind !== "human" || row.deactivated_at) return false;
  if (row.role === "admin") return true;
  const rights = await loadStaffRights(db, account);
  return (
    rights.grants.includes(permission) || (rights.packRole?.permissions ?? []).includes(permission)
  );
}

/**
 * The active people other than `except` holding any of `permissions` (as `holdsPackPermission`
 * says): admins, those granted one, and those whose pack role holds one.
 */
export async function packPermissionHolders(
  db: Kysely<CoreDatabase>,
  permissions: readonly string[],
  except: string | null,
): Promise<string[]> {
  const rows = await db
    .selectFrom("core_user")
    .select(["id", "role", "granted_permissions", "pack_role"])
    .where("kind", "=", "human")
    .where("deactivated_at", "is", null)
    .$if(except !== null, (q) => q.where("id", "!=", except as string))
    .where((eb) =>
      eb.or([
        eb("role", "=", "admin"),
        eb("granted_permissions", "is not", null),
        eb("pack_role", "is not", null),
      ]),
    )
    .orderBy("id")
    .limit(500)
    .execute();
  const out: string[] = [];
  for (const r of rows) {
    if (
      r.role === "admin" ||
      parseGrants(r.granted_permissions).some((p) => permissions.includes(p))
    ) {
      out.push(r.id);
      continue;
    }
    if (!r.pack_role) continue;
    const held = (await loadStaffRights(db, r.id)).packRole?.permissions ?? [];
    if (held.some((p) => permissions.includes(p))) out.push(r.id);
  }
  return out;
}

/**
 * Refuses the caller's write of who works a shift (or a pattern's person, or a coach profile's
 * account) unless they roster, where a pack declares who rosters (ADR 0626, the review of PR #284;
 * the owner's decision of 2026-11-24).
 * Putting someone on a shift, taking them off, or yourself, is a rosterer's; a person gives their
 * own shift away by offering it.
 */
export async function assertMayRoster(ctx: HandlerContext, what: string): Promise<void> {
  const declared = await declarations(ctx.db);
  if (!declared.length) return;
  if (await holdsDeclared(ctx.db, actingAccount(ctx), rosterGrantsOf, declared)) return;
  throw new ForbiddenError(
    `Only someone who rosters may ${what}. Offer your own shift instead, or ask whoever rosters.`,
    { rule: "rostering" },
  );
}

/**
 * Whether the staff account `account` handles pay (ADR 0627): an active person who is an admin,
 * or whom a human admin granted the pay permission a shipped pack declares (`staffing.pays`).
 */
export function isPayer(db: Kysely<CoreDatabase>, account: string): Promise<boolean> {
  return holdsDeclared(db, account, (declared) =>
    declared.flatMap((d) => (d.pays === null ? [] : [d.pays])),
  );
}

/** The pack that declares the pay period's three settings, with their names, or undefined. */
async function payPeriodDeclaration(db: Kysely<CoreDatabase>) {
  for (const d of await declarations(db)) {
    const { payPeriod, payPeriodStart, payPeriodDay } = d.settings;
    if (payPeriod && payPeriodStart && payPeriodDay) {
      return { extension: d.extension, payPeriod, payPeriodStart, payPeriodDay };
    }
  }
  return undefined;
}

/**
 * Whether the extension `id` is the shipped pack whose pay periods the host totals (it declares
 * them in `staffing.settings`): a person's own totals are read only through its tools.
 */
export async function declaresPayPeriods(db: Kysely<CoreDatabase>, id: string): Promise<boolean> {
  return (await payPeriodDeclaration(db))?.extension === id;
}

/** The pay period's settings as the pack declaring the roster's rules sets them, or null. */
export async function payPeriodSettings(db: Kysely<CoreDatabase>): Promise<{
  period: unknown;
  start: unknown;
  day: unknown;
} | null> {
  const declared = await payPeriodDeclaration(db);
  if (!declared) return null;
  const values = await extensionSettingValues(db, declared.extension);
  return {
    period: values[declared.payPeriod],
    start: values[declared.payPeriodStart],
    day: values[declared.payPeriodDay],
  };
}

/**
 * Where pay counts approved recorded hours from (stage 58, ADR 0852): the declaring pack's
 * setting, with the extension that declares it, and its stored value as given (checked by the
 * caller). Undefined when no installed pack declares it: pay counts the roster.
 */
export async function recordedFromDeclaration(
  db: Kysely<CoreDatabase>,
): Promise<{ extension: string; setting: string; value: unknown } | undefined> {
  const declared = (await declarations(db)).find((d) => d.settings.recordedFrom);
  if (!declared?.settings.recordedFrom) return undefined;
  const values = await extensionSettingValues(db, declared.extension);
  return {
    extension: declared.extension,
    setting: declared.settings.recordedFrom,
    value: values[declared.settings.recordedFrom],
  };
}

/** Every active rosterer's account: admins, and those granted the rosterers' permission. */
export async function rosterers(db: Kysely<CoreDatabase>): Promise<string[]> {
  const grants = await rosterGrants(db);
  const rows = await db
    .selectFrom("core_user")
    .select(["id", "role", "granted_permissions"])
    .where("kind", "=", "human")
    .where("deactivated_at", "is", null)
    .where((eb) =>
      grants.length
        ? eb.or([eb("role", "=", "admin"), eb("granted_permissions", "is not", null)])
        : eb("role", "=", "admin"),
    )
    .orderBy("id")
    .execute();
  return rows
    .filter(
      (r) =>
        r.role === "admin" || parseGrants(r.granted_permissions).some((p) => grants.includes(p)),
    )
    .map((r) => r.id);
}

/** The roster's numbers: the offer cut-off (minutes) and the uncovered window (days). */
export interface RosterNumbers {
  cutoffMinutes: number;
  uncoveredDays: number;
}

const bounded = (value: unknown, min: number, max: number, fallback: number) =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.min(Math.max(Math.round(value), min), max)
    : fallback;

/**
 * The roster's numbers as the pack declaring the roster's rules sets them (its settings' stored
 * values, else their defaults), or the host's defaults when none does.
 */
export async function rosterNumbers(db: Kysely<CoreDatabase>): Promise<RosterNumbers> {
  const declared = (await declarations(db)).find(
    (d) => d.settings.offerCutoffMinutes || d.settings.uncoveredDays,
  );
  if (!declared) {
    return {
      cutoffMinutes: DEFAULT_OFFER_CUTOFF_MINUTES,
      uncoveredDays: DEFAULT_UNCOVERED_DAYS,
    };
  }
  const values = await extensionSettingValues(db, declared.extension);
  const { offerCutoffMinutes, uncoveredDays } = declared.settings;
  return {
    cutoffMinutes: bounded(
      offerCutoffMinutes ? values[offerCutoffMinutes] : undefined,
      0,
      10_080,
      DEFAULT_OFFER_CUTOFF_MINUTES,
    ),
    uncoveredDays: bounded(
      uncoveredDays ? values[uncoveredDays] : undefined,
      1,
      62,
      DEFAULT_UNCOVERED_DAYS,
    ),
  };
}

/** How far back time may be entered (days) unless a pack's setting says (stage 58). */
export const DEFAULT_ENTER_DAYS = 14;
/** Hours after its shift's end an open entry is marked finish missing unless a setting says. */
export const DEFAULT_FINISH_MISSING_HOURS = 4;
/** Minutes an entry may differ from its shift and still match it unless a setting says (ADR 0851). */
export const DEFAULT_MATCH_MINUTES = 5;

/** Recording time (stage 58, ADR 0850): whether staff record it, and its numbers. */
export interface TimeSettings {
  /** Staff record their time: off unless the declaring pack's setting is on. */
  recordsTime: boolean;
  enterDays: number;
  finishMissingHours: number;
  /** The tolerance: an entry within it at both ends matches its shift (0 to 30 minutes). */
  matchMinutes: number;
}

/**
 * Recording time as the pack declaring the roster's rules sets it (its settings' stored values,
 * else their defaults). Where no pack declares `recordsTime`, nobody records time: nothing changes
 * for a business that does not use it.
 */
export async function timeSettings(db: Kysely<CoreDatabase>): Promise<TimeSettings> {
  const declared = (await declarations(db)).find((d) => d.settings.recordsTime);
  if (!declared) {
    return {
      recordsTime: false,
      enterDays: DEFAULT_ENTER_DAYS,
      finishMissingHours: DEFAULT_FINISH_MISSING_HOURS,
      matchMinutes: DEFAULT_MATCH_MINUTES,
    };
  }
  const values = await extensionSettingValues(db, declared.extension);
  const { recordsTime, enterDays, finishMissingHours, matchMinutes } = declared.settings;
  return {
    recordsTime: recordsTime ? values[recordsTime] === true : false,
    enterDays: bounded(enterDays ? values[enterDays] : undefined, 0, 62, DEFAULT_ENTER_DAYS),
    finishMissingHours: bounded(
      finishMissingHours ? values[finishMissingHours] : undefined,
      1,
      24,
      DEFAULT_FINISH_MISSING_HOURS,
    ),
    matchMinutes: bounded(
      matchMinutes ? values[matchMinutes] : undefined,
      0,
      30,
      DEFAULT_MATCH_MINUTES,
    ),
  };
}

/** The days before a certificate ends its two reminders go unless a pack's settings say. */
export const DEFAULT_CERTIFICATE_REMINDERS: readonly number[] = [60, 14];

/** What a certificate that has run out does, and when its reminders go (stage 186, ADR 2460). */
export interface CertificateSettings {
  /** `block`: its person can't be put on work that needs it. `warn`: they can, with a warning. */
  rule: "warn" | "block";
  /** Days before its end, most first; none when both are 0. */
  remindDays: number[];
}

/** The certificate settings of the pack declaring the roster's rules, or the host's defaults. */
export async function certificateSettings(db: Kysely<CoreDatabase>): Promise<CertificateSettings> {
  const declared = (await declarations(db)).find((d) => d.settings.certificateRule);
  if (!declared) return { rule: "warn", remindDays: [...DEFAULT_CERTIFICATE_REMINDERS] };
  const values = await extensionSettingValues(db, declared.extension);
  const { certificateRule, certificateRemindFirst, certificateRemindLast } = declared.settings;
  const days = [certificateRemindFirst, certificateRemindLast].map((name, i) =>
    bounded(name ? values[name] : undefined, 0, 365, DEFAULT_CERTIFICATE_REMINDERS[i] ?? 0),
  );
  return {
    rule: certificateRule && values[certificateRule] === "block" ? "block" : "warn",
    remindDays: [...new Set(days.filter((d) => d > 0))].sort((a, b) => b - a),
  };
}

/** A staff account's name as notices and answers show it. */
export async function staffName(db: Kysely<CoreDatabase>, account: string): Promise<string> {
  const row = await db
    .selectFrom("core_user")
    .select(["name", "email"])
    .where("id", "=", account)
    .executeTakeFirst();
  return row?.name || row?.email || "Someone";
}

/** One notice the host sends. */
export interface StaffNotice {
  to: readonly string[];
  title: string;
  body?: string | null;
  link?: NotificationLink | null;
  /** The person only: no AI acting for them lists it (it says something about availability). */
  humanOnly?: boolean;
  dedupeKey?: string;
}

/**
 * Queues one notice to each of `to` (people only; duplicates dropped) in the caller's batch. The
 * caller itself is never told what it just did.
 */
export async function queueNotice(ctx: HandlerContext, notice: StaffNotice): Promise<void> {
  const me = actingAccount(ctx);
  const to = [...new Set(notice.to)].filter((id) => id && id !== me);
  if (!to.length) return;
  const people = await ctx.db
    .selectFrom("core_user")
    .select("id")
    .where("id", "in", jsonList(to))
    .where("kind", "=", "human")
    .execute();
  if (!people.length) return;
  const plan = await notifyStatements(
    ctx.db,
    {
      to: people.map((p) => ({ userId: p.id })),
      type: "system.message",
      title: notice.title.slice(0, 200),
      body: notice.body ?? null,
      link: notice.link ?? null,
      ...(notice.dedupeKey ? { dedupeKey: notice.dedupeKey } : {}),
      ...(notice.humanOnly ? { humanOnly: true } : {}),
      // The host writing for a customer or the public has no actor to read (ADR 0426).
      source: {
        actor: ctx.onBehalfOf && ctx.onBehalfOf.kind !== "staff" ? ctx.onBehalfOf.kind : ctx.actor,
        userId: me,
      },
    },
    ctx.now,
  );
  ctx.write(...plan.statements);
}

/** A notice's link to a shift. */
export const shiftLink = (object: string, id: string): NotificationLink => ({
  kind: "record",
  object,
  id,
});
