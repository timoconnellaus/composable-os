// Semantic search's half of the automation events consumer (ADR 0154 amendment): committed record
// changes arrive here as stage 5 record events, and the records whose text changed are embedded
// straight away (hash-checked, batched), with no queue row on the write path, into the client's
// own `core_vectors` (pgvector, stage 71). Only with real models: with the stand-ins (local dev,
// tests) cos-app's queue path fills its in-memory store instead.
import {
  type AutomationQueueMessage,
  bedrockOn,
  embedRecordEvents,
  type ModelRunner,
  pgvectorStore,
} from "@composable-os/core";
import type { CrmDb } from "@composable-os/db";
import { runnerModels } from "./ai.ts";

interface EmbedEnv {
  DB: CrmDb;
  AI_BEDROCK?: string;
  AI_FAKE_MODEL?: string;
}

/** The models to embed from events with, or null with the stand-ins or no embedding model. */
function embedder(env: object): { models: ModelRunner } | null {
  const e = env as EmbedEnv;
  if (e.AI_FAKE_MODEL === "true" && !bedrockOn(e)) return null;
  const models = runnerModels(env);
  return models?.embed ? { models } : null;
}

/** Does this runner embed from events (real models, one of which can embed)? */
export function embedsFromEvents(env: object): boolean {
  return embedder(env) !== null;
}

/** Embeds the records a batch of events changed. Never throws (failures are queued for the cron). */
export async function embedFromEvents(
  env: EmbedEnv,
  messages: readonly AutomationQueueMessage[],
): Promise<void> {
  const changes = messages.flatMap((m) => (m.kind === "record" ? m.changes : []));
  if (!changes.length) return;
  const found = embedder(env);
  if (!found) return;
  try {
    await embedRecordEvents(
      { db: env.DB, models: found.models, vectors: pgvectorStore(env.DB) },
      changes,
    );
  } catch (error) {
    console.error("embedding from events failed", error);
  }
}
