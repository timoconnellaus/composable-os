// Running model roles (ADR 0009, ADR 0150, stage 71). The registry (roles.ts) says which provider
// and model serve a role; this turns that into a call through the AI SDK (`ai`):
// - Amazon Bedrock (`@ai-sdk/amazon-bedrock`): Converse and InvokeModel, signed with SigV4 as the
//   box's role (instance credentials, refreshed before they expire) or with AWS keys in the
//   environment. Each call goes to the region of its model's route (roles.ts `bedrockRoute`): the
//   Australian profile or the model in Sydney, otherwise the US profile.
// - Every other provider: OpenAI-compatible (@ai-sdk/openai-compatible), at the provider's own URL,
//   with the key the operator set as a secret (AI_KEY_<PROVIDER>, stage 70's secret command).
// Every call's tokens are reported (`recordUsage`): usage.ts counts them per day, role and
// provider, which is what Settings → AI shows. Nothing here reads or writes a key in the database.

import { createAmazonBedrock } from "@ai-sdk/amazon-bedrock";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { JSONObject } from "@ai-sdk/provider";
import { type AwsCredentialProvider, awsCredentialProvider } from "@composable-os/aws";
import { host } from "@composable-os/hosts/active";
import {
  embedMany,
  generateText,
  jsonSchema,
  type LanguageModel,
  type LanguageModelMiddleware,
  NoObjectGeneratedError,
  Output,
  wrapLanguageModel,
} from "ai";
import { redactError, redactorForEnv } from "./redact.ts";
import {
  assertCapable,
  capabilitiesOf,
  catalogueModel,
  isSpeechRole,
  type ModelCapabilities,
  type ModelPricing,
  type ModelRef,
  type ModelRole,
  modelPricing,
  PROVIDER_INFO,
  type ProviderId,
  parseRoleLayer,
  type ResolvedRole,
  type RoleLayer,
  resolveRoles,
  routeOf,
  type Thinking,
  VECTOR_DIMENSIONS,
} from "./roles.ts";
import { AI_OFF_MESSAGE, type AiSwitchEnv, aiOff } from "./switch.ts";

export interface ModelMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ModelRunResult {
  text: string;
  /** The model that answered (`fake` for the local stand-in). */
  model: string;
  provider?: ProviderId | "fake";
  /** True when the primary failed and the fallback answered. */
  fellBack?: boolean;
  /** Why generation stopped ("stop", "length", …), when the provider says. */
  finishReason?: string;
}

export interface EmbedResult {
  vectors: number[][];
  model: string;
  dimensions: number;
}

export interface ModelRunOptions {
  maxTokens?: number;
  /**
   * Ask for a JSON object (JSON mode: `response_format: json_object` on OpenAI-compatible
   * providers, a JSON tool on Bedrock). The reply is still text: callers parse and
   * validate it, since JSON mode does not guarantee their shape (ADR 0204).
   */
  json?: boolean;
}

/** Runs model roles. Operations get one as `ctx.models` when the deployment has AI. */
export interface ModelRunner {
  run(
    role: ModelRole,
    messages: readonly ModelMessage[],
    options?: ModelRunOptions,
  ): Promise<ModelRunResult>;
  /** The `embed` role. */
  embed?(texts: readonly string[]): Promise<EmbedResult>;
  /** The resolved registry, for Settings → AI. */
  roles?(): Promise<Record<ModelRole, ResolvedRole>>;
  /** Runs one role against an explicit model (Settings → AI "Test"), without fallback. */
  test?(role: ModelRole, ref?: ModelRef): Promise<ModelRunResult>;
  /**
   * Cuts every credential this runner holds (in every form a provider may echo) out of `text`
   * (redact.ts). Every error the runner throws is already redacted; a caller of `chatModels`
   * applies this to the errors its own calls raise.
   */
  redact?(text: string): string;
  /**
   * AI SDK language models for a role, primary first then its fallback, for callers that drive
   * the model themselves (the assistant's tool loop, stage 7b). Each carries the provider options
   * the runner would send.
   */
  chatModels?(role: ModelRole): Promise<ChatModel[]>;
}

/** A role's resolved settings (ADR 0351): output limit, temperature and thinking. */
export interface RoleParams {
  maxTokens: number;
  /** Left out for a model that refuses one (`noTemperature` in the catalogue). */
  temperature?: number | undefined;
  thinking?: Thinking | undefined;
}

/** A role's settings as one model takes them: no temperature for a model that refuses one. */
function paramsForModel(ref: ModelRef, params: RoleParams): RoleParams {
  if (!catalogueModel(ref.provider, ref.model)?.noTemperature) return params;
  const { temperature: _dropped, ...rest } = params;
  return rest;
}

/** One model for a role, ready for the AI SDK's generateText / streamText. */
export interface ChatModel {
  model: LanguageModel;
  provider: ProviderId | "fake";
  modelId: string;
  params: RoleParams;
  /**
   * The model's prices for the compaction planner (ADR 0341, ADR 0351), cache prices filled in
   * (unknown: cached priced as uncached); null when the model's prices are unknown.
   */
  pricing: ModelPricing | null;
  /** The model's context window in tokens (0 for the local stand-in). */
  contextTokens: number;
  /** Provider options to pass to the AI SDK call (DeepSeek's thinking switch, …). */
  providerOptions?: Record<string, JSONObject>;
  /**
   * The runner's redactor (redact.ts): what a caller applies to this model's error text before
   * it shows, logs, stores or sends it to a model again.
   */
  redact?: (text: string) => string;
}

export class AiNotConfiguredError extends Error {
  override name = "AiNotConfiguredError";
}

/**
 * The hosted plan's AI allowance is used up (ADR 0211): models the fleet pays for (Bedrock) are
 * refused, while a provider the operator set a key for and MCP keep working. Adapters map it to a
 * `plan_limit` operation error.
 */
export class AiAllowanceError extends AiNotConfiguredError {
  override name = "AiAllowanceError";
  constructor() {
    super(
      "Your plan's AI allowance or credit is used up. AI apps connected over MCP still work. " +
        `Add credit or upgrade at ${host.billingUrl}`,
    );
  }
}

/** The admin layer stored in core_settings (`ai_settings`): settings only, never keys. */
export interface AiAdminSettings {
  roles: RoleLayer;
}

export const EMPTY_AI_SETTINGS: AiAdminSettings = { roles: {} };

/** What the runner reads from the environment. Keys are secrets, never vars. */
export interface AiEnv extends AiSwitchEnv {
  /**
   * "true": the host may call Bedrock, as the box's role (stage 70 grants it the catalogue's
   * models and profiles) or with the AWS keys below. Set by the deploy; off in local development,
   * where the stand-ins answer (AI_FAKE_MODEL).
   */
  AI_BEDROCK?: string;
  /** AWS keys, when Bedrock is called with keys rather than the box's role (a developer's run). */
  AWS_ACCESS_KEY_ID?: string;
  AWS_SECRET_ACCESS_KEY?: string;
  AWS_SESSION_TOKEN?: string;
  /** The fleet's host-role credentials file on the box (stage 70), in place of the box's role. */
  COS_AWS_CREDENTIALS_FILE?: string;
  /** Deploy config: a JSON role layer (shipped defaults → this → admin overrides). */
  AI_MODEL_ROLES?: string;
  /** Deploy config: JSON `{ "<provider>": { "baseURL": "…" } }` for openai-compatible. */
  AI_PROVIDERS?: string;
  /**
   * The builder's monthly allowance in US dollars (stage 87 step 7): on a host of many clients the
   * operator's client setting; none, the host definition's `buildMonthlyUsd` (`buildMonthlyLimit`).
   */
  COS_BUILD_MONTHLY_USD?: string;
  /** "true": deterministic stand-ins for Bedrock's roles when Bedrock is off (dev / e2e). */
  AI_FAKE_MODEL?: string;
  /** Secrets: provider keys (ADR 0151), one per provider that needs one. */
  AI_KEY_OPENAI?: string;
  AI_KEY_GOOGLE?: string;
  AI_KEY_OPENROUTER?: string;
  AI_KEY_DEEPSEEK?: string;
  AI_KEY_ANTHROPIC?: string;
  AI_KEY_CUSTOM?: string;
  /** Speech-to-text and text-to-speech (ADR 0349): voice is off until it is set. */
  AI_KEY_ASSEMBLYAI?: string;
  /**
   * The judge (ADR 0230), beside the registry: TypeSafe's key as a secret, and the deploy layer of
   * its placement switches (JSON). Operations see "set" for the key, never its value (aiEnvView).
   */
  TYPESAFE_API_KEY?: string;
  JUDGE_PLACEMENTS?: string;
  /** "true" on a hosted (SaaS) deployment: the judge's record-content placements stay off. */
  JUDGE_HOSTED?: string;
  /**
   * The client's Turnstile secret, seen by operations as "set" only (`aiEnvView`): read for the
   * residency statement (`residency.get`). The check itself is the intake runtime's.
   */
  TURNSTILE_SECRET_KEY?: string;
}

export interface ModelRunnerOptions {
  env: AiEnv;
  /** Loads the admin layer (one database read, once per runner). */
  loadSettings?: () => Promise<AiAdminSettings>;
  /** Used for every non-binding HTTP call (tests pass a fake). */
  fetch?: typeof fetch;
  /** Stand-ins used when AI_FAKE_MODEL is "true" and Bedrock is off. */
  fakes?: FakeModels;
  /**
   * Hosted plans (ADR 0211): may calls use the models the fleet pays for (Bedrock)? False → those
   * calls throw AiAllowanceError; a provider the operator set a key for still runs. Absent:
   * allowed. Asked once per call that needs a fleet-paid model (the caller caches the answer).
   */
  platformAi?: () => Promise<boolean>;
  /** Bedrock's credentials (tests pass a fixed one); by default the environment's or the box's. */
  awsCredentials?: AwsCredentialProvider;
  /**
   * Called after every model call with its token usage: usage.ts adds it to the day's count, which
   * Settings → AI shows (stage 71: there is no gateway to read it from).
   */
  recordUsage?: (usage: ModelUsage) => void;
}

/** One call's token usage, as recordUsage receives it. */
export interface ModelUsage {
  role: ModelRole;
  provider: ProviderId;
  model: string;
  /** Paid for by the fleet (Bedrock), or by the operator's own key at another provider. */
  billed: boolean;
  tokensIn: number;
  tokensOut: number;
}

/** Deterministic stand-ins per role, for local dev, e2e and tests. */
export interface FakeModels {
  run(role: ModelRole, messages: readonly ModelMessage[]): Promise<string> | string;
  embed(texts: readonly string[]): number[][];
  /** A scripted language model for tool-using roles (the assistant), when there is one. */
  chat?(role: ModelRole): LanguageModel | undefined;
  /** The scripted model's prices and window, for the compaction planner (ADR 0341). */
  chatInfo?(): { pricing: ModelPricing | null; contextTokens: number };
}

/** A provider key from the environment (a secret the operator set), by secret name. */
export function keyFromEnv(env: AiEnv, secretName: string | undefined): string | undefined {
  if (!secretName) return undefined;
  const value = (env as Record<string, unknown>)[secretName];
  return typeof value === "string" && value ? value : undefined;
}

interface ProviderConfig {
  baseURL?: string;
}

function providerConfig(env: AiEnv): Partial<Record<ProviderId, ProviderConfig>> {
  try {
    const value = JSON.parse(env.AI_PROVIDERS || "{}") as unknown;
    return value && typeof value === "object" ? (value as Record<ProviderId, ProviderConfig>) : {};
  } catch {
    return {};
  }
}

/** Is Bedrock on here: the deploy says so, or AWS keys are in the environment? Never with AI off. */
export function bedrockOn(env: AiEnv): boolean {
  if (aiOff(env)) return false;
  return (
    env.AI_BEDROCK?.trim().toLowerCase() === "true" ||
    Boolean(env.AWS_ACCESS_KEY_ID?.trim() && env.AWS_SECRET_ACCESS_KEY?.trim())
  );
}

/** OpenAI-compatible providers that take `reasoning_effort` for a thinking level (ADR 0351). */
const REASONING_EFFORT_PROVIDERS = new Set<ProviderId>([
  "openai",
  "openrouter",
  "google",
  "openai-compatible",
]);

/**
 * Request body fields for a role's params that the AI SDK has no option for, per provider
 * (ADR 0351): DeepSeek's thinking switch (a level turns it on), and `reasoning_effort` for a
 * thinking level on other OpenAI-compatible providers. The OpenAI-compatible provider copies
 * unknown provider options into the body. Providers without a switch get nothing.
 */
export function providerBody(
  provider: ProviderId,
  params: { thinking?: Thinking | undefined },
): Record<string, JSONObject> | undefined {
  const thinking = params.thinking;
  if (thinking === undefined) return undefined;
  if (provider === "deepseek") {
    return { [provider]: { thinking: { type: thinking === false ? "disabled" : "enabled" } } };
  }
  if (typeof thinking === "string" && REASONING_EFFORT_PROVIDERS.has(provider)) {
    // The provider reads `reasoningEffort` under its camel-cased name and sends `reasoning_effort`.
    const key = provider.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
    return { [key]: { reasoningEffort: thinking } };
  }
  return undefined;
}

export function secretFor(provider: ProviderId): string | undefined {
  return PROVIDER_INFO[provider].secretName;
}

/**
 * Where a provider's credential comes from: the host's role or AWS keys (Bedrock), or a secret the
 * operator set (every other provider).
 */
export type KeySource = "role" | "secret";

/**
 * Is a call with this credential paid for by the fleet, and so subject to the plan's AI allowance
 * (ADR 0211)? Bedrock is; a provider keyed by the operator's own secret is not.
 */
export function platformPaid(keySource: KeySource | undefined): boolean {
  return keySource === "role";
}

/** Is a provider usable in this environment (Bedrock on, or a key and a base URL)? */
export function providerStatus(
  env: AiEnv,
  provider: ProviderId,
): { ready: boolean; reason?: string; keySource?: KeySource } {
  if (aiOff(env)) return { ready: false, reason: AI_OFF_MESSAGE };
  if (provider === "bedrock") {
    if (bedrockOn(env)) return { ready: true, keySource: "role" };
    if (env.AI_FAKE_MODEL === "true") return { ready: true, keySource: "role" };
    return { ready: false, reason: "Amazon Bedrock is not on here (AI_BEDROCK)" };
  }
  const info = PROVIDER_INFO[provider];
  const base = providerConfig(env)[provider]?.baseURL ?? info.baseURL;
  if (!base) return { ready: false, reason: `No base URL: set AI_PROVIDERS.${provider}.baseURL` };
  if (keyFromEnv(env, info.secretName)) return { ready: true, keySource: "secret" };
  return { ready: false, reason: `No key: the operator sets the secret ${info.secretName}` };
}

/**
 * The fleet's host role (its credentials file on the box, stage 70) or the box's role, shared by
 * every runner: its credentials are read once and refreshed before they expire. Only the
 * deployment's own role, nothing of a client's.
 */
let instanceRole: AwsCredentialProvider | undefined;

/**
 * The host's own AWS credentials, handed over once at start by a host that has them (the Node host
 * on the fleet's box, stage 70). A client's environment never carries the host's credentials file
 * (it is a HOST name, client-env-names.ts), so without this every model call made for a client
 * would fall back to the instance metadata service, which the box keeps from its containers.
 */
export function setHostAwsCredentials(provider: AwsCredentialProvider): void {
  instanceRole = provider;
}

function bedrockCredentials(options: ModelRunnerOptions): AwsCredentialProvider {
  if (options.awsCredentials) return options.awsCredentials;
  const { env } = options;
  if (env.AWS_ACCESS_KEY_ID?.trim() || options.fetch) {
    return awsCredentialProvider({ env, ...(options.fetch ? { fetch: options.fetch } : {}) });
  }
  const file = env.COS_AWS_CREDENTIALS_FILE?.trim();
  instanceRole ??= awsCredentialProvider(file ? { env: { COS_AWS_CREDENTIALS_FILE: file } } : {});
  return instanceRole;
}

/** A Bedrock client for one route's region. */
function bedrock(options: ModelRunnerOptions, region: string) {
  const credentials = bedrockCredentials(options);
  return createAmazonBedrock({
    region,
    credentialProvider: credentials,
    ...(options.fetch ? { fetch: options.fetch } : {}),
  });
}

/** The Bedrock route for a ref, or a "not configured" error saying why there is none. */
function bedrockRouteFor(ref: ModelRef) {
  const route = routeOf(ref);
  if (!route) {
    throw new AiNotConfiguredError(
      `Amazon Bedrock: ${ref.model} has no Australian or US profile and is not in Sydney`,
    );
  }
  return route;
}

/**
 * An OpenAI-compatible client for a provider other than Bedrock, at its own URL, with the key the
 * operator set as a secret.
 */
function openAiCompatible(options: ModelRunnerOptions, ref: ModelRef) {
  const { env } = options;
  const info = PROVIDER_INFO[ref.provider];
  const status = providerStatus(env, ref.provider);
  if (!status.ready) throw new AiNotConfiguredError(`${info.label}: ${status.reason}`);
  const baseURL = (providerConfig(env)[ref.provider]?.baseURL ?? info.baseURL ?? "").replace(
    /\/+$/,
    "",
  );
  const key = keyFromEnv(env, info.secretName);
  return createOpenAICompatible({
    // The name is also the provider-options key that body fields come from (providerBody).
    name: ref.provider,
    baseURL,
    ...(key ? { apiKey: key } : {}),
    ...(options.fetch ? { fetch: options.fetch } : {}),
  });
}

function languageModel(options: ModelRunnerOptions, role: ModelRole, ref: ModelRef): LanguageModel {
  let model: Exclude<LanguageModel, string>;
  if (ref.provider === "bedrock") {
    const status = providerStatus(options.env, "bedrock");
    if (!status.ready) throw new AiNotConfiguredError(`AI is not configured: ${status.reason}`);
    const route = bedrockRouteFor(ref);
    model = bedrock(options, route.region).languageModel(route.modelId);
  } else {
    model = openAiCompatible(options, ref).chatModel(ref.model);
  }
  const record = options.recordUsage;
  if (!record) return model;
  const billed = platformPaid(providerStatus(options.env, ref.provider).keySource);
  return wrapLanguageModel({
    model,
    middleware: usageMiddleware((tokensIn, tokensOut) =>
      record({ role, provider: ref.provider, model: ref.model, billed, tokensIn, tokensOut }),
    ),
  });
}

/** Reports each call's token usage, generated or streamed. Never fails the call. */
function usageMiddleware(report: (tokensIn: number, tokensOut: number) => void) {
  const safe = (usage: unknown) => {
    try {
      const u = usage as {
        inputTokens?: number | { total?: number | undefined };
        outputTokens?: number | { total?: number | undefined };
      } | null;
      const count = (v: number | { total?: number | undefined } | undefined) =>
        (typeof v === "number" ? v : v?.total) ?? 0;
      report(count(u?.inputTokens), count(u?.outputTokens));
    } catch (error) {
      console.warn("AI usage could not be recorded", error);
    }
  };
  const middleware: LanguageModelMiddleware = {
    async wrapGenerate({ doGenerate }) {
      const result = await doGenerate();
      safe(result.usage);
      return result;
    },
    async wrapStream({ doStream }) {
      const { stream, ...rest } = await doStream();
      return {
        ...rest,
        stream: stream.pipeThrough(
          new TransformStream({
            transform(chunk, controller) {
              if (chunk.type === "finish") safe(chunk.usage);
              controller.enqueue(chunk);
            },
          }),
        ),
      };
    },
  };
  return middleware;
}

function embeddingModel(options: ModelRunnerOptions, ref: ModelRef) {
  if (ref.provider === "bedrock") {
    const status = providerStatus(options.env, "bedrock");
    if (!status.ready) throw new AiNotConfiguredError(`AI is not configured: ${status.reason}`);
    const route = bedrockRouteFor(ref);
    return bedrock(options, route.region).embedding(route.modelId);
  }
  return openAiCompatible(options, ref).textEmbeddingModel(ref.model);
}

/**
 * Bedrock's embedding options: Titan V2 and Nova make vectors of a size asked for, so the embed
 * role always asks for the stored size, normalised (cosine).
 */
function embedOptions(ref: ModelRef): Record<string, JSONObject> | undefined {
  if (ref.provider !== "bedrock") return undefined;
  const dimensions = capabilitiesOf(ref)?.dimensions ?? VECTOR_DIMENSIONS;
  return { bedrock: { dimensions, normalize: true } };
}

const MAX_PROMPT_CHARS = 60_000;

/** JSON mode with no shape: any JSON object (see ModelRunOptions.json). */
const JSON_OBJECT_OUTPUT = Output.object({
  schema: jsonSchema<Record<string, unknown>>({ type: "object" }),
});

/** Is this runner backed by the deterministic stand-ins? */
function useFakes(options: ModelRunnerOptions): boolean {
  if (aiOff(options.env)) return false;
  return !bedrockOn(options.env) && options.env.AI_FAKE_MODEL === "true" && Boolean(options.fakes);
}

/** The stand-ins answer Bedrock's roles. */
const fakeable = (provider: ProviderId) => provider === "bedrock";

/** Speech roles move audio over their own connections (ADR 0349), never through the text runner. */
function assertTextRole(role: ModelRole): void {
  if (isSpeechRole(role)) {
    throw new AiNotConfiguredError(`The ${role} role is speech, not text: it has no text model`);
  }
}

/**
 * The registry-backed model runner. Roles resolve lazily (deploy config from env, the admin layer
 * from `loadSettings`, once). A call tries the role's model, then its fallback once.
 */
export function createModelRunner(options: ModelRunnerOptions): ModelRunner {
  let settingsPromise: Promise<AiAdminSettings> | undefined;
  const settings = () => {
    settingsPromise ??= (options.loadSettings?.() ?? Promise.resolve(EMPTY_AI_SETTINGS)).catch(
      () => EMPTY_AI_SETTINGS,
    );
    return settingsPromise;
  };
  const resolved = async () => {
    const s = await settings();
    return resolveRoles({ deploy: parseRoleLayer(options.env.AI_MODEL_ROLES), admin: s.roles });
  };

  // ADR 0211: the models the fleet pays for (Bedrock) need the plan's AI allowance. Checked before
  // every call, fallbacks included, so a fallback never reaches a blocked model. A provider the
  // operator set a key for is never blocked.
  const assertPlatformAllowed = async (ref: ModelRef): Promise<void> => {
    if (!options.platformAi) return;
    const status = providerStatus(options.env, ref.provider);
    // Not ready: the call fails with its own "not configured" reason.
    if (!status.ready || !platformPaid(status.keySource)) return;
    if (!(await options.platformAi())) throw new AiAllowanceError();
  };

  const generate = async (
    role: ModelRole,
    ref: ModelRef & { capabilities?: ModelCapabilities },
    messages: readonly ModelMessage[],
    roleParams: RoleParams,
    json = false,
  ): Promise<ModelRunResult> => {
    const params = paramsForModel(ref, roleParams);
    await assertPlatformAllowed(ref);
    if (useFakes(options) && fakeable(ref.provider)) {
      const text = await (options.fakes as FakeModels).run(role, messages);
      return { text: text.trim(), model: "fake", provider: "fake" };
    }
    // AI SDK 7 takes system text as `instructions`, the rest as messages.
    const system = messages.filter((m) => m.role === "system").map((m) => m.content);
    const providerOptions = providerBody(ref.provider, params);
    const call = generateText({
      model: languageModel(options, role, ref),
      ...(system.length ? { instructions: system.join("\n\n").slice(0, MAX_PROMPT_CHARS) } : {}),
      messages: messages
        .filter((m) => m.role !== "system")
        .map((m) => ({
          role: m.role as "user" | "assistant",
          content: m.content.slice(0, MAX_PROMPT_CHARS),
        })),
      maxOutputTokens: params.maxTokens,
      ...(params.temperature !== undefined ? { temperature: params.temperature } : {}),
      maxRetries: 1,
      ...(providerOptions ? { providerOptions } : {}),
      ...(json ? { output: JSON_OBJECT_OUTPUT } : {}),
    });
    try {
      const result = await call;
      return {
        text: result.text.trim(),
        model: ref.model,
        provider: ref.provider,
        finishReason: result.finishReason,
      };
    } catch (error) {
      // JSON mode: a reply that is not a JSON object still comes back as text, for the caller to
      // validate (and repair or reject).
      if (!json || !NoObjectGeneratedError.isInstance(error)) throw error;
      return {
        text: (error.text ?? "").trim(),
        model: ref.model,
        provider: ref.provider,
        ...(error.finishReason ? { finishReason: error.finishReason } : {}),
      };
    }
  };

  const embedWith = async (ref: ModelRef, texts: readonly string[]): Promise<EmbedResult> => {
    await assertPlatformAllowed(ref);
    if (useFakes(options) && fakeable(ref.provider)) {
      const vectors = (options.fakes as FakeModels).embed(texts);
      return { vectors, model: "fake", dimensions: vectors[0]?.length ?? 0 };
    }
    const providerOptions = embedOptions(ref);
    const { embeddings, usage } = await embedMany({
      model: embeddingModel(options, ref),
      values: [...texts],
      maxRetries: 1,
      maxParallelCalls: 2,
      ...(providerOptions ? { providerOptions } : {}),
    });
    if (options.recordUsage) {
      const status = providerStatus(options.env, ref.provider);
      try {
        options.recordUsage({
          role: "embed",
          provider: ref.provider,
          model: ref.model,
          billed: platformPaid(status.keySource),
          tokensIn: usage?.tokens ?? 0,
          tokensOut: 0,
        });
      } catch (error) {
        console.warn("AI usage could not be recorded", error);
      }
    }
    return { vectors: embeddings, model: ref.model, dimensions: embeddings[0]?.length ?? 0 };
  };

  const chatModelFor = async (
    role: ModelRole,
    ref: ModelRef,
    roleParams: RoleParams,
  ): Promise<ChatModel | null> => {
    const params = paramsForModel(ref, roleParams);
    if (useFakes(options) && fakeable(ref.provider)) {
      const fake = options.fakes?.chat?.(role);
      return fake
        ? {
            model: fake,
            provider: "fake",
            modelId: "fake",
            params,
            pricing: options.fakes?.chatInfo?.().pricing ?? null,
            contextTokens: options.fakes?.chatInfo?.().contextTokens ?? 0,
          }
        : null;
    }
    const providerOptions = providerBody(ref.provider, params);
    return {
      model: languageModel(options, role, ref),
      provider: ref.provider,
      modelId: ref.model,
      params,
      pricing: modelPricing(ref),
      contextTokens: capabilitiesOf(ref)?.contextTokens ?? 0,
      redact: (text: string) => redact(text),
      ...(providerOptions ? { providerOptions } : {}),
    };
  };

  // The one redactor of provider text for this runner's credentials (redact.ts): every error that
  // leaves it, and each chat model it hands out, carries it.
  const redact = redactorForEnv(options.env);
  const clean = (error: unknown) => redactError(error, redact);

  return {
    redact,
    roles: resolved,
    async chatModels(role) {
      assertTextRole(role);
      const config = (await resolved())[role];
      const out: ChatModel[] = [];
      const primary = await chatModelFor(role, config, config.params);
      if (primary) out.push(primary);
      if (config.fallback) {
        try {
          const fallback = await chatModelFor(role, config.fallback, config.params);
          if (fallback) out.push(fallback);
        } catch (error) {
          if (!out.length) throw error;
        }
      }
      if (!out.length) throw new AiNotConfiguredError(`No model is available for ${role}`);
      return out;
    },
    async run(role, messages, runOptions = {}) {
      assertTextRole(role);
      const config = (await resolved())[role];
      const params = {
        ...config.params,
        maxTokens: runOptions.maxTokens ?? config.params.maxTokens,
      };
      const json = runOptions.json === true;
      try {
        return await generate(role, config, messages, params, json);
      } catch (error) {
        // A primary blocked by the plan (AiAllowanceError) may still fall back to a keyed model;
        // the fallback is checked the same way. Other "not configured" errors stop here.
        if (!config.fallback) throw clean(error);
        if (error instanceof AiNotConfiguredError && !(error instanceof AiAllowanceError)) {
          throw error;
        }
        console.warn(
          `model role ${role}: ${config.model} failed, trying the fallback`,
          clean(error).message,
        );
        try {
          const result = await generate(role, config.fallback, messages, params, json);
          return { ...result, fellBack: true };
        } catch (fallbackError) {
          throw clean(fallbackError);
        }
      }
    },
    async embed(texts) {
      const config = (await resolved()).embed;
      try {
        return await embedWith(config, texts);
      } catch (error) {
        throw clean(error);
      }
    },
    async test(role, ref) {
      try {
        return await testRole(role, ref);
      } catch (error) {
        // A provider (or a proxy) may echo the key it was sent in its error: never pass it on.
        throw clean(error);
      }
    },
  };

  async function testRole(
    role: Parameters<NonNullable<ModelRunner["test"]>>[0],
    ref: Parameters<NonNullable<ModelRunner["test"]>>[1],
  ): Promise<Awaited<ReturnType<NonNullable<ModelRunner["test"]>>>> {
    const config = (await resolved())[role];
    const target = ref ?? config;
    assertCapable(role, target);
    if (isSpeechRole(role)) {
      // Report whether the provider is set up, without calling it: a test would open a socket.
      const status = providerStatus(options.env, target.provider);
      if (!status.ready) {
        throw new AiNotConfiguredError(
          `${PROVIDER_INFO[target.provider].label}: ${status.reason ?? "not configured"}`,
        );
      }
      return {
        text: "Configured.",
        model: target.model,
        provider: target.provider,
      };
    }
    if (role === "embed") {
      const result = await embedWith(target, ["Connection test"]);
      return {
        text: `${result.dimensions}-dimension vector`,
        model: result.model,
        provider: target.provider,
      };
    }
    // Thinking off: a reasoning model would spend the 16 tokens before answering.
    return generate(role, target, [{ role: "user", content: "Reply with the single word OK." }], {
      maxTokens: 16,
      temperature: 0,
      thinking: false,
    });
  }
}

/**
 * An error with every credential of `env` cut out of its message, in every form a provider or a
 * proxy may echo it (redact.ts). Its class and name are kept where nothing was cut.
 */
export function withoutKeys(error: unknown, env: AiEnv): Error {
  return redactError(error, redactorForEnv(env));
}

/**
 * The model runner for an environment: the registry over Bedrock (and any provider the operator set
 * a key for) when Bedrock is on or another provider is configured; the stand-ins when
 * AI_FAKE_MODEL is "true" (local dev and e2e only); otherwise none ("AI is not configured"). None
 * either while AI is turned off (COS_AI), whatever is configured.
 */
export function modelRunnerFromEnv(
  env: AiEnv,
  options: Omit<ModelRunnerOptions, "env"> = {},
): ModelRunner | undefined {
  if (aiOff(env)) return undefined;
  const configured =
    bedrockOn(env) ||
    Boolean(env.AI_MODEL_ROLES?.trim()) ||
    // A speech-only key (AssemblyAI) does not make text AI configured.
    Object.values(PROVIDER_INFO).some((p) => !p.speechOnly && keyFromEnv(env, p.secretName));
  if (configured || (env.AI_FAKE_MODEL === "true" && options.fakes)) {
    return createModelRunner({ env, ...options });
  }
  return undefined;
}
