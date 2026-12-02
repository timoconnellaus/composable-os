// The builder's monthly limit (stage 87 step 7, ADR 1090 decision 30). Model cost is included in a
// business's plan up to a monthly allowance: what its model role `build` cost in the calendar month
// (UTC), counted from its own usage rows (`core_ai_usage`, ADR 0213's amendment) and priced at the
// role's model's peak rates, as agent budgets are (ADR 0344). The allowance is the operator's: the
// client's `COS_BUILD_MONTHLY_USD` registry setting, else the host definition's `buildMonthlyUsd`.
// No operation writes either, so a business cannot raise it.
//
// At 80% the builder says so once; at the limit it takes no turn until the month turns. Nothing
// else is limited: the draft, the preview, Undo, Publish and History use no model.
import type { CoreDatabase } from "@composable-os/db";
import { host } from "@composable-os/hosts/active";
import type { Kysely } from "kysely";
import type { AiEnv } from "../ai/client.ts";
import {
  type ModelPricing,
  modelPricing,
  type ProviderId,
  type ResolvedRole,
} from "../ai/roles.ts";
import { PlanLimitError } from "../errors.ts";

/** The share of the allowance at which the builder says it is nearly used. */
export const BUILD_WARN_SHARE = 0.8;

/** Where a client's allowance comes from. */
export type BuildLimitSource = "operator" | "host" | "none";

/** A client's allowance, in US dollars; null: no limit. */
export interface BuildMonthlyLimit {
  usd: number | null;
  source: BuildLimitSource;
}

/**
 * The client's allowance: the operator's `COS_BUILD_MONTHLY_USD` (the client's environment, from
 * the registry), else the host definition's default, else none. A value that does not parse is
 * the host's default, never no limit (the registry's own write refuses one; this fails closed).
 */
export function buildMonthlyLimit(
  env: Pick<AiEnv, "COS_BUILD_MONTHLY_USD"> | undefined,
  hostDefault: number | null | undefined = host.buildMonthlyUsd,
): BuildMonthlyLimit {
  const own = env?.COS_BUILD_MONTHLY_USD?.trim();
  if (own && /^\d+(\.\d+)?$/.test(own)) return { usd: Number(own), source: "operator" };
  if (typeof hostDefault === "number" && Number.isFinite(hostDefault) && hostDefault >= 0) {
    return { usd: hostDefault, source: "host" };
  }
  return { usd: null, source: "none" };
}

/** The calendar month (UTC) `now` is in: `YYYY-MM`, its first day and the next month's. */
export function buildMonth(now: Date): { month: string; from: string; until: string } {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const day = (y: number, m: number) => new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
  return {
    month: day(year, month).slice(0, 7),
    from: day(year, month),
    until: day(year, month + 1),
  };
}

/** A Platform AI model is a Workers AI model in the catalogue (`platformRef`). */
const catalogueProvider = (provider: string): string =>
  provider === "platform" ? "workers-ai" : provider;

const dearest = (prices: ModelPricing[]): ModelPricing | null =>
  prices.reduce<ModelPricing | null>(
    (most, p) =>
      most
        ? { ...most, input: Math.max(most.input, p.input), output: Math.max(most.output, p.output) }
        : p,
    null,
  );

/**
 * What a usage row of `provider` is priced at, per million tokens: the dearest of the role's
 * models (its model and its fallback) that the provider serves, else the dearest of them all.
 * Rows keep no cache counts, so every input token is priced as uncached: the limit is never
 * reached late. Null: no price is known for the role (its tokens cost nothing here, as an agent
 * budget's do; `stepCostMicrousd`).
 */
export function buildRowPricing(role: ResolvedRole, provider: string): ModelPricing | null {
  const models = [
    { provider: role.provider, pricing: role.pricing },
    ...(role.fallback
      ? [
          {
            provider: role.fallback.provider,
            pricing: modelPricing({
              ...role.fallback,
              provider: catalogueProvider(role.fallback.provider) as ProviderId,
            }),
          },
        ]
      : []),
  ].filter((m): m is { provider: ProviderId; pricing: ModelPricing } => m.pricing !== null);
  const serving = models.filter(
    (m) => catalogueProvider(m.provider) === catalogueProvider(provider),
  );
  return dearest((serving.length ? serving : models).map((m) => m.pricing));
}

/** What role `build` cost in the month `now` is in, in millionths of a US dollar. */
export async function buildMonthSpendMicrousd(
  db: Kysely<CoreDatabase>,
  role: ResolvedRole,
  now: Date = new Date(),
): Promise<number> {
  const { from, until } = buildMonth(now);
  const rows = await db
    .selectFrom("core_ai_usage")
    .select(["provider", "tokens_in", "tokens_out"])
    .where("role", "=", "build")
    .where("day", ">=", from)
    .where("day", "<", until)
    .execute();
  let micro = 0;
  for (const row of rows) {
    const pricing = buildRowPricing(role, row.provider);
    if (!pricing) continue;
    // Prices are dollars per million tokens, so tokens times price is already millionths.
    micro += row.tokens_in * pricing.input + row.tokens_out * pricing.output;
  }
  return Math.round(micro);
}

/** Where the builder stands this month. */
export interface BuildUsage {
  /** `YYYY-MM` (UTC). */
  month: string;
  usedUsd: number;
  /** Null: no limit. */
  limitUsd: number | null;
  /** What is left (never below 0); null: no limit. */
  leftUsd: number | null;
  /** Used over the limit (1 or more at the limit; 1 for a limit of 0); null: no limit. */
  share: number | null;
  /** `open`, `nearly` (80% or more used) or `reached` (no turn until `startsAgainOn`). */
  state: "open" | "nearly" | "reached";
  /** The first day of next month (UTC), when the allowance starts again. */
  startsAgainOn: string;
  source: BuildLimitSource;
}

const cents = (micro: number) => Math.round(micro / 10_000) / 100;

/** The month's use against the allowance. */
export async function readBuildUsage(
  db: Kysely<CoreDatabase>,
  role: ResolvedRole,
  limit: BuildMonthlyLimit,
  now: Date = new Date(),
): Promise<BuildUsage> {
  const { month, until } = buildMonth(now);
  const micro = await buildMonthSpendMicrousd(db, role, now);
  const base = { month, usedUsd: cents(micro), startsAgainOn: until, source: limit.source };
  if (limit.usd === null) {
    return { ...base, limitUsd: null, leftUsd: null, share: null, state: "open" };
  }
  const limitMicro = Math.round(limit.usd * 1_000_000);
  const share = limitMicro > 0 ? micro / limitMicro : 1;
  const state = micro >= limitMicro ? "reached" : share >= BUILD_WARN_SHARE ? "nearly" : "open";
  return {
    ...base,
    limitUsd: limit.usd,
    leftUsd: cents(Math.max(0, limitMicro - micro)),
    share: Math.round(share * 1000) / 1000,
    state,
  };
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** `2027-01-01` as "1 January". */
function dayAndMonth(date: string): string {
  const [, month, day] = date.split("-").map(Number);
  return `${day} ${MONTHS[(month ?? 1) - 1]}`;
}

/** What the builder says instead of taking a turn at the limit. */
export function buildLimitReachedWords(usage: Pick<BuildUsage, "startsAgainOn">): string {
  return `The builder has used this month's allowance. It starts again on ${dayAndMonth(usage.startsAgainOn)}.`;
}

/** What the builder says, once a month, when 80% of the allowance is used. */
export function buildLimitNearlyWords(usage: Pick<BuildUsage, "startsAgainOn">): string {
  return `The builder has used most of this month's allowance. When it is used up, the builder stops until ${dayAndMonth(usage.startsAgainOn)}; the draft, the preview, Undo, Publish and History keep working.`;
}

/**
 * Refuses a builder turn at the limit (a `PlanLimitError` with the words above), and otherwise
 * says where the month stands, for the turn to say `buildLimitNearlyWords` once when `nearly`.
 */
export async function assertBuildTurnAllowed(
  db: Kysely<CoreDatabase>,
  role: ResolvedRole,
  limit: BuildMonthlyLimit,
  now: Date = new Date(),
): Promise<BuildUsage> {
  const usage = await readBuildUsage(db, role, limit, now);
  if (usage.state === "reached") {
    throw new PlanLimitError(buildLimitReachedWords(usage), {
      limit: "build_month",
      month: usage.month,
      usedUsd: usage.usedUsd,
      limitUsd: usage.limitUsd,
      startsAgainOn: usage.startsAgainOn,
    });
  }
  return usage;
}
