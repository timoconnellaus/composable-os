// The host's rate limits, declared once and counted in the process (stage 68 step 9, ADR 1310
// decision 20; the limits are ADR 0091's and Code Mode's, their numbers unchanged from the two
// wrangler.jsonc lists they replace). One `web` process serves a fleet, so a count in it is the
// fleet's: exact, and no write per request. A restart forgets the counts, which costs nothing that
// matters: the limits stop floods and runaway agents, they are not quotas.
//
// Each limit is counted in the process that takes the calls it limits (`counted`): the request
// limits in `web`, AUTOMATION_RATE_LIMIT in `worker`. The runner's PUBLIC_CALLER_RATE_LIMIT and
// PUBLIC_CODE_SURGE_RATE_LIMIT share the app's names and are counted in `web`, where the runner's
// code runs when a request calls it. Under the role `all` (local development) one process counts
// them all. No limit is counted in two processes.
import type { RateLimitBinding } from "./rate-limit.ts";

/** Which process counts a limit. */
export type RateLimitProcess = "web" | "worker";

export interface RateLimitDeclaration {
  /** The binding's name, as the code reads it from `Env`. */
  name: string;
  /** Calls allowed per key in one period. */
  limit: number;
  /** The period in seconds (10 or 60, as before). */
  period: 10 | 60;
  counted: RateLimitProcess;
}

/** Every rate limit of the host. */
export const RATE_LIMITS: readonly RateLimitDeclaration[] = Object.freeze([
  { name: "MCP_RATE_LIMIT", limit: 120, period: 60, counted: "web" },
  { name: "MCP_WRITE_RATE_LIMIT", limit: 30, period: 60, counted: "web" },
  { name: "CODE_MODE_RATE_LIMIT", limit: 10, period: 60, counted: "web" },
  { name: "CUSTOMER_RATE_LIMIT", limit: 60, period: 60, counted: "web" },
  { name: "CUSTOMER_CODE_RATE_LIMIT", limit: 3, period: 60, counted: "web" },
  { name: "CUSTOMER_CODE_ADDRESS_RATE_LIMIT", limit: 60, period: 60, counted: "web" },
  { name: "CUSTOMER_CODE_NEW_RATE_LIMIT", limit: 20, period: 60, counted: "web" },
  { name: "STAFF_FEED_RATE_LIMIT", limit: 10, period: 60, counted: "web" },
  { name: "STAFF_FEED_ADDRESS_RATE_LIMIT", limit: 120, period: 60, counted: "web" },
  { name: "CUSTOMER_FEED_RATE_LIMIT", limit: 10, period: 60, counted: "web" },
  { name: "CUSTOMER_FEED_ADDRESS_RATE_LIMIT", limit: 120, period: 60, counted: "web" },
  { name: "DESK_RATE_LIMIT", limit: 60, period: 60, counted: "web" },
  { name: "PUBLIC_RATE_LIMIT", limit: 600, period: 60, counted: "web" },
  { name: "PUBLIC_WRITE_RATE_LIMIT", limit: 120, period: 60, counted: "web" },
  { name: "PUBLIC_CALLER_RATE_LIMIT", limit: 10, period: 60, counted: "web" },
  { name: "PUBLIC_SHARED_RATE_LIMIT", limit: 6000, period: 60, counted: "web" },
  { name: "PUBLIC_ASSET_RATE_LIMIT", limit: 1200, period: 60, counted: "web" },
  { name: "PUBLIC_CODE_SURGE_RATE_LIMIT", limit: 30, period: 10, counted: "web" },
  // Address lookups per caller (ADR 1690): each one that passes may cost money.
  { name: "ADDRESS_LOOKUP_RATE_LIMIT", limit: 30, period: 60, counted: "web" },
  { name: "AUTOMATION_RATE_LIMIT", limit: 60, period: 60, counted: "worker" },
]);

/** The most keys the counters hold together, unless the host's settings say otherwise. */
export const DEFAULT_RATE_LIMIT_KEYS = 100_000;

/** One key's count in its current window. */
interface Window {
  limit: string;
  key: string;
  start: number;
  ends: number;
  count: number;
}

export interface ProcessRateLimits {
  /** A binding per limit counted here, by name: what the code reads from `Env`. */
  bindings: Record<string, RateLimitBinding>;
  /** Drops the windows that have ended (the host calls it each period). */
  sweep(now?: number): void;
  /** How many keys are counted now. */
  size(): number;
}

/**
 * Counters for the limits `processes` count, one per limit, key and window, held in one map of at
 * most `maxKeys` keys: past it, the oldest window is dropped first, so under a flood of new keys a
 * limit may forget one (as Cloudflare's per-location counts could). A window is fixed: it starts
 * at a key's first call and lasts the limit's period.
 */
export function processRateLimits(options: {
  processes: readonly RateLimitProcess[];
  maxKeys?: number;
  now?: () => number;
}): ProcessRateLimits {
  const maxKeys = Math.max(1, options.maxKeys ?? DEFAULT_RATE_LIMIT_KEYS);
  const now = options.now ?? Date.now;
  // In the order the windows started: the first is the oldest.
  const windows = new Map<string, Window>();
  const bindings: Record<string, RateLimitBinding> = {};
  for (const declared of RATE_LIMITS) {
    if (!options.processes.includes(declared.counted)) continue;
    bindings[declared.name] = {
      async limit({ key }) {
        const at = now();
        const id = `${declared.name}\u0000${key}`;
        let window = windows.get(id);
        if (window && window.ends <= at) {
          windows.delete(id);
          window = undefined;
        }
        if (!window) {
          while (windows.size >= maxKeys) {
            const oldest = windows.keys().next().value;
            if (oldest === undefined) break;
            windows.delete(oldest);
          }
          window = {
            limit: declared.name,
            key,
            start: at,
            ends: at + declared.period * 1000,
            count: 0,
          };
          windows.set(id, window);
        }
        window.count += 1;
        return { success: window.count <= declared.limit };
      },
    };
  }
  return {
    bindings,
    sweep(at = now()) {
      for (const [id, window] of windows) if (window.ends <= at) windows.delete(id);
    },
    size: () => windows.size,
  };
}
