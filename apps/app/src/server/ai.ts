// In-app AI for cos-app (ADRs 0150-0155, stage 71): the model role registry on Amazon Bedrock, the
// vector store (pgvector in the client's schema), usage counting, and the post-commit hook that
// drains the embedding queue.
//
// Without Bedrock (AI_BEDROCK) and no other provider configured there is no model runner and AI
// features say "AI is not configured"; search is then by text only. AI_FAKE_MODEL=true (local dev
// and e2e only) answers every role with deterministic stand-ins and keeps vectors in memory, since
// their vectors mean nothing.
import { waitUntil } from "cloudflare:workers";
import {
  type AdjudicatorDeps,
  type AiEnv,
  adjudicatePendingAction,
  backfillEmbeddingQueue,
  bedrockOn,
  type CommitEvent,
  clientScopesHeld,
  devJudge,
  drainAllEmbeddings,
  fakeModels,
  type InvocationContext,
  type Judge,
  judgeFor,
  judgeHasKey,
  judgeRoute,
  loadAiSettings,
  loadJudgeSettings,
  type ModelRunner,
  memoryVectorStore,
  modelRunnerFromEnv,
  pgvectorStore,
  platformAiAllowed,
  type QueuedEvent,
  usageModelOptions,
  type VectorStore,
} from "@composable-os/core";
import { type CrmDb, databaseOf } from "@composable-os/db";
import { voiceContextFor } from "./assistant/voice.ts";
import { clientKeyOf } from "./client-key.ts";
import { bothCommitHooks, type LiveEnv, liveCommitHook } from "./live/index.ts";

export interface AiAppEnv extends AiEnv {
  /** "true": stand-in speech providers (local dev and e2e only), like AI_FAKE_MODEL. */
  AI_FAKE_VOICE?: string;
}

// The in-memory stand-in, one per environment (stage 66 step 5, ADR 0617): it holds records'
// vectors, and on a many-client host each client's environment is its own object.
const devVectors = new WeakMap<object, VectorStore>();
/** What a per-environment value is kept under: a client's environment, or one for a single client. */
/** The embedding drain's one slot on a deployment that serves one client. */
const SINGLE_CLIENT = {};

/**
 * The vector store: `core_vectors` in the client's own schema (pgvector, stage 71), or, with the
 * stand-in models (local dev and e2e), one in memory, since their vectors mean nothing.
 */
export function vectorStoreFor(env: AiAppEnv, db: CrmDb): VectorStore {
  if (!usesStandIns(env)) return pgvectorStore(db);
  let store = devVectors.get(clientKeyOf(env));
  if (!store) {
    store = memoryVectorStore();
    devVectors.set(clientKeyOf(env), store);
  }
  return store;
}

/** Local dev and e2e: the stand-in models answer every role (AI_FAKE_MODEL). */
function usesStandIns(env: AiAppEnv): boolean {
  return env.AI_FAKE_MODEL === "true" && !bedrockOn(env);
}

/** The registry-backed model runner, reading admin overrides from the database once per runner. */
export function modelsFor(env: AiAppEnv, db: CrmDb): ModelRunner | undefined {
  return modelRunnerFromEnv(env, {
    loadSettings: () => loadAiSettings(db.query),
    fakes: fakeModels(),
    // Hosted plans (ADR 0211): Bedrock only while the plan's allowance lasts; the operator's keys
    // always.
    platformAi: () => platformAiAllowed(db.query),
    // Every call's tokens, counted in the client's database for Settings → AI (stage 71).
    ...usageModelOptions(db.query, schedule),
  });
}

/**
 * The judge (ADR 0230): Jev when TYPESAFE_API_KEY is set,
 * otherwise off with no network call. The placement switches are read from the database at most once, and
 * only when a placement first asks: building it costs nothing.
 */
export function judgeOf(env: AiAppEnv, db: CrmDb): Judge {
  // Local dev and e2e only, as fakeModels: a keyword stand-in for authoring.intent, so the
  // approval screen's intent check works without TypeSafe. Never with a real key or Bedrock.
  if (usesStandIns(env) && !judgeRoute(env).ready) return devJudge;
  return judgeFor(env, { loadSettings: () => loadJudgeSettings(db.query) });
}

/** waitUntil when inside a request; outside one (tests, crons) the promise just runs. */
function schedule(work: Promise<unknown>) {
  try {
    waitUntil(work);
  } catch {
    // Outside a request: the promise still runs.
  }
}

/** What operations see of the AI environment: which keys exist, never their values. */
export function aiEnvView(env: AiAppEnv): AiEnv {
  const view: AiEnv = {
    // Whether Bedrock is on, never the AWS keys.
    ...(bedrockOn(env) ? { AI_BEDROCK: "true" } : {}),
    ...(env.AI_MODEL_ROLES ? { AI_MODEL_ROLES: env.AI_MODEL_ROLES } : {}),
    ...(env.AI_PROVIDERS ? { AI_PROVIDERS: env.AI_PROVIDERS } : {}),
    // The builder's monthly allowance (stage 87 step 7): the operator's, never the business's.
    ...(env.COS_BUILD_MONTHLY_USD ? { COS_BUILD_MONTHLY_USD: env.COS_BUILD_MONTHLY_USD } : {}),
    ...(env.AI_FAKE_MODEL ? { AI_FAKE_MODEL: env.AI_FAKE_MODEL } : {}),
    // The judge's key, as "set" only (ADR 0230, ADR 0151).
    ...(env.TYPESAFE_API_KEY ? { TYPESAFE_API_KEY: "set" } : {}),
    ...(env.JUDGE_PLACEMENTS ? { JUDGE_PLACEMENTS: env.JUDGE_PLACEMENTS } : {}),
    ...(env.JUDGE_HOSTED ? { JUDGE_HOSTED: env.JUDGE_HOSTED } : {}),
  };
  for (const [key, value] of Object.entries(env)) {
    if (key.startsWith("AI_KEY_") && value) (view as Record<string, unknown>)[key] = "set";
  }
  return view;
}

// One drain at a time per database (stage 66 step 5, ADR 0617): a client's writes schedule a
// round of its own drain, never one of another client's.
const drains = new WeakMap<object, { draining: Promise<void> | null; again: boolean }>();

/**
 * The post-commit hook (ADR 0154): when a write queued records for embedding, drain the queue in
 * the background after the response. One drain at a time per isolate; writes during a drain
 * schedule one more round. The cron catches up whatever this misses.
 */
export function embeddingHook(
  db: CrmDb,
  models: ModelRunner | undefined,
  vectors: VectorStore | undefined,
): ((event: CommitEvent) => void) | undefined {
  if (!models?.embed || !vectors) return undefined;
  const database = clientScopesHeld() ? databaseOf(db) : SINGLE_CLIENT;
  return (event) => {
    if (!event.embeddingsQueued) return;
    let drain = drains.get(database);
    if (!drain) {
      drain = { draining: null, again: false };
      drains.set(database, drain);
    }
    const held = drain;
    if (held.draining) {
      held.again = true;
      return;
    }
    const run = async () => {
      do {
        held.again = false;
        await drainAllEmbeddings({ db, models, vectors }, 5);
      } while (held.again);
    };
    held.draining = run()
      .catch((error: unknown) => console.error("embedding drain failed", error))
      .finally(() => {
        held.draining = null;
      });
    try {
      waitUntil(held.draining);
    } catch {
      // Outside a request (tests): the promise still runs.
    }
  };
}

/**
 * The cron catch-up (every 10 minutes): the one-time backfill of records that existed before
 * semantic search, then whatever the post-commit drains missed or failed.
 */
export async function runEmbeddingCatchUp(env: AiAppEnv, db: CrmDb, now = new Date()) {
  const models = modelsFor(env, db);
  const vectors = vectorStoreFor(env, db);
  if (!models?.embed) return null;
  const backfill = await backfillEmbeddingQueue(db, now.toISOString());
  const drained = await drainAllEmbeddings({ db, models, vectors }, 20);
  return { backfill, drained };
}

/** The 10-minute cron's entry: the catch-up over this Worker's database. Never throws. */
export async function runEmbeddingCron(env: AiAppEnv & { DB: CrmDb }) {
  try {
    const result = await runEmbeddingCatchUp(env, env.DB);
    if (result?.drained.taken || result?.backfill.queued) {
      console.log(
        `embeddings: backfill queued ${result.backfill.queued}, embedded ${result.drained.embedded}, ` +
          `deleted ${result.drained.deleted}, unchanged ${result.drained.unchanged}`,
      );
    }
    return result;
  } catch (error) {
    console.error("embedding catch-up failed", error);
    return null;
  }
}

/**
 * The post-queue hook (ADR 0204): when the review path queued a pending action, the policy
 * adjudicator judges it in the background after the response, with the caller's context minus the
 * caller. With the adjudicator off that is one settings read and nothing else. The 10-minute
 * cron's sweep catches up whatever this misses.
 */
export function adjudicationHook(): (event: QueuedEvent, ctx: InvocationContext) => void {
  return (event, ctx) => {
    const {
      actor: _actor,
      user: _user,
      origin: _origin,
      approval: _approval,
      reason: _reason,
      grantedPermissions: _granted,
      extension: _extension,
      simulate: _simulate,
      onQueued: _onQueued,
      ...deps
    } = ctx;
    const run = adjudicatePendingAction(deps satisfies AdjudicatorDeps, event.actionId);
    try {
      waitUntil(run);
    } catch {
      // Outside a request (tests): the promise still runs.
    }
  };
}

/** The AI part of an InvocationContext. */
export function aiContextFor(env: AiAppEnv, db: CrmDb) {
  const models = modelsFor(env, db);
  // No embed role, no vectors: search is full-text and similar records are unavailable.
  const vectors = models?.embed ? vectorStoreFor(env, db) : undefined;
  // The embedding drain, and the client's live room told what a commit changed (ADR 1030).
  const onCommitted = bothCommitHooks(
    embeddingHook(db, models, vectors),
    liveCommitHook(env as LiveEnv),
  );
  // With real models and the client's vectors, the runner's events consumer embeds committed
  // changes (ADR 0154 amendment); the in-memory dev store is filled here instead.
  const viaEvents = Boolean(!usesStandIns(env) && models?.embed);
  const judge = judgeOf(env, db);
  return {
    ...(models ? { models } : {}),
    judge,
    ...(vectors ? { vectors } : {}),
    ...(viaEvents ? { embedViaEvents: true } : {}),
    ...(onCommitted ? { onCommitted } : {}),
    // The adjudicator can review with the `review` role or with Jev (ADR 0233).
    ...(models || judgeHasKey(judge) ? { onQueued: adjudicationHook() } : {}),
    aiEnv: aiEnvView(env),
    ...voiceContextFor(env, db),
  };
}
