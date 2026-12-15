// judge.* operations (ADR 0230, ADR 0234): Settings → AI's Judge section. The judge's key status
// and route, its per-placement switches, the adjudicator's reviewer, a Test call, the key itself,
// and spend per placement. Admin-only and human-only (`policy:manage`, as the adjudicator's
// settings), and never exposed to MCP: switching off a fail-closed placement, or removing the key
// the adjudicator's reviewer depends on, loosens approval, which only a human admin may do
// (AGENTS.md). Changes are audited like any write. Keys are never read, stored or returned here:
// the key is a secret the operator sets, and the view says only whether it is there.
import { z } from "zod";
import {
  adjudicatorReviewer,
  loadAdjudicatorSettings,
  loadWrittenPolicy,
} from "../adjudicator/run.ts";
import { ValidationError } from "../errors.ts";
import { isHostedJudge } from "../judge/index.ts";
import { JEV_MODEL, JEV_PRICE, judgeKeyStatus } from "../judge/jev.ts";
import { loadJudgeSettings } from "../judge/load.ts";
import {
  JUDGE_PLACEMENTS,
  type JudgePlacementId,
  SWITCHABLE_PLACEMENTS,
} from "../judge/placements.ts";
import { MAX_POLICY_RULES, policyRules } from "../judge/policy-rules.ts";
import { noul } from "../judge/questions.ts";
import { JUDGE_SETTINGS, type JudgeSettings, resolvePlacements } from "../judge/settings.ts";
import { failureOf, type JudgeFault, type JudgeUnavailable } from "../judge/types.ts";
import { judgeSpend } from "../judge/usage.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";

/** Spend in the view covers this many days. */
export const JUDGE_SPEND_DAYS = 30;

const placementView = z.object({
  id: z.string(),
  label: z.string(),
  askedWhen: z.string(),
  failMode: z.string(),
  onFailure: z.string(),
  sends: z.string(),
  sendsRecordContent: z.boolean(),
  switchable: z.boolean(),
  /** False: declared for a later build step and never asked yet. */
  built: z.boolean(),
  /** Asks the judge when it has a key. */
  on: z.boolean(),
  /** Which layer decided `on`: shipped default, deploy var (JUDGE_PLACEMENTS), admin, or fixed. */
  source: z.enum(["shipped", "deploy", "admin", "fixed"]),
  /** Calls and spend over the last JUDGE_SPEND_DAYS days, from the judge's own count. */
  spend: z.object({ calls: z.number(), inputTokens: z.number(), costUsd: z.number() }),
  /** False: its calls store nothing, so they are in the Workers logs only (ADR 0234). */
  spendCounted: z.boolean(),
});

const judgeView = z.object({
  /** The judge has a reachable key: every switched-on placement asks it. */
  on: z.boolean(),
  /** Where the key is (a secret the operator set), never the key. */
  keySource: z.enum(["secret"]).nullable(),
  /** A hosted (SaaS) deployment: placements that send record content stay off (ADR 0232). */
  hosted: z.boolean(),
  /** A configuration problem, when there is one. */
  problem: z.string().nullable(),
  model: z.string(),
  pricePerMillionInputTokensUsd: z.number(),
  spendDays: z.number(),
  placements: z.array(placementView),
  /** Who reviews for the policy adjudicator: Jev by default when the judge has a key. */
  adjudicatorReviewer: z.enum(["llm", "jev"]),
  /** The admin's choice (null: the default, Jev with a key). */
  adjudicatorReviewerSetting: z.enum(["llm", "jev"]).nullable(),
  /** The written policy's rules as the Jev reviewer reads them (count), and the most it takes. */
  policyRules: z.number().nullable(),
  maxPolicyRules: z.number(),
});

async function view(ctx: HandlerContext, settings: JudgeSettings) {
  const env = ctx.aiEnv ?? {};
  const key = judgeKeyStatus(env);
  const hosted = isHostedJudge(env);
  const resolved = resolvePlacements(env.JUDGE_PLACEMENTS, settings, { hosted });
  const adjudicator = await loadAdjudicatorSettings(ctx.db);
  const policy = await loadWrittenPolicy(ctx.db);
  const spend = new Map(
    (await judgeSpend(ctx.db, JUDGE_SPEND_DAYS, ctx.now)).map((s) => [s.placement, s]),
  );
  return {
    on: key.keySource !== null,
    keySource: key.keySource,
    hosted,
    problem: key.problem,
    model: JEV_MODEL,
    pricePerMillionInputTokensUsd: JEV_PRICE.inputPerMillionUsd,
    spendDays: JUDGE_SPEND_DAYS,
    placements: JUDGE_PLACEMENTS.map((p) => {
      const s = spend.get(p.id);
      return {
        id: p.id,
        label: p.label,
        askedWhen: p.askedWhen,
        failMode: p.failMode,
        onFailure: p.onFailure,
        sends: p.sends,
        sendsRecordContent: p.sendsRecordContent,
        switchable: p.switchable,
        built: p.built,
        spendCounted: p.spendCounted,
        ...resolved[p.id as JudgePlacementId],
        spend: {
          calls: s?.calls ?? 0,
          inputTokens: s?.inputTokens ?? 0,
          costUsd: s?.costUsd ?? 0,
        },
      };
    }),
    adjudicatorReviewer: adjudicatorReviewer(adjudicator, key.keySource !== null),
    adjudicatorReviewerSetting: adjudicator.reviewer ?? null,
    policyRules: policy ? policyRules(policy.text).length : null,
    maxPolicyRules: MAX_POLICY_RULES,
  };
}

export const judgeGet = defineOperation({
  name: "judge.get",
  description:
    "The judge (Jev): whether it has a key (never the key), the pinned model, each placement with its switch, fail mode, the data it sends and its " +
    "spend over the last 30 days, and the policy adjudicator's reviewer. Admins only, people " +
    "only. Read-only.",
  input: z.object({}),
  output: judgeView,
  permission: "policy:manage",
  risk: "read",
  actors: ["human"],
  mcp: { expose: false },
  async handler(_input, ctx) {
    return view(ctx, await loadJudgeSettings(ctx.db));
  },
});

const switchableId = z.string().refine((id) => (SWITCHABLE_PLACEMENTS as string[]).includes(id), {
  message: `A placement with a switch: ${SWITCHABLE_PLACEMENTS.join(", ")}`,
});

export const judgeUpdate = defineOperation({
  name: "judge.update",
  description:
    "Switch judge placements on or off (null returns one to its default). Turning off a " +
    "placement that fails closed lets more changes through without a person, so only a human " +
    "admin can. Admins only, people only.",
  input: z.object({
    placements: z
      .record(switchableId, z.boolean().nullable())
      .describe("Placement id → true (on), false (off) or null (the default)"),
  }),
  output: judgeView,
  permission: "policy:manage",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const entries = Object.entries(input.placements);
    if (!entries.length) throw new ValidationError("Pass at least one placement", {});
    const before = await loadJudgeSettings(ctx.db);
    const placements = { ...before.placements };
    for (const [id, on] of entries) {
      if (on === null) delete placements[id as JudgePlacementId];
      else placements[id as JudgePlacementId] = on;
    }
    const after: JudgeSettings = { placements };
    const value = JSON.stringify(after);
    ctx.write(
      ctx.db
        .insertInto("core_settings")
        .values({ key: JUDGE_SETTINGS, value, updated_at: ctx.now, updated_by: ctx.user.id })
        .onConflict((oc) =>
          oc.column("key").doUpdateSet({ value, updated_at: ctx.now, updated_by: ctx.user.id }),
        ),
    );
    ctx.recordChange({
      object: "settings",
      id: JUDGE_SETTINGS,
      action: "update",
      before: { placements: before.placements },
      after: { placements: after.placements },
    });
    return view(ctx, after);
  },
});

/** The Test button's question: a fixed sentence, no record content (placement `judge.test`). */
export const JUDGE_TEST_QUESTION = { greeting: noul("Is `word` a greeting?") };

export const judgeTest = defineOperation({
  name: "judge.test",
  description:
    "Make one live call to the judge with a fixed sentence (no CRM data) and report whether it " +
    "answered, how long it took and which model answered, or why it could not. Admins only, " +
    "people only.",
  input: z.object({}),
  output: z.object({
    ok: z.boolean(),
    model: z.string().nullable(),
    latencyMs: z.number(),
    /** Why it did not answer: a JudgeUnavailable reason or `fault`. */
    reason: z.string().nullable(),
    detail: z.string().nullable(),
  }),
  permission: "policy:manage",
  risk: "read",
  actors: ["human"],
  mcp: { expose: false },
  async handler(_input, ctx) {
    const started = Date.now();
    if (!ctx.judge) {
      return { ok: false, model: null, latencyMs: 0, reason: "off", detail: null };
    }
    const outcome = await ctx.judge.ask({
      placement: "judge.test",
      state: { word: "hello" },
      questions: JUDGE_TEST_QUESTION,
    });
    if (outcome.status === "answered") {
      return {
        ok: true,
        model: outcome.model,
        latencyMs: outcome.latencyMs || Date.now() - started,
        reason: null,
        detail: null,
      };
    }
    const failed = outcome as JudgeUnavailable | JudgeFault;
    return {
      ok: false,
      model: null,
      latencyMs: Date.now() - started,
      reason: failureOf(failed),
      // The judge's detail is redacted of every credential it sent (jev.ts).
      detail: failed.detail?.slice(0, 300) ?? null,
    };
  },
});

export const judgeOperations = [judgeGet, judgeUpdate, judgeTest] as const;
