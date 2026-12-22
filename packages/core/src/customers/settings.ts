// Who may sign up as a customer (stage 22, ADR 0402): a product setting, `open`, `buyers` (ADR
// 0458) or `invite_only`, and anyone starting a subscription on top of it (ADR 0459). The default
// is `invite_only` with nothing on top. Only a human admin changes them (customer.settings.update).
import { type CoreDatabase, jsonColumnOf } from "@composable-os/db";
import type { Kysely } from "kysely";
import { z } from "zod";

export const CUSTOMER_SIGNUP_SETTING = "customer_signup";

/**
 * - `open`: anyone who verifies an address gets an account.
 * - `buyers` (ADR 0458): an address staff invited, one that has an account, or the buyer's
 *   address of an order a verified payment was applied to (`paid > 0`).
 * - `invite_only`: a code goes only to an address staff invited or one that has an account.
 */
export const CUSTOMER_SIGNUP_MODES = ["open", "buyers", "invite_only"] as const;
export type CustomerSignupMode = (typeof CUSTOMER_SIGNUP_MODES)[number];
export const customerSignupModeSchema = z.enum(CUSTOMER_SIGNUP_MODES);

export const DEFAULT_CUSTOMER_SIGNUP: CustomerSignupMode = "invite_only";

/** The sign-up mode. A missing or unreadable setting is `invite_only`, never `open`. */
export async function loadCustomerSignup(db: Kysely<CoreDatabase>): Promise<CustomerSignupMode> {
  const row = await db
    .selectFrom("core_settings")
    .select("value")
    .where("key", "=", CUSTOMER_SIGNUP_SETTING)
    .executeTakeFirst();
  if (!row) return DEFAULT_CUSTOMER_SIGNUP;
  try {
    const parsed = customerSignupModeSchema.safeParse(jsonColumnOf(db, row.value));
    return parsed.success ? parsed.data : DEFAULT_CUSTOMER_SIGNUP;
  } catch {
    return DEFAULT_CUSTOMER_SIGNUP;
  }
}

// --- Anyone starting a subscription (ADR 0459) ---------------------------------------------------

/**
 * On top of the sign-up mode: an address with no account may get a code while the host has a plan
 * on sale to the public (ADR 0459), so a new visitor confirms their address and then starts the
 * subscription signed in, with the plan's free trial. While a plan is on sale this lets anyone
 * make a customer account. Default off. Only a human admin changes it (customer.settings.update).
 */
export const CUSTOMER_SIGNUP_SUBSCRIBERS_SETTING = "customer_signup_subscribers";
export const DEFAULT_CUSTOMER_SIGNUP_SUBSCRIBERS = false;

/** Whether it is on. A missing or unreadable setting is off. */
export async function loadCustomerSignupSubscribers(db: Kysely<CoreDatabase>): Promise<boolean> {
  const row = await db
    .selectFrom("core_settings")
    .select("value")
    .where("key", "=", CUSTOMER_SIGNUP_SUBSCRIBERS_SETTING)
    .executeTakeFirst();
  if (!row) return DEFAULT_CUSTOMER_SIGNUP_SUBSCRIBERS;
  try {
    return jsonColumnOf(db, row.value) === true;
  } catch {
    return DEFAULT_CUSTOMER_SIGNUP_SUBSCRIBERS;
  }
}

// --- Names in customers' calendar feeds (stage 62, decision 10) ----------------------------------

/**
 * Whether an event in a customer's calendar feed carries the name of what was booked ("Strength").
 * Off, every event is "Booking at <business>": for a business whose service names are sensitive
 * on a shared family calendar. Default on. Only a human admin changes it
 * (customer.settings.update).
 */
export const CUSTOMER_CALENDAR_NAMES_SETTING = "customer_calendar_names";
export const DEFAULT_CUSTOMER_CALENDAR_NAMES = true;

/** Whether names show. A missing or unreadable setting is on; only a stored `false` turns it off. */
export async function loadCustomerCalendarNames(db: Kysely<CoreDatabase>): Promise<boolean> {
  const row = await db
    .selectFrom("core_settings")
    .select("value")
    .where("key", "=", CUSTOMER_CALENDAR_NAMES_SETTING)
    .executeTakeFirst();
  if (!row) return DEFAULT_CUSTOMER_CALENDAR_NAMES;
  try {
    return jsonColumnOf(db, row.value) !== false;
  } catch {
    return DEFAULT_CUSTOMER_CALENDAR_NAMES;
  }
}

// --- When an erase request is due --------------------------------------------------------------

/** How many days staff have to action an erase request (me.deleteAccount). Default 30. */
export const CUSTOMER_ERASE_DUE_SETTING = "customer_erase_due_days";
export const DEFAULT_ERASE_DUE_DAYS = 30;
export const eraseDueDaysSchema = z.number().int().min(1).max(365);

/** The days an erase request has before it is due. A missing or unreadable setting is 30. */
export async function loadEraseDueDays(db: Kysely<CoreDatabase>): Promise<number> {
  const row = await db
    .selectFrom("core_settings")
    .select("value")
    .where("key", "=", CUSTOMER_ERASE_DUE_SETTING)
    .executeTakeFirst();
  if (!row) return DEFAULT_ERASE_DUE_DAYS;
  try {
    const parsed = eraseDueDaysSchema.safeParse(jsonColumnOf(db, row.value));
    return parsed.success ? parsed.data : DEFAULT_ERASE_DUE_DAYS;
  } catch {
    return DEFAULT_ERASE_DUE_DAYS;
  }
}

// --- Which connection customer mail goes out from (stage 23) ------------------------------------

/**
 * The org email-send connection sign-in codes and other customer mail go out from, chosen by a
 * human admin (customer.settings.update). The host sends through it as itself (the system
 * user), never as a staff member. Unset: customer sign-in says it is not set up.
 */
export const CUSTOMER_EMAIL_CONNECTION_SETTING = "customer_email_connection";

/** The connection id, or null while none is chosen. */
export async function loadCustomerEmailConnection(
  db: Kysely<CoreDatabase>,
): Promise<string | null> {
  const row = await db
    .selectFrom("core_settings")
    .select("value")
    .where("key", "=", CUSTOMER_EMAIL_CONNECTION_SETTING)
    .executeTakeFirst();
  if (!row) return null;
  try {
    const value = jsonColumnOf(db, row.value) as unknown;
    return typeof value === "string" && value ? value : null;
  } catch {
    return null;
  }
}

// --- How far ahead "Needs your attention" looks (stage 48, ADR 0711) ----------------------------

/**
 * `account.attentionDays`: how many days ahead `me.attention` lists a pass about to expire and a
 * free trial about to end. Default 7, 1 to 30. Only a human admin changes it
 * (customer.settings.update).
 */
export const ACCOUNT_ATTENTION_DAYS_SETTING = "account_attention_days";
export const DEFAULT_ATTENTION_DAYS = 7;
export const attentionDaysSchema = z.number().int().min(1).max(30);

/** The days ahead attention looks. A missing or unreadable setting is 7. */
export async function loadAttentionDays(db: Kysely<CoreDatabase>): Promise<number> {
  const row = await db
    .selectFrom("core_settings")
    .select("value")
    .where("key", "=", ACCOUNT_ATTENTION_DAYS_SETTING)
    .executeTakeFirst();
  if (!row) return DEFAULT_ATTENTION_DAYS;
  try {
    const parsed = attentionDaysSchema.safeParse(jsonColumnOf(db, row.value));
    return parsed.success ? parsed.data : DEFAULT_ATTENTION_DAYS;
  } catch {
    return DEFAULT_ATTENTION_DAYS;
  }
}
