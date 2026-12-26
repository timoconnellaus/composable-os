// settings.* operations: the org's general settings (Settings → General and the setup wizard):
// the base currency (ADR 0101: every currency field without its own currency displays in it;
// changing it relabels amounts, it never converts them), and since stage 8 the organisation's
// name, logo and timezone (ADR 0167), and since stage 7b the assistant's name (ADR 0200). Which
// models run is not here: that is the model registry (ai.settings, Settings → AI). The main
// location follows the organisation's zone and name (stage 64, ADR 0910).

import { z } from "zod";
import { isCountryCode } from "../fields/places.ts";
import { helpLineOf } from "../help-lines.ts";
import { defineOperation } from "../operation.ts";
import { currentProduct } from "../product.ts";
import { rowUserId } from "../users.ts";
import { followOrganisation } from "./location.ts";

export { COMMON_CURRENCIES } from "../currencies.ts";

import {
  ASSISTANT_NAME_SETTING,
  BASE_CURRENCY_SETTING,
  type GeneralSettings,
  isTimezone,
  loadGeneralSettings,
  loadMemberAppMode,
  loadTimezone,
  MEMBER_APP_SETTING,
  ORG_COUNTRY_SETTING,
  ORG_LOGO_SETTING,
  ORG_NAME_SETTING,
  ORG_TIMEZONE_SETTING,
} from "../settings.ts";

/** Logos are stored inline (a data: URL), so keep them small. */
export const MAX_LOGO_LENGTH = 200_000;

const generalSettings = z.object({
  baseCurrency: z
    .string()
    .regex(/^[A-Z]{3}$/)
    .describe("ISO 4217 code of the deployment's one currency, e.g. USD, EUR, AUD"),
  orgName: z.string().trim().max(120).nullable().describe("The organisation's name"),
  logo: z
    .string()
    .max(MAX_LOGO_LENGTH)
    .regex(/^data:image\/(png|jpeg|gif|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/)
    .nullable()
    .describe("A small logo image as a data: URL (PNG, JPEG, GIF, WebP or SVG), or null"),
  timezone: z
    .string()
    .max(64)
    .refine(isTimezone, "Unknown IANA timezone")
    .describe("IANA timezone the organisation works in, e.g. Europe/London"),
  country: z
    .string()
    .refine(isCountryCode, "Not a country: use its two-letter ISO code, such as AU")
    .nullable()
    .describe(
      "The country the business is in, as its ISO 3166-1 alpha-2 code (e.g. AU), or null. A new " +
        "record's country fields (an event's country for tax) start with it.",
    ),
  assistantName: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .refine((name) => !/claude/i.test(name), "The assistant is not called Claude")
    .describe('The in-app assistant\'s display name, shown in the UI (default "Assistant")'),
  memberApp: z
    .enum(["light", "dark"])
    .nullable()
    .describe(
      "Whether the phone app the business's customers use is light or dark, or null: never chosen, " +
        "so the app keeps the look it was built with",
    ),
});

export const settingsGet = defineOperation({
  name: "settings.get",
  description:
    "Get the org's general settings: the base currency every currency field (deal values, " +
    "budgets) is shown in, the organisation's name, logo, timezone and country, the assistant's name and whether the customers' app is light or dark. Read-only.",
  input: z.object({}),
  output: generalSettings,
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(_input, ctx) {
    return loadGeneralSettings(ctx.db);
  },
});

const SETTING_KEYS: Record<keyof GeneralSettings, string> = {
  baseCurrency: BASE_CURRENCY_SETTING,
  orgName: ORG_NAME_SETTING,
  logo: ORG_LOGO_SETTING,
  timezone: ORG_TIMEZONE_SETTING,
  country: ORG_COUNTRY_SETTING,
  assistantName: ASSISTANT_NAME_SETTING,
  memberApp: MEMBER_APP_SETTING,
};

export const settingsUpdate = defineOperation({
  name: "settings.update",
  description:
    "Change the org's general settings (admins). baseCurrency is the ISO 4217 code currency " +
    "fields display in; changing it relabels amounts and does not convert them. orgName, logo " +
    "(a data: URL), timezone and country describe the organisation; assistantName renames the in-app " +
    "assistant. memberApp makes the customers' phone app light or dark: a phone shows it from the " +
    "second time it opens the app after the change. AI models are chosen in Settings → AI, not here.",
  // Unknown keys are stripped, not rejected: older clients that still send the removed aiMode
  // (ADR 0167's amendment) keep working, and it is ignored.
  input: generalSettings.partial(),
  output: generalSettings,
  permission: "settings:manage",
  risk: "write",
  async handler(input, ctx) {
    const before = await loadGeneralSettings(ctx.db);
    const after: Record<string, unknown> = { ...before };
    for (const key of Object.keys(SETTING_KEYS) as (keyof GeneralSettings)[]) {
      const raw = input[key];
      if (raw === undefined) continue;
      const normalised = key === "orgName" && typeof raw === "string" && !raw.trim() ? null : raw;
      after[key] = normalised;
      const value = JSON.stringify(normalised);
      ctx.write(
        ctx.db
          .insertInto("core_settings")
          .values({
            key: SETTING_KEYS[key],
            value,
            updated_at: ctx.now,
            updated_by: rowUserId(ctx.user),
          })
          .onConflict((oc) =>
            oc
              .column("key")
              .doUpdateSet({ value, updated_at: ctx.now, updated_by: rowUserId(ctx.user) }),
          ),
      );
    }
    // The main location's zone is the organisation's, and its name the organisation's while it
    // was not renamed apart (stage 64, ADR 0910).
    await followOrganisation(ctx, before, after as unknown as GeneralSettings);
    // A logo is long and says nothing in a diff.
    const audit = (s: Record<string, unknown>) => ({
      ...s,
      logo: typeof s.logo === "string" ? `(image, ${s.logo.length} characters)` : null,
    });
    ctx.recordChange({
      object: "settings",
      id: "general",
      action: "update",
      before: audit({ ...before }),
      after: audit(after),
    });
    return after as unknown as GeneralSettings;
  },
});

/**
 * The organisation's time zone and nothing else (2026-12-22, ADR 0402 amended): what "today" is
 * for anyone the host serves. Open to every staff account (a pack role's too, PACK_ROLE_CORE_READS)
 * and to customers, so a member's screen, a coach's and a pack's tool called by either count the
 * gym's day as staff do. An enrolled screen's tool calls as the extension (ADR 0781), so it reads
 * this too; the screen itself has its zone from `screen.current`. No other setting is read here.
 */
export const settingsTimezone = defineOperation({
  name: "settings.timezone",
  description:
    "Get the organisation's time zone (IANA, e.g. Australia/Sydney), the zone its days and " +
    "weeks are counted in, and whether one was chosen: an organisation that never chose one " +
    "counts in UTC. Nothing else from the settings. Read-only.",
  input: z.object({}).strict(),
  output: z.object({
    timezone: z.string().describe("The organisation's IANA time zone; UTC when none was chosen"),
    chosen: z.boolean().describe("Whether the organisation chose its time zone"),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer"],
  // Reads one row of core_settings, which the visibility seam does not cover (ADR 0413).
  hostInternal: true,
  mcp: { idempotent: true },
  async handler(_input, ctx) {
    return loadTimezone(ctx.db);
  },
});

/**
 * Whether the customers' phone app is light or dark, and nothing else (stage 141, ADR 2011): the app
 * asks once its person has signed in and wears it from the next time it opens. `offered` is whether
 * this kind of business has such an app: its product's setup chooses a look for it. Settings →
 * General shows the choice then.
 */
export const settingsMemberApp = defineOperation({
  name: "settings.memberApp",
  description:
    "Get whether the phone app the business's customers use is light or dark. mode is null when " +
    "nobody chose, and the app then keeps the look it was built with. offered says whether this " +
    "kind of business has such an app. Nothing else from the settings. Read-only.",
  input: z.object({}).strict(),
  output: z.object({
    mode: z.enum(["light", "dark"]).nullable().describe("The look chosen; null when none was"),
    offered: z.boolean().describe("Whether this kind of business has an app for its customers"),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer"],
  // Reads one row of core_settings, which the visibility seam does not cover (ADR 0413).
  hostInternal: true,
  mcp: { idempotent: true },
  async handler(_input, ctx) {
    const offered = (currentProduct()?.setup ?? []).some(
      (entry) =>
        "settings" in entry &&
        entry.settings.pack === "core" &&
        Object.hasOwn(entry.settings.values, "memberApp"),
    );
    return { mode: await loadMemberAppMode(ctx.db), offered };
  },
});

/**
 * Who to ring now when somebody is not OK (ADR 2362): the crisis line of the business's country,
 * for a screen to show beside a question about how somebody is. The same for every caller; nothing
 * is said, kept or told to anyone about who asked.
 */
export const settingsHelpLine = defineOperation({
  name: "settings.helpLine",
  description:
    "The free crisis line for the country the business is in: its name, number, website and the " +
    "country's emergency number; a directory of every country's lines when there is none here or " +
    "no country is set. For a screen to show to somebody who may not be OK. Read-only.",
  input: z.object({}).strict(),
  output: z.object({
    country: z.string().nullable().describe("ISO 3166-1 alpha-2; null for the directory"),
    name: z.string(),
    phone: z.string().nullable().describe("As people read it; null when there is no one number"),
    dial: z.string().nullable().describe("The digits to dial"),
    emergency: z.string().nullable().describe("The country's emergency number"),
    url: z.string(),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer"],
  // Reads core_settings alone, which the visibility seam does not cover (ADR 0413).
  hostInternal: true,
  mcp: { idempotent: true },
  async handler(_input, ctx) {
    return helpLineOf((await loadGeneralSettings(ctx.db)).country);
  },
});

export const settingsOperations = [
  settingsGet,
  settingsUpdate,
  settingsTimezone,
  settingsMemberApp,
  settingsHelpLine,
] as const;
