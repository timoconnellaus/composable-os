// Org settings (core_settings), starting with the approval policy.
import { type CoreDatabase, jsonColumnOf } from "@composable-os/db";
import type { Kysely } from "kysely";
import type { AiAdminSettings } from "./ai/client.ts";
import { parseRoleLayer } from "./ai/roles.ts";
import { isCountryCode } from "./fields/places.ts";
import {
  APPROVAL_POLICY_SETTING,
  type ApprovalPolicy,
  approvalPolicySchema,
  DEFAULT_POLICY,
} from "./gate.ts";

/**
 * The org's approval policy. A missing or unreadable setting falls back to Cautious, never to
 * something looser: a broken policy must not open the gate.
 */
export async function loadApprovalPolicy(db: Kysely<CoreDatabase>): Promise<ApprovalPolicy> {
  const row = await db
    .selectFrom("core_settings")
    .select("value")
    .where("key", "=", APPROVAL_POLICY_SETTING)
    .executeTakeFirst();
  if (!row) return { preset: "cautious" };
  try {
    const parsed = approvalPolicySchema.safeParse(jsonColumnOf(db, row.value));
    return parsed.success ? parsed.data : { preset: "cautious" };
  } catch {
    return { preset: "cautious" };
  }
}

export { DEFAULT_POLICY };

/** The base currency (migration 0100, ADR 0101): ISO 4217, JSON string. */
export const BASE_CURRENCY_SETTING = "base_currency";

/** Stage 8 (ADR 0167): the organisation's name, logo and timezone, set by the wizard. */
export const ORG_NAME_SETTING = "org_name";
export const ORG_LOGO_SETTING = "org_logo";
export const ORG_TIMEZONE_SETTING = "org_timezone";
/**
 * The country the business is in (ADR 0023, amended 2026-12-01): ISO 3166-1 alpha-2, JSON string.
 * A new record's country fields start with it, and the pickers list it first.
 */
export const ORG_COUNTRY_SETTING = "org_country";
/** Stage 7b (ADR 0200): the in-app assistant's display name. Never "Claude"; default "Assistant". */
export const ASSISTANT_NAME_SETTING = "assistant_name";
export const DEFAULT_ASSISTANT_NAME = "Assistant";
/** Stage 141 (ADR 2011): whether the members' app is light or dark, JSON string. */
export const MEMBER_APP_SETTING = "member_app";

/** Which of the brand's two looks the business's members' app wears. */
export type MemberAppMode = "light" | "dark";

export interface GeneralSettings {
  baseCurrency: string;
  orgName: string | null;
  /** A small image as a data: URL, or null. */
  logo: string | null;
  /** IANA timezone, e.g. Europe/London. */
  timezone: string;
  /** ISO 3166-1 alpha-2, e.g. AU; null until someone sets it. */
  country: string | null;
  /** The in-app assistant's display name (ADR 0200). */
  assistantName: string;
  /** Light or dark, the members' app; null until someone chose: the app keeps its built look. */
  memberApp: MemberAppMode | null;
}

function parseJson(db: Kysely<CoreDatabase>, value: unknown): unknown {
  if (value === undefined) return null;
  try {
    return jsonColumnOf(db, value);
  } catch {
    return null;
  }
}

export function isTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/**
 * The org's general settings. A missing or unreadable base currency falls back to USD, a missing
 * timezone to UTC. (A stored `ai_mode` row from before ADR 0167's amendment is ignored: which
 * models run is the model registry's, Settings → AI.)
 */
export async function loadGeneralSettings(db: Kysely<CoreDatabase>): Promise<GeneralSettings> {
  const rows = await db
    .selectFrom("core_settings")
    .select(["key", "value"])
    .where("key", "in", [
      BASE_CURRENCY_SETTING,
      ORG_NAME_SETTING,
      ORG_LOGO_SETTING,
      ORG_TIMEZONE_SETTING,
      ORG_COUNTRY_SETTING,
      ASSISTANT_NAME_SETTING,
      MEMBER_APP_SETTING,
    ])
    .execute();
  const get = (key: string) => parseJson(db, rows.find((r) => r.key === key)?.value);
  const currency = get(BASE_CURRENCY_SETTING);
  const name = get(ORG_NAME_SETTING);
  const logo = get(ORG_LOGO_SETTING);
  const timezone = get(ORG_TIMEZONE_SETTING);
  const country = get(ORG_COUNTRY_SETTING);
  const assistantName = get(ASSISTANT_NAME_SETTING);
  return {
    baseCurrency: typeof currency === "string" && /^[A-Z]{3}$/.test(currency) ? currency : "USD",
    orgName: typeof name === "string" && name.trim() ? name : null,
    logo: typeof logo === "string" && logo.startsWith("data:image/") ? logo : null,
    timezone: typeof timezone === "string" && isTimezone(timezone) ? timezone : "UTC",
    country: typeof country === "string" && isCountryCode(country) ? country : null,
    assistantName:
      typeof assistantName === "string" && assistantName.trim()
        ? assistantName.trim()
        : DEFAULT_ASSISTANT_NAME,
    memberApp: memberAppMode(get(MEMBER_APP_SETTING)),
  };
}

const memberAppMode = (value: unknown): MemberAppMode | null =>
  value === "light" || value === "dark" ? value : null;

/** The members' app's look alone (`settings.memberApp`); null when nobody chose one. */
export async function loadMemberAppMode(db: Kysely<CoreDatabase>): Promise<MemberAppMode | null> {
  const row = await db
    .selectFrom("core_settings")
    .select(["value"])
    .where("key", "=", MEMBER_APP_SETTING)
    .executeTakeFirst();
  return row ? memberAppMode(parseJson(db, row.value)) : null;
}

/** Settings → AI (ADR 0150): role overrides. Settings only, never keys. */
export const AI_SETTINGS = "ai_settings";

/** The admin layer of the model registry. A missing or unreadable setting means no overrides. */
export async function loadAiSettings(db: Kysely<CoreDatabase>): Promise<AiAdminSettings> {
  const row = await db
    .selectFrom("core_settings")
    .select("value")
    .where("key", "=", AI_SETTINGS)
    .executeTakeFirst();
  if (!row) return { roles: {} };
  try {
    const value = jsonColumnOf<{ roles?: unknown }>(db, row.value);
    return {
      roles: parseRoleLayer(JSON.stringify(value.roles ?? {}), "Settings → AI (ai_settings)"),
    };
  } catch {
    return { roles: {} };
  }
}

/**
 * The organisation's time zone alone (`settings.timezone`), and whether one was chosen: an
 * organisation that never chose one, or holds one no longer valid, counts in UTC.
 */
export async function loadTimezone(
  db: Kysely<CoreDatabase>,
): Promise<{ timezone: string; chosen: boolean }> {
  const row = await db
    .selectFrom("core_settings")
    .select(["value"])
    .where("key", "=", ORG_TIMEZONE_SETTING)
    .executeTakeFirst();
  const zone = parseJson(db, row?.value);
  return typeof zone === "string" && isTimezone(zone)
    ? { timezone: zone, chosen: true }
    : { timezone: "UTC", chosen: false };
}
