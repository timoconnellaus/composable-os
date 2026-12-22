// Finding an address as it is typed (ADR 1690). One lookup for every address field: the host asks
// a provider for suggestions (`suggest`) and, once a person picks one, for its parts (`pick`).
//
// The provider is Google Places (New): Autocomplete, then Place Details with a field mask of
// `addressComponents` alone, under one session token per address. The adapter builds it from
// GOOGLE_MAPS_API_KEY, an env-only secret: the key stays in this closure, goes to Google in a
// header, and never reaches an operation's input or output, the database, the audit log or a
// browser. A host with no key has no lookup, and every address is typed by hand.
//
// What Google is sent: the text typed, the session token (a random id the field made), a country
// to look in and a language. Never who is typing, their address on the network, or the business.
// Nothing here logs the text typed or what came back.
//
// A provider never throws: `null` means it could not be asked or answered oddly, and the field
// carries on by hand.
import { countryCodeOf, regionCodeOf } from "../fields/places.ts";
import type { RateLimitBinding } from "../rate-limit.ts";

/** An address in the one shape every address field reads and writes. */
export interface AddressParts {
  line1: string | null;
  line2: string | null;
  city: string | null;
  /** The region's code where the host has the country's list (`NSW`), else its name. */
  region: string | null;
  postalCode: string | null;
  /** ISO 3166-1 alpha-2 (`AU`). */
  country: string | null;
}

/** One suggestion: the provider's id for it and the two lines a person reads. */
export interface AddressSuggestion {
  id: string;
  /** "12 Smith Street". */
  main: string;
  /** "Richmond VIC, Australia". */
  detail: string;
}

export interface AddressQuery {
  input: string;
  /** The session's token: one per address, made by the field. */
  session: string;
  /** Countries to look in (ISO codes); none looks everywhere. */
  countries: readonly string[];
  /** BCP-47, for the words of a suggestion. */
  language?: string | undefined;
}

export interface AddressProvider {
  /** Whose suggestions these are, to say so beside them: "Google Maps", or null for the fake. */
  readonly attribution: string | null;
  /** Up to five suggestions, or null when the provider could not answer. */
  suggest(query: AddressQuery): Promise<AddressSuggestion[] | null>;
  /** The parts of a suggestion picked, or null when the provider could not answer. */
  pick(id: string, session: string, language?: string): Promise<AddressParts | null>;
}

/** The host's address lookup, as the adapter gives it to the `address.*` operations. */
export interface AddressLookup {
  provider: AddressProvider;
  /**
   * The per-caller limit (ADDRESS_LOOKUP_RATE_LIMIT). A provider that costs money is never asked
   * without one: where the binding is missing the lookup is off (unlike the flood limits, which
   * let calls through, ADR 0091).
   */
  limit?: RateLimitBinding | undefined;
  /** Whether a missing `limit` turns the lookup off: true for Google, false for the fake. */
  costs: boolean;
  /** How many lookups a business may make in a day (ADDRESS_LOOKUP_DAILY_LIMIT). */
  dailyLimit: number;
}

/** A day's lookups for one business unless the host's settings say otherwise. */
export const DEFAULT_ADDRESS_DAILY_LIMIT = 300;
/** The share of the day's lookups that callers from outside the org may use. */
export const PUBLIC_ADDRESS_SHARE = 0.5;

/** The day's limit from ADDRESS_LOOKUP_DAILY_LIMIT: a whole number of at least 0, else the default. */
export function addressDailyLimit(value: string | undefined): number {
  const n = Number(value?.trim() || Number.NaN);
  return Number.isInteger(n) && n >= 0 ? Math.min(n, 1_000_000) : DEFAULT_ADDRESS_DAILY_LIMIT;
}

export const GOOGLE_AUTOCOMPLETE_URL = "https://places.googleapis.com/v1/places:autocomplete";
export const GOOGLE_PLACE_URL = "https://places.googleapis.com/v1/places/";
/** Only what the field shows: Google answers with nothing else. */
const SUGGEST_MASK =
  "suggestions.placePrediction.placeId,suggestions.placePrediction.structuredFormat.mainText.text," +
  "suggestions.placePrediction.structuredFormat.secondaryText.text,suggestions.placePrediction.text.text";
/** The parts alone: Place Details Essentials, the lowest price that has them. No coordinates. */
const PICK_MASK = "addressComponents";
/** Places a person lives or works at, not shops, suburbs or countries (place types, Table B). */
const ADDRESS_TYPES = ["street_address", "premise", "subpremise", "route"];
const TIMEOUT_MS = 4000;

/** A session token or a place id: URL-safe, so it is sent as it is and nothing else can ride in it. */
export const ADDRESS_TOKEN = /^[A-Za-z0-9_-]{8,300}$/;

interface GoogleComponent {
  longText?: unknown;
  shortText?: unknown;
  types?: unknown;
}

const text = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value.trim().slice(0, 200) : null;

/** An address's parts from Place Details' `addressComponents`. Exported for its test. */
export function partsFromGoogle(components: unknown): AddressParts | null {
  if (!Array.isArray(components)) return null;
  // No prototype: a type Google names is only ever a key here, never `constructor`.
  const long: Record<string, string> = Object.create(null);
  const short: Record<string, string> = Object.create(null);
  for (const component of components as GoogleComponent[]) {
    if (!component || typeof component !== "object" || !Array.isArray(component.types)) continue;
    const l = text(component.longText);
    const s = text(component.shortText) ?? l;
    for (const type of component.types) {
      if (typeof type !== "string") continue;
      if (l && long[type] === undefined) long[type] = l;
      if (s && short[type] === undefined) short[type] = s;
    }
  }
  const country = short.country ? countryCodeOf(short.country) : null;
  const street = [long.street_number, long.route].filter(Boolean).join(" ");
  const state = short.administrative_area_level_1 ?? null;
  const parts: AddressParts = {
    line1: street || long.premise || null,
    line2: long.subpremise ?? (street && long.premise ? long.premise : null),
    city:
      long.locality ??
      long.postal_town ??
      long.sublocality_level_1 ??
      long.administrative_area_level_2 ??
      null,
    region: state
      ? (regionCodeOf(country, state) ?? long.administrative_area_level_1 ?? state)
      : null,
    postalCode: long.postal_code ?? null,
    country,
  };
  return Object.values(parts).some(Boolean) ? parts : null;
}

/**
 * Google Places (New) with `key` (GOOGLE_MAPS_API_KEY). `fetcher` is the host's own fetch; a test
 * passes a stand-in for Google.
 */
export function googleAddressProvider(key: string, fetcher: typeof fetch = fetch): AddressProvider {
  return {
    attribution: "Google Maps",
    async suggest({ input, session, countries, language }) {
      try {
        const response = await fetcher(GOOGLE_AUTOCOMPLETE_URL, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-goog-api-key": key,
            "x-goog-fieldmask": SUGGEST_MASK,
          },
          body: JSON.stringify({
            input,
            sessionToken: session,
            includedPrimaryTypes: ADDRESS_TYPES,
            ...(countries.length
              ? { includedRegionCodes: countries.slice(0, 15).map((c) => c.toLowerCase()) }
              : {}),
            ...(language ? { languageCode: language } : {}),
          }),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (!response.ok) return null;
        const answer = (await response.json()) as { suggestions?: unknown };
        if (answer.suggestions !== undefined && !Array.isArray(answer.suggestions)) return null;
        const out: AddressSuggestion[] = [];
        for (const suggestion of (answer.suggestions ?? []) as {
          placePrediction?: {
            placeId?: unknown;
            text?: { text?: unknown };
            structuredFormat?: {
              mainText?: { text?: unknown };
              secondaryText?: { text?: unknown };
            };
          };
        }[]) {
          const place = suggestion?.placePrediction;
          const id = text(place?.placeId);
          const main = text(place?.structuredFormat?.mainText?.text) ?? text(place?.text?.text);
          if (!id || !main || !ADDRESS_TOKEN.test(id)) continue;
          out.push({ id, main, detail: text(place?.structuredFormat?.secondaryText?.text) ?? "" });
          if (out.length === 5) break;
        }
        return out;
      } catch {
        return null;
      }
    },
    async pick(id, session, language) {
      if (!ADDRESS_TOKEN.test(id) || !ADDRESS_TOKEN.test(session)) return null;
      try {
        const url = new URL(encodeURIComponent(id), GOOGLE_PLACE_URL);
        url.searchParams.set("sessionToken", session);
        if (language) url.searchParams.set("languageCode", language);
        const response = await fetcher(url, {
          headers: { "x-goog-api-key": key, "x-goog-fieldmask": PICK_MASK },
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (!response.ok) return null;
        const answer = (await response.json()) as { addressComponents?: unknown };
        return partsFromGoogle(answer.addressComponents);
      } catch {
        return null;
      }
    },
  };
}

/** The fake provider's addresses: made up, in three countries. */
export const FAKE_ADDRESSES: readonly (AddressParts & { id: string })[] = Object.freeze([
  {
    id: "fake-12-smith-street",
    line1: "12 Smith Street",
    line2: null,
    city: "Richmond",
    region: "VIC",
    postalCode: "3121",
    country: "AU",
  },
  {
    id: "fake-5-12-smith-road",
    line1: "12 Smith Road",
    line2: "Unit 5",
    city: "Parramatta",
    region: "NSW",
    postalCode: "2150",
    country: "AU",
  },
  {
    id: "fake-40-harbour-view",
    line1: "40 Harbour View Road",
    line2: null,
    city: "Wellington",
    region: "WGN",
    postalCode: "6011",
    country: "NZ",
  },
  {
    id: "fake-221b-baker-street",
    line1: "221B Baker Street",
    line2: null,
    city: "London",
    region: null,
    postalCode: "NW1 6XE",
    country: "GB",
  },
]);

/**
 * The fake provider, for tests and local development (ADDRESS_LOOKUP_FAKE): a few made-up
 * addresses matched on every word typed, and no call to anyone. Typing "down" stands in for a
 * provider that cannot answer.
 */
export function fakeAddressProvider(): AddressProvider {
  return {
    attribution: null,
    async suggest({ input, countries }) {
      const words = input
        .toLowerCase()
        .split(/[\s,]+/)
        .filter(Boolean);
      if (words.includes("down")) return null;
      return FAKE_ADDRESSES.filter((a) => {
        if (countries.length && !countries.includes(a.country ?? "")) return false;
        const all = `${a.line2 ?? ""} ${a.line1} ${a.city} ${a.postalCode}`.toLowerCase();
        return words.every((word) => all.includes(word));
      }).map((a) => ({
        id: a.id,
        main: [a.line2, a.line1].filter(Boolean).join(", "),
        detail: [a.city, a.region, a.country].filter(Boolean).join(" "),
      }));
    },
    async pick(id) {
      const found = FAKE_ADDRESSES.find((a) => a.id === id);
      if (!found) return null;
      const { id: _id, ...parts } = found;
      return parts;
    },
  };
}
