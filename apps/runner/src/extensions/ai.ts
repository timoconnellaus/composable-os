// codemode:ai: the model roles extensions may use (summarise, extract, classify), resolved through
// the model role registry in @composable-os/core (ADR 0009, ADR 0150): shipped defaults (Amazon
// Bedrock, stage 71) → deploy config → Settings → AI overrides. Without any configured model the
// module fails with a clear error rather than reaching any network. Nothing an extension passes
// (the text, the fields, the labels) reaches a header or a credential.

import {
  AI_OFF_MESSAGE,
  type AiEnv,
  AiNotConfiguredError,
  type AiSwitchEnv,
  aiOff,
  type Judge,
  type JudgeEnv,
  judgeFor,
  loadAiSettings,
  loadJudgeSettings,
  type ModelRunner,
  modelRunnerFromEnv,
  platformAiAllowed,
  usageModelOptions,
} from "@composable-os/core";
import { processHeld } from "@composable-os/core/held";
import type { CrmDb } from "@composable-os/db";

/** Held by the process, so the work outlives its request and shutdown waits for it. */
function schedule(work: Promise<unknown>) {
  processHeld().waitUntil(work);
}

/** The registry-backed runner for cos-runner's environment, or null without AI. */
export function runnerModels(env: object): ModelRunner | null {
  const e = env as AiEnv & { DB?: CrmDb };
  const db = e.DB ? e.DB : null;
  return (
    modelRunnerFromEnv(e, {
      ...(db
        ? {
            loadSettings: () => loadAiSettings(db.query),
            // Hosted plans (ADR 0211): Bedrock only while the allowance lasts; the operator's
            // keys always.
            platformAi: () => platformAiAllowed(db.query),
            // Every call's tokens, counted in the client's database (stage 71).
            ...usageModelOptions(db.query, schedule),
          }
        : {}),
    }) ?? null
  );
}

/**
 * The judge for cos-runner's environment (ADR 0230), as cos-app builds it: Jev when its key is
 * set, otherwise off with no network call. Asked by a routine's gates (ADR 0343), by
 * sync.jobChange (ADR 0236) and by outbound.message (ADR 0238).
 */
export function runnerJudge(env: object): Judge {
  const e = env as JudgeEnv & { DB?: CrmDb };
  const db = e.DB ? e.DB : null;
  return judgeFor(e, db ? { loadSettings: () => loadJudgeSettings(db.query) } : {});
}

function prompt(role: "summarise" | "extract" | "classify", args: readonly unknown[]): string {
  const text = String(args[0] ?? "").slice(0, 20_000);
  switch (role) {
    case "summarise": {
      const options = (args[1] ?? {}) as { maxWords?: number };
      return `Summarise the text below in at most ${options.maxWords ?? 80} words. Reply with the summary only.\n\n${text}`;
    }
    case "extract":
      return `Extract these fields from the text below and reply with one JSON object only: ${JSON.stringify(args[1] ?? {})}\n\n${text}`;
    case "classify":
      return `Classify the text below as exactly one of: ${JSON.stringify(args[1] ?? [])}. Reply with the label only.\n\n${text}`;
  }
}

/**
 * Model role `build` for one prompt: the AI-written summary of an extension proposal. Null when
 * the deployment has no AI (the approval screen then says no AI summary is available).
 */
export async function runBuildRole(
  env: object,
  input: string,
): Promise<{ text: string; model: string } | null> {
  const models = runnerModels(env);
  if (!models) return null;
  const result = await models.run("build", [{ role: "user", content: input }], { maxTokens: 400 });
  return result.text ? { text: result.text, model: result.model } : null;
}

export async function runModelRole(
  env: object,
  role: "summarise" | "extract" | "classify",
  args: readonly unknown[],
): Promise<unknown> {
  const models = runnerModels(env);
  if (!models) {
    // Turned off for this client or fleet (ADR 1790): said as that, not as a fault in the set-up.
    if (aiOff(env as AiSwitchEnv)) throw new AiNotConfiguredError(AI_OFF_MESSAGE);
    throw new AiNotConfiguredError(
      "AI is not configured for this deployment: Amazon Bedrock is not on (AI_BEDROCK, docs/deploying.md)",
    );
  }
  const { text } = await models.run(role, [{ role: "user", content: prompt(role, args) }]);
  if (role === "summarise") return text;
  if (role === "classify") {
    const labels = (args[1] as string[] | undefined) ?? [];
    const label =
      labels.find((l) => text.toLowerCase().includes(l.toLowerCase())) ?? labels[0] ?? "";
    return { label };
  }
  try {
    const match = /\{[\s\S]*\}/.exec(text);
    return match ? (JSON.parse(match[0]) as unknown) : {};
  } catch {
    return {};
  }
}
