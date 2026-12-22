// Rate limits (ADR 0091): a limit is a binding with a fixed `limit` per `period` (10 or 60
// seconds); code only picks the key. They are declared once in rate-limits.ts and counted in the
// host's process (stage 68 step 9), exact there; they stop floods and runaway agents, they are not
// quotas.
//
// Some of them (rate-limits.ts has all, with their numbers):
// - MCP_RATE_LIMIT        every /mcp request, keyed per connected app
// - MCP_WRITE_RATE_LIMIT  non-read operations over MCP, keyed per connected app
// - CODE_MODE_RATE_LIMIT  Code Mode runs, keyed per user

/** A limit as the code reads it from `Env`. */
export interface RateLimitBinding {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export type RateLimitResult = { ok: true } | { ok: false; retryAfterSeconds: number };

let warned = false;

/**
 * Counts one hit against `key`. A missing binding (misconfigured deploy) does not block
 * requests: it logs a warning once and allows the call.
 */
export async function rateLimit(
  binding: RateLimitBinding | undefined,
  key: string,
  { periodSeconds = 60 }: { periodSeconds?: 10 | 60 } = {},
): Promise<RateLimitResult> {
  if (!binding) {
    if (!warned) {
      warned = true;
      console.warn("rate limit binding missing: requests are not rate limited");
    }
    return { ok: true };
  }
  const { success } = await binding.limit({ key });
  return success ? { ok: true } : { ok: false, retryAfterSeconds: periodSeconds };
}

/**
 * An exact in-memory stand-in for the binding, for tests: `limit` hits per key until `reset()`.
 * Never use it in production (it is per isolate).
 */
export function memoryRateLimit(limit: number): RateLimitBinding & {
  reset(): void;
  hits(key: string): number;
} {
  const counts = new Map<string, number>();
  return {
    async limit({ key }) {
      const n = (counts.get(key) ?? 0) + 1;
      counts.set(key, n);
      return { success: n <= limit };
    },
    reset: () => counts.clear(),
    hits: (key) => counts.get(key) ?? 0,
  };
}
