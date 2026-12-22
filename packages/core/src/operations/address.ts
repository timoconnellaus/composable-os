// address.* operations (ADR 1690): the one lookup behind every address field.
//
//   address.suggest   staff, customers and the public   addresses that match what is typed
//   address.pick      staff, customers and the public   the parts of the one picked
//
// Both ask the host's provider (addresses/lookup.ts: Google Places, or the fake). Neither ever
// refuses for a reason the person typing can do nothing about: with no key, over a limit or with
// the provider down the answer is an empty list and a `status`, and the field carries on by hand.
//
// Each call that reaches the provider costs money, and one of them is open to the public, so
// three counts stand before it, the tightest first:
//
// - Per caller: ADDRESS_LOOKUP_RATE_LIMIT, 30 a minute for a staff account, a customer account or
//   a visitor's client address (a keyed hash, never the address). With Google as the provider a
//   missing binding turns the lookup off: it never lets calls through.
// - Per business and day, for callers from outside the org: half the day's limit, so a public
//   page cannot use up what the staff need.
// - Per business and day, for everyone: ADDRESS_LOOKUP_DAILY_LIMIT (500 unless set), counted in
//   the business's own database (`core_address_lookup_day`), so it holds across restarts and
//   processes. The admins are told once on the day it is reached.
//
// The pipeline's own flood count per client address (ADR 0940) stands in front of all three.
// What is typed is never written down: not in the audit log (`redact`), a log line or the count.
import { sql } from "kysely";
import { z } from "zod";
import { ADDRESS_TOKEN, type AddressLookup, PUBLIC_ADDRESS_SHARE } from "../addresses/lookup.ts";
import { isCountryCode } from "../fields/places.ts";
import { notifyStatements } from "../notifications/send.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";

/** Why there are no suggestions. Only `ok` is the provider's own answer. */
const statusSchema = z
  .enum(["ok", "off", "limited", "unavailable"])
  .describe(
    "ok: the provider answered. off: this host has no address lookup. limited: too many lookups " +
      "for now. unavailable: the provider could not answer. For all but ok, type the address.",
  );

const sessionSchema = z
  .string()
  .regex(ADDRESS_TOKEN)
  .max(64)
  .describe(
    "A random id for this one address (a version 4 UUID), made where it is typed: the same for " +
      "every suggest call and the pick that ends them, and a new one for the next address.",
  );

const countrySchema = z
  .string()
  .length(2)
  .transform((c) => c.toUpperCase())
  .refine(isCountryCode, "Not a country code");

const languageSchema = z
  .string()
  .regex(/^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8}){0,2}$/)
  .optional()
  .describe("The language for a suggestion's words (BCP-47): en-AU");

export const addressPartsSchema = z.object({
  line1: z.string().nullable(),
  line2: z.string().nullable(),
  city: z.string().nullable(),
  region: z
    .string()
    .nullable()
    .describe("The region's code where the host has the country's list (NSW), else its name"),
  postalCode: z.string().nullable(),
  country: z.string().nullable().describe("ISO 3166-1 alpha-2: AU"),
});

/** Who a lookup is counted as, or null when the caller cannot be told apart from anyone. */
function callerKey(ctx: HandlerContext): { key: string; outside: boolean } | null {
  const principal = ctx.principal;
  if (principal.kind === "staff") return { key: `staff:${principal.userId}`, outside: false };
  if (principal.kind === "customer") {
    return { key: `customer:${principal.customerId}`, outside: true };
  }
  if (principal.kind !== "public") return null;
  const address = ctx.clientAddress;
  // A client app that named no visitor: one bucket for all of its visitors, never unlimited.
  if (!address) return { key: "public:unknown", outside: true };
  return { key: `public:${address.shared ? "app" : "addr"}:${address.key}`, outside: true };
}

/** One more lookup today for `who` (`all` or `outside`): the day's count with it. */
async function countToday(ctx: HandlerContext, who: "all" | "outside"): Promise<number> {
  const day = ctx.now.slice(0, 10);
  const row = await sql<{ lookups: number | string }>`
    INSERT INTO core_address_lookup_day (day, who, lookups) VALUES (${day}, ${who}, 1)
    ON CONFLICT (day, who) DO UPDATE SET lookups = core_address_lookup_day.lookups + 1
    RETURNING lookups`.execute(ctx.db);
  const lookups = Number(row.rows[0]?.lookups ?? 1);
  // The first of a day clears the days nobody reads any more.
  if (lookups === 1 && who === "all") {
    const old = new Date(Date.parse(ctx.now) - 40 * 86_400_000).toISOString().slice(0, 10);
    await sql`DELETE FROM core_address_lookup_day WHERE day < ${old}`.execute(ctx.db);
  }
  return lookups;
}

async function tellAdminsOnce(ctx: HandlerContext, limit: number, outside = false) {
  try {
    const plan = await notifyStatements(
      ctx.db,
      {
        to: [{ role: "admin" }],
        type: "system.message",
        title: outside
          ? "Address suggestions are off for customers until tomorrow"
          : "Address suggestions are off until tomorrow",
        body: outside
          ? `${limit} address lookups were made from your public pages today, the limit for a ` +
            "day. Customers can still type an address in full, and your staff still get " +
            "suggestions. If this was not a busy day, a public page may be getting spam."
          : `${limit} address lookups were made today, the limit for a day. Addresses can still ` +
            "be typed in full. If this was not a busy day, a public page may be getting spam.",
        dedupeKey: `address.daily_limit${outside ? ".outside" : ""}:${ctx.now.slice(0, 10)}`,
        source: { actor: "system" },
      },
      ctx.now,
    );
    for (const statement of plan.statements) await ctx.db.executeQuery(statement.compile());
  } catch (error) {
    console.error("address limit notice not written", String((error as Error)?.message ?? error));
  }
}

/**
 * Whether this call may reach the provider: `ok`, or the status to answer with. Counts the call.
 * Exported for its test.
 */
export async function admitLookup(
  ctx: HandlerContext,
  lookup: AddressLookup | undefined,
): Promise<"ok" | "off" | "limited"> {
  if (!lookup || lookup.dailyLimit === 0) return "off";
  const caller = callerKey(ctx);
  if (!caller) return "off";
  if (!lookup.limit) {
    // No limiter to count with: a provider that costs money is not asked.
    if (lookup.costs) return "off";
  } else {
    let success = false;
    try {
      ({ success } = await lookup.limit.limit({ key: `address:${caller.key}` }));
    } catch {
      // A limiter that cannot count: a paid provider is not asked.
      if (lookup.costs) return "limited";
      success = true;
    }
    if (!success) return "limited";
  }
  try {
    if (caller.outside) {
      const share = Math.floor(lookup.dailyLimit * PUBLIC_ADDRESS_SHARE);
      const outside = await countToday(ctx, "outside");
      if (outside > share) {
        if (outside === share + 1) await tellAdminsOnce(ctx, share, true);
        return "limited";
      }
    }
    const today = await countToday(ctx, "all");
    if (today > lookup.dailyLimit) {
      if (today === lookup.dailyLimit + 1) await tellAdminsOnce(ctx, lookup.dailyLimit);
      return "limited";
    }
  } catch (error) {
    // The count could not be kept: a paid provider is not asked without it.
    console.error("address lookup not counted", String((error as Error)?.message ?? error));
    if (lookup.costs) return "limited";
  }
  return "ok";
}

export const addressSuggest = defineOperation({
  name: "address.suggest",
  description:
    "Addresses that match what a person has typed so far, for an address field: up to five, " +
    "each with an id to give address.pick. An empty list with a status other than ok means the " +
    "address is typed by hand (no lookup on this host, too many lookups for now, or the " +
    "provider could not answer); it is never an error. Suggestions are for showing while the " +
    "person types and are not to be kept. Read-only.",
  input: z.object({
    input: z.string().trim().min(3).max(200).describe("What is typed so far"),
    session: sessionSchema,
    countries: z
      .array(countrySchema)
      .max(5)
      .optional()
      .describe("Look only in these countries (ISO codes): the business's own, or a delivery's"),
    language: languageSchema,
  }),
  output: z.object({
    status: statusSchema,
    suggestions: z.array(
      z.object({
        id: z.string(),
        main: z.string().describe("12 Smith Street"),
        detail: z.string().describe("Richmond VIC, Australia"),
      }),
    ),
    attribution: z
      .string()
      .nullable()
      .describe("Whose suggestions these are, shown with the list as it is: Google Maps"),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer", "public"],
  // The flood count per client address; the tight counts are the handler's (above).
  publicLimit: { tier: "read" },
  hostInternal: true,
  // What a person typed is never kept in the audit log.
  redact: ["input"],
  auditSummary: (output) => ({ status: output.status, suggestions: output.suggestions.length }),
  // A person typing, not an assistant: an assistant writes the parts it was told.
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const lookup = ctx.addresses;
    const admitted = await admitLookup(ctx, lookup);
    if (admitted !== "ok" || !lookup) {
      return {
        status: admitted === "ok" ? ("off" as const) : admitted,
        suggestions: [],
        attribution: null,
      };
    }
    const suggestions = await lookup.provider.suggest({
      input: input.input,
      session: input.session,
      countries: input.countries ?? [],
      language: input.language,
    });
    if (!suggestions) {
      return { status: "unavailable" as const, suggestions: [], attribution: null };
    }
    return { status: "ok" as const, suggestions, attribution: lookup.provider.attribution };
  },
});

export const addressPick = defineOperation({
  name: "address.pick",
  description:
    "The parts of an address a person picked from address.suggest: its lines, city, region, " +
    "postcode and country, in the shape every address is stored in. Give the same session as " +
    "the suggest calls. A null address with a status other than ok means the parts are typed " +
    "by hand. Read-only: it saves nothing.",
  input: z.object({
    id: z.string().regex(ADDRESS_TOKEN).describe("A suggestion's id"),
    session: sessionSchema,
    language: languageSchema,
  }),
  output: z.object({
    status: statusSchema,
    address: addressPartsSchema.nullable(),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer", "public"],
  publicLimit: { tier: "read" },
  hostInternal: true,
  // Which address a person picked is theirs: not in the audit log.
  redact: ["id"],
  auditSummary: (output) => ({ status: output.status }),
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const lookup = ctx.addresses;
    const admitted = await admitLookup(ctx, lookup);
    if (admitted !== "ok" || !lookup) {
      return { status: admitted === "ok" ? ("off" as const) : admitted, address: null };
    }
    const address = await lookup.provider.pick(input.id, input.session, input.language);
    return address
      ? { status: "ok" as const, address }
      : { status: "unavailable" as const, address: null };
  },
});

export const addressOperations = [addressSuggest, addressPick] as const;
