// Model usage counted in the workspace (migration 0260, migration 1761, stage 71). There is no
// gateway whose logs we read: the model client reports every call's tokens
// (ModelRunnerOptions.recordUsage) and this adds them up per day, role, provider and model.
// Settings → AI shows it, priced from the model catalogue. Only counts are kept, never a prompt, a
// reply or a key.
import { type CoreDatabase, flag } from "@composable-os/db";
import type { Kysely } from "kysely";
import type { ModelRunnerOptions, ModelUsage } from "./client.ts";
import {
  catalogueModel,
  type ModelRole,
  normalizeRole,
  PROVIDER_INFO,
  type ProviderId,
} from "./roles.ts";

/**
 * Usage counting for a model runner (cos-app and cos-runner alike): every call's tokens are added
 * to the day's row. `schedule` keeps the write alive after the response.
 */
export function usageModelOptions(
  db: Kysely<CoreDatabase>,
  schedule: (work: Promise<unknown>) => void = () => {},
): Pick<ModelRunnerOptions, "recordUsage"> {
  return {
    recordUsage: (usage) => {
      schedule(
        recordAiUsage(db, usage).catch((error: unknown) =>
          console.error("AI usage could not be recorded", error),
        ),
      );
    },
  };
}

/** Adds one call to today's row for its role, provider and model. */
export async function recordAiUsage(
  db: Kysely<CoreDatabase>,
  usage: ModelUsage,
  now: Date = new Date(),
): Promise<void> {
  const day = now.toISOString().slice(0, 10);
  const tokensIn = Math.max(0, Math.round(usage.tokensIn) || 0);
  const tokensOut = Math.max(0, Math.round(usage.tokensOut) || 0);
  await db
    .insertInto("core_ai_usage")
    .values({
      day,
      role: usage.role,
      provider: usage.provider,
      model: usage.model,
      billed: usage.billed ? 1 : 0,
      requests: 1,
      tokens_in: tokensIn,
      tokens_out: tokensOut,
    })
    .onConflict((oc) =>
      oc.columns(["day", "role", "provider", "model"]).doUpdateSet((eb) => ({
        requests: eb("core_ai_usage.requests", "+", 1),
        tokens_in: eb("core_ai_usage.tokens_in", "+", tokensIn),
        tokens_out: eb("core_ai_usage.tokens_out", "+", tokensOut),
        billed: usage.billed ? 1 : 0,
      })),
    )
    .execute();
}

/** Speech a call used (ADR 0349's amendment). Only counts. */
export interface VoiceUsage {
  userId: string;
  provider: ProviderId | string;
  /** Seconds of audio sent to speech-to-text (the `transcribe` role). */
  audioSeconds: number;
  /** Characters sent to text-to-speech (the `speak` role). */
  characters: number;
}

/** Adds speech usage to today's rows: the sockets do not pass through the model client. */
export async function recordVoiceUsage(
  db: Kysely<CoreDatabase>,
  usage: VoiceUsage,
  now: Date = new Date(),
): Promise<void> {
  const day = now.toISOString().slice(0, 10);
  const rows = [
    { role: "transcribe", audio_seconds: Math.max(0, usage.audioSeconds) || 0, characters: 0 },
    { role: "speak", audio_seconds: 0, characters: Math.max(0, Math.round(usage.characters)) || 0 },
  ].filter((row) => row.audio_seconds > 0 || row.characters > 0);
  for (const row of rows) {
    await db
      .insertInto("core_voice_usage")
      .values({ ...row, day, user_id: usage.userId, provider: usage.provider, requests: 1 })
      .onConflict((oc) =>
        oc.columns(["day", "user_id", "role", "provider"]).doUpdateSet((eb) => ({
          requests: eb("core_voice_usage.requests", "+", 1),
          audio_seconds: eb("core_voice_usage.audio_seconds", "+", row.audio_seconds),
          characters: eb("core_voice_usage.characters", "+", row.characters),
        })),
      )
      .execute();
  }
}

export interface VoiceUsageSummary {
  role: string;
  provider: string;
  requests: number;
  audioSeconds: number;
  characters: number;
}

/** Speech usage over the last `days` days (today included), per role and provider. */
export async function voiceUsage(
  db: Kysely<CoreDatabase>,
  days: number,
  now: Date = new Date(),
): Promise<VoiceUsageSummary[]> {
  const since = new Date(now.getTime() - (days - 1) * 86_400_000).toISOString().slice(0, 10);
  const rows = await db
    .selectFrom("core_voice_usage")
    .selectAll()
    .where("day", ">=", since)
    .execute();
  const totals = new Map<string, VoiceUsageSummary>();
  for (const row of rows) {
    const key = `${row.role}:${row.provider}`;
    const total = totals.get(key) ?? {
      role: row.role,
      provider: row.provider,
      requests: 0,
      audioSeconds: 0,
      characters: 0,
    };
    total.requests += row.requests;
    total.audioSeconds += row.audio_seconds;
    total.characters += row.characters;
    totals.set(key, total);
  }
  return [...totals.values()];
}

export interface ProviderUsage {
  provider: ProviderId | string;
  label: string;
  /** Paid for by the fleet (Bedrock), or by the operator's own key at another provider. */
  billed: boolean;
  requests: number;
  tokensIn: number;
  tokensOut: number;
  /** USD from the catalogue's prices; tokens of a model with no known price count nothing. */
  cost: number;
}

export interface RoleUsage {
  role: ModelRole | "other";
  requests: number;
  tokensIn: number;
  tokensOut: number;
  /** USD from the catalogue's prices (see ProviderUsage.cost). */
  cost: number;
  /** Some of its tokens were of a model with no known price, so `cost` is less than the spend. */
  unpriced: boolean;
}

/** The USD a row's tokens cost at the catalogue's price, or null when the model has none. */
export function usageCost(
  provider: string,
  model: string,
  tokensIn: number,
  tokensOut: number,
): number | null {
  const price = catalogueModel(provider as ProviderId, model)?.price;
  if (!price) return null;
  return (tokensIn * price.input + tokensOut * price.output) / 1_000_000;
}

/** Usage over the last `days` days (today included), per role and per provider, with its cost. */
export async function workspaceUsage(
  db: Kysely<CoreDatabase>,
  days: number,
  now: Date = new Date(),
): Promise<{ roles: RoleUsage[]; providers: ProviderUsage[] }> {
  const since = new Date(now.getTime() - (days - 1) * 86_400_000).toISOString().slice(0, 10);
  const rows = await db.selectFrom("core_ai_usage").selectAll().where("day", ">=", since).execute();
  const roles = new Map<string, Omit<RoleUsage, "role">>();
  const providers = new Map<string, ProviderUsage>();
  for (const row of rows) {
    const cost = usageCost(row.provider, row.model, row.tokens_in, row.tokens_out);
    // Rows from before ADR 0351 carry the old `assistant` role.
    const role = normalizeRole(row.role) ?? "other";
    const r = roles.get(role) ?? {
      requests: 0,
      tokensIn: 0,
      tokensOut: 0,
      cost: 0,
      unpriced: false,
    };
    r.requests += row.requests;
    r.tokensIn += row.tokens_in;
    r.tokensOut += row.tokens_out;
    r.cost += cost ?? 0;
    if (cost === null && row.tokens_in + row.tokens_out > 0) r.unpriced = true;
    roles.set(role, r);
    const key = `${row.provider}:${row.billed}`;
    const label = PROVIDER_INFO[row.provider as ProviderId]?.label ?? row.provider;
    const p = providers.get(key) ?? {
      provider: row.provider,
      label,
      billed: flag(row.billed),
      requests: 0,
      tokensIn: 0,
      tokensOut: 0,
      cost: 0,
    };
    p.requests += row.requests;
    p.tokensIn += row.tokens_in;
    p.tokensOut += row.tokens_out;
    p.cost += cost ?? 0;
    providers.set(key, p);
  }
  return {
    roles: [...roles.entries()]
      .map(([role, t]) => ({ role: role as ModelRole | "other", ...t }))
      .sort((a, b) => b.requests - a.requests),
    providers: [...providers.values()].sort((a, b) => b.requests - a.requests),
  };
}
