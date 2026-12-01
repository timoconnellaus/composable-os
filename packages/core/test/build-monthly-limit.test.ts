// The builder's monthly limit (stage 87 step 7, ADR 1090): counted from the client's own usage
// rows of role `build` in the calendar month (UTC), priced at the role's model's peak rates, against
// the operator's allowance (the client's COS_BUILD_MONTHLY_USD, else the host's default). At 80%
// the builder says so; at the limit it takes no turn.
import { env } from "cloudflare:workers";
import { host } from "@composable-os/hosts/active";
import { beforeEach, describe, expect, it } from "vitest";
import {
  assertBuildTurnAllowed,
  buildLimitReachedWords,
  buildMonth,
  buildMonthlyLimit,
  buildRowPricing,
  coreOperations,
  ForbiddenError,
  invoke,
  type ModelRole,
  PlanLimitError,
  type ProviderId,
  parseRoleLayer,
  type ResolvedRole,
  readBuildUsage,
  recordAiUsage,
  resolveRoles,
} from "../src/index.ts";
import { context, createUser, db } from "./helpers.ts";

// The build role on one priced model with no fallback: $0.30 in and $1.20 out per million tokens.
const ROLES = JSON.stringify({ build: { provider: "deepseek", model: "deepseek-flash" } });
const role = (): ResolvedRole => ({
  ...resolveRoles({ deploy: parseRoleLayer(ROLES) }).build,
  fallback: null,
});
const DEC = new Date("2026-12-15T12:00:00Z");

/** Usage of `role` on `day`: a million tokens in and `outM` million out. */
async function use(
  day: string,
  outM: number,
  usageRole: ModelRole = "build",
  provider: ProviderId = "deepseek",
) {
  await recordAiUsage(
    db.query,
    {
      role: usageRole,
      provider,
      model: "m",
      billed: true,
      tokensIn: 1_000_000,
      tokensOut: outM * 1_000_000,
    },
    new Date(`${day}T10:00:00Z`),
  );
}

beforeEach(async () => {
  await env.DB.prepare("DELETE FROM core_ai_usage").run();
});

describe("the month's use", () => {
  it("counts only role build, only this calendar month (UTC), at the model's peak rates", async () => {
    expect(role().pricing).toMatchObject({ input: 0.3, output: 1.2 });
    await use("2026-12-01", 1); // 0.30 + 1.20
    await use("2026-12-31", 2); // 0.30 + 2.40
    await use("2026-11-30", 50); // last month
    await use("2027-01-01", 50); // next month
    await use("2026-12-10", 50, "assistant.core"); // another role
    const usage = await readBuildUsage(db.query, role(), { usd: 10, source: "operator" }, DEC);
    expect(usage).toEqual({
      month: "2026-12",
      usedUsd: 4.2,
      limitUsd: 10,
      leftUsd: 5.8,
      share: 0.42,
      state: "open",
      startsAgainOn: "2027-01-01",
      source: "operator",
    });
    expect(buildMonth(new Date("2027-02-28T23:59:59Z"))).toEqual({
      month: "2027-02",
      from: "2027-02-01",
      until: "2027-03-01",
    });
  });

  it("prices a row at the dearest model of the role its provider serves", () => {
    const shipped = resolveRoles().build;
    expect(shipped.fallback).not.toBeNull();
    const primary = shipped.pricing;
    const dear = buildRowPricing(shipped, "workers-ai");
    expect(dear?.input).toBeGreaterThanOrEqual(primary?.input ?? 0);
    expect(dear?.output).toBeGreaterThanOrEqual(primary?.output ?? 0);
    // Platform AI is Workers AI's models, priced alike; a provider the role does not use is
    // priced at the dearest of its models.
    expect(buildRowPricing(shipped, "platform")).toEqual(dear);
    expect(buildRowPricing(shipped, "openai")).toEqual(dear);
  });

  it("says so at 80% and refuses a turn at the limit, until the month turns", async () => {
    const limit = { usd: 5, source: "operator" } as const;
    await use("2026-12-02", 2); // 2.70
    expect((await assertBuildTurnAllowed(db.query, role(), limit, DEC)).state).toBe("open");
    await use("2026-12-03", 1); // 4.20: 84%
    expect((await assertBuildTurnAllowed(db.query, role(), limit, DEC)).state).toBe("nearly");
    await use("2026-12-04", 1); // 5.70
    const refused = await assertBuildTurnAllowed(db.query, role(), limit, DEC).catch((e) => e);
    expect(refused).toBeInstanceOf(PlanLimitError);
    expect(refused.message).toBe(
      "The builder has used this month's allowance. It starts again on 1 January.",
    );
    expect(refused.details).toMatchObject({ limit: "build_month", startsAgainOn: "2027-01-01" });
    // A new month starts again.
    const january = new Date("2027-01-01T00:00:01Z");
    expect((await assertBuildTurnAllowed(db.query, role(), limit, january)).state).toBe("open");
    // A limit of 0: no turn at all.
    await expect(
      assertBuildTurnAllowed(db.query, role(), { usd: 0, source: "operator" }, january),
    ).rejects.toBeInstanceOf(PlanLimitError);
    expect(buildLimitReachedWords({ startsAgainOn: "2027-03-01" })).toMatch(/on 1 March\.$/);
  });
});

describe("the allowance", () => {
  it("is the operator's setting, else the host definition's default", () => {
    expect(host.buildMonthlyUsd).toBe(20);
    expect(buildMonthlyLimit({ COS_BUILD_MONTHLY_USD: "12.50" })).toEqual({
      usd: 12.5,
      source: "operator",
    });
    expect(buildMonthlyLimit({ COS_BUILD_MONTHLY_USD: "0" })).toEqual({
      usd: 0,
      source: "operator",
    });
    expect(buildMonthlyLimit({})).toEqual({ usd: 20, source: "host" });
    // A value that does not parse fails closed, to the host's default, never to no limit.
    expect(buildMonthlyLimit({ COS_BUILD_MONTHLY_USD: "lots" })).toEqual({
      usd: 20,
      source: "host",
    });
    expect(buildMonthlyLimit({}, null)).toEqual({ usd: null, source: "none" });
  });
});

describe("build.usage", () => {
  it("answers the month's use and the operator's limit, for admins only", async () => {
    const admin = await createUser("admin");
    await use(new Date().toISOString().slice(0, 10), 1); // 1.50 today
    const aiEnv = { AI_MODEL_ROLES: ROLES };
    const ours = await invoke("build.usage", {}, context(admin, { aiEnv }));
    expect(ours).toMatchObject({ usedUsd: 1.5, limitUsd: 20, leftUsd: 18.5, source: "host" });
    // The operator's setting changes it.
    const set = await invoke(
      "build.usage",
      {},
      context(admin, { aiEnv: { ...aiEnv, COS_BUILD_MONTHLY_USD: "1.5" } }),
    );
    expect(set).toMatchObject({ limitUsd: 1.5, leftUsd: 0, state: "reached", source: "operator" });
    const staff = await createUser("member");
    await expect(invoke("build.usage", {}, context(staff, { aiEnv }))).rejects.toBeInstanceOf(
      ForbiddenError,
    );
  });

  it("cannot be raised by the business: nothing it may call takes an allowance", async () => {
    const admin = await createUser("admin");
    const aiEnv = { AI_MODEL_ROLES: ROLES, COS_BUILD_MONTHLY_USD: "3" };
    // Its input takes nothing; a limit passed in is not read.
    const out = await invoke(
      "build.usage",
      // A business has no way to pass one: the schema takes no key, so a stray one is dropped.
      { limitUsd: 1000 } as unknown as Record<string, never>,
      context(admin, { aiEnv }),
    );
    expect(out.limitUsd).toBe(3);
    // The allowance is read from the client's environment (the registry, the operator's) and the
    // host definition only, and no operation's description says it changes it.
    for (const op of coreOperations) {
      expect(op.description, op.name).not.toMatch(/COS_BUILD_MONTHLY_USD/);
    }
    expect(
      coreOperations.filter((op) => op.name.startsWith("build.usage")).map((o) => o.risk),
    ).toEqual(["read"]);
  });
});
