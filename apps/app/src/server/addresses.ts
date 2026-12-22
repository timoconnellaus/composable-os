// The host's address lookup (ADR 1690), built from the environment for the `address.*`
// operations: Google Places with the host's key, the fake provider in local development and
// tests, else none (every address is then typed by hand).
import {
  type AddressLookup,
  addressDailyLimit,
  fakeAddressProvider,
  googleAddressProvider,
  type RateLimitBinding,
} from "@composable-os/core";

export interface AddressEnv {
  /**
   * The host's Google Maps Platform key, restricted to Places API (New). A secret: set in the
   * host's environment only, never in the repository, a client app or a browser.
   */
  GOOGLE_MAPS_API_KEY?: string;
  /** "true": the fake provider, for local development and tests only (never in a deployment). */
  ADDRESS_LOOKUP_FAKE?: string;
  /** Lookups a business may make in a day; 500 when unset, 0 turns the lookup off. */
  ADDRESS_LOOKUP_DAILY_LIMIT?: string;
  /** Lookups per caller a minute. Google is never asked without it. */
  ADDRESS_LOOKUP_RATE_LIMIT?: RateLimitBinding;
}

/** `{ addresses }` for an operations context, or nothing on a host with no lookup. */
export function addressLookupEntry(env: object): { addresses?: AddressLookup } {
  const { GOOGLE_MAPS_API_KEY, ADDRESS_LOOKUP_FAKE, ADDRESS_LOOKUP_DAILY_LIMIT, ...rest } =
    env as AddressEnv;
  const dailyLimit = addressDailyLimit(ADDRESS_LOOKUP_DAILY_LIMIT);
  const limit = rest.ADDRESS_LOOKUP_RATE_LIMIT;
  if (ADDRESS_LOOKUP_FAKE === "true") {
    return { addresses: { provider: fakeAddressProvider(), limit, costs: false, dailyLimit } };
  }
  const key = GOOGLE_MAPS_API_KEY?.trim();
  if (!key) return {};
  return { addresses: { provider: googleAddressProvider(key), limit, costs: true, dailyLimit } };
}
