import { jsonColumnOf } from "@composable-os/db";
import { TEXT_SENDER_MAX } from "@composable-os/sdk";
import { z } from "zod";
import { notifyStatements } from "../notifications/send.ts";
import { inProductWords } from "../product.ts";
import { TEXT_COUNTRY_CODES } from "./numbers.ts";
import { DEFAULT_QUIET_HOURS, quietHoursSchema } from "./quiet.ts";
import type { Db } from "./records.ts";

// ---------------------------------------------------------------------------------------------
// The settings: the switch per kind and the business's own site. A person's to change.

export const ROUTINE_MAIL_SETTING = "routine_mail";

/** Most routine emails the whole organisation sends in a rolling day, unless an admin chose. */
export const ROUTINE_ORG_DAILY_CAP = 2_000;

/** Receipts the whole organisation sends in a rolling day, unless an admin chose (ADR 0724). */
export const ROUTINE_RECEIPT_DAILY_CAP = 200;

/** How long the routine email log is kept, in months, unless an admin chose. */
export const ROUTINE_LOG_MONTHS = 12;

export const routineMailSettingsSchema = z.object({
  /**
   * Extension id → routine email turned on (ADR 0590, the coordinator's first decision): off until a human
   * admin turns it on once; until then its emails are ordinary sends, decided by the policy.
   */
  packs: z.record(z.string().max(40), z.boolean()).default({}),
  /** Kind id (`bookings.reminder`) → on or off, where an admin chose; else the pack's default. */
  kinds: z.record(z.string().max(80), z.boolean()).default({}),
  /** The business's own site (`https://gym.example`): the only place a routine email links to. */
  siteOrigin: z.string().max(200).nullable().default(null),
  /**
   * The page on that site where a customer books (`/book`, ADR 1870): what `{booking link}` in a
   * text says, after the site's address.
   */
  bookingPage: z.string().max(100).nullable().default(null),
  /**
   * The business's own reply address (`hello@gym.example`), a human admin's (stage 66 step 9):
   * routine email carries it as its Reply-To and still goes on its own, because the gatekeeper
   * takes a Reply-To on routine mail only when it is this, which the host gives it, never the
   * message. None, the default: no Reply-To.
   */
  replyTo: z.string().max(254).nullable().default(null),
  /** Routine emails the organisation sends in a rolling day before the rest wait for a person. */
  orgDailyCap: z.number().int().min(1).max(100_000).default(ROUTINE_ORG_DAILY_CAP),
  /** Months the log is kept. */
  retentionMonths: z.number().int().min(1).max(84).default(ROUTINE_LOG_MONTHS),
  /**
   * Receipts (ADR 0724) the organisation sends in a rolling day, apart from `orgDailyCap`: past it
   * the rest are not sent. Answers from typed addresses never use up the room booking emails need.
   */
  receiptDailyCap: z.number().int().min(1).max(100_000).default(ROUTINE_RECEIPT_DAILY_CAP),
  /**
   * Kind id → its text and push switched on by a human admin (ADR 0670), within what the kind
   * declares. Off unless switched on: nothing starts texting or pushing on deploy. `email: false`
   * (an optional kind only, ADR 2082): whoever can be reached by its text or push gets no email of it.
   */
  channels: z
    .record(
      z.string().max(80),
      z
        .object({
          email: z.boolean().optional(),
          text: z.boolean().optional(),
          push: z.boolean().optional(),
        })
        .strict(),
    )
    .default({}),
  /** Decision 2: a member reached by a push is not also texted (on unless an admin chose). */
  textOnlyWithoutApp: z.boolean().default(true),
  /** When texts and pushes wait, in `quietZone` (ADR 0676). */
  quietHours: quietHoursSchema.default(DEFAULT_QUIET_HOURS),
  /**
   * The time zone quiet hours are read in (an IANA name), a human admin's like the window: never
   * the organisation's general time zone, which `settings.update` lets others change (the
   * review of PR #339). No text or push goes until it is set.
   */
  quietZone: z.string().max(64).nullable().default(null),
  /**
   * The name every text begins with (at most 30 characters), a human admin's: never the
   * organisation's name, which others may change (the review of PR #339). No text goes until it
   * is set.
   */
  senderName: z.string().max(TEXT_SENDER_MAX).nullable().default(null),
  /**
   * The month's text limit, in minor units of the business's currency (ADR 0672), a human
   * admin's: a text that would take the month's spend past it is `over_limit`. 0, the default,
   * sends no texts.
   */
  textLimitMinor: z.number().int().min(0).max(100_000_000).default(0),
  /**
   * What one segment costs, in minor units, as the admin read it off the provider's price list:
   * the estimate the limit is counted with until the provider reports. No text goes until it is
   * set.
   */
  textSegmentPriceMinor: z.number().int().min(1).max(100_000).nullable().default(null),
  /**
   * The countries texts may go to (ISO 3166 codes the host knows the numbers of), the business's
   * own first: a number without its country code is read as the first one's (ADR 0673). None,
   * the default, sends no texts.
   */
  textCountries: z.array(z.enum(TEXT_COUNTRY_CODES)).max(TEXT_COUNTRY_CODES.length).default([]),
});

export type RoutineMailSettings = z.infer<typeof routineMailSettingsSchema>;

const DEFAULT_SETTINGS: RoutineMailSettings = {
  packs: {},
  kinds: {},
  siteOrigin: null,
  bookingPage: null,
  replyTo: null,
  orgDailyCap: ROUTINE_ORG_DAILY_CAP,
  retentionMonths: ROUTINE_LOG_MONTHS,
  receiptDailyCap: ROUTINE_RECEIPT_DAILY_CAP,
  channels: {},
  textOnlyWithoutApp: true,
  quietHours: DEFAULT_QUIET_HOURS,
  quietZone: null,
  senderName: null,
  textLimitMinor: 0,
  textSegmentPriceMinor: null,
  textCountries: [],
};

export async function loadRoutineMailSettings(db: Db): Promise<RoutineMailSettings> {
  const row = await db
    .selectFrom("core_settings")
    .select("value")
    .where("key", "=", ROUTINE_MAIL_SETTING)
    .executeTakeFirst();
  try {
    const parsed = routineMailSettingsSchema.safeParse(row ? jsonColumnOf(db, row.value) : {});
    return parsed.success ? parsed.data : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

/**
 * The admins' notice that an extension's routine email is available and off (D1): written when
 * the extension is installed or upgraded while it is not turned on. Once per extension.
 */
export async function routineMailAvailableNotice(
  db: Db,
  extensionId: string,
  label: string,
  now: string,
) {
  const settings = await loadRoutineMailSettings(db);
  if (settings.packs[extensionId] === true) return [];
  const plan = await notifyStatements(
    db,
    {
      to: [{ role: "admin" }],
      type: "system.message",
      title: `Routine email for ${label} is available, and off`,
      body:
        `${label} can send its ${inProductWords("{term:customers}")}' fixed emails (confirmations, changes, cancellations, ` +
        "reminders) without approval once a human admin turns it on in Settings → " +
        "Messages. Until then each one waits for approval, as before.",
      dedupeKey: `routine-mail.available:${extensionId}`,
      source: { actor: "system" },
    },
    now,
  );
  return plan.statements;
}

/** An https origin with no path, credentials or port games, or null. */
export function siteOriginOf(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    if (url.pathname !== "/" || url.search || url.hash) return null;
    return url.origin;
  } catch {
    return null;
  }
}

/**
 * A page on the business's own site as a path (`/book`), or null: typed as the path, or as the
 * page's whole address on that site.
 */
export function bookingPageOf(value: string, siteOrigin: string | null): string | null {
  const typed = value.trim();
  const path =
    siteOrigin && typed.toLowerCase().startsWith(`${siteOrigin}/`)
      ? typed.slice(siteOrigin.length)
      : typed;
  return path.length <= 100 && /^\/[a-z0-9][a-z0-9/_-]*$/i.test(path) ? path : null;
}

/** The booking page's address as a text says it (`gym.example/book`), or null when not set up. */
export function bookingLinkOf(
  settings: Pick<RoutineMailSettings, "siteOrigin" | "bookingPage">,
): string | null {
  const site = siteOriginOf(settings.siteOrigin);
  return site && settings.bookingPage ? `${new URL(site).host}${settings.bookingPage}` : null;
}

/** A reply address routine email may carry: one plain address, lowercase, or null. */
export function replyToOf(value: string | null | undefined): string | null {
  if (!value) return null;
  const address = value.trim().toLowerCase();
  if (address.length > 254) return null;
  return /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(address)
    ? address
    : null;
}

/** A link a routine email may carry: https, on the site, no credentials; else null. */
export function siteLink(value: unknown, siteOrigin: string | null): string | null {
  if (!siteOrigin || typeof value !== "string" || value.length > 500) return null;
  try {
    const url = new URL(value);
    if (url.origin !== siteOrigin || url.username || url.password) return null;
    // biome-ignore lint/suspicious/noControlCharactersInRegex: matching them is the point.
    if (/[\s<>"\u0000-\u001f]/.test(value)) return null;
    return url.toString();
  } catch {
    return null;
  }
}
