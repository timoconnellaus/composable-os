// The model role registry (ADR 0009, ADR 0150): code asks for a role, never a model id.
//
// Pure data and functions, no Worker or SDK imports, so the eval harnesses (plain Node) can import
// it through `@composable-os/core/ai-roles` and resolve the same defaults the app uses.
//
//   shipped defaults (Bedrock)  →  deploy config (AI_MODEL_ROLES)  →  admin overrides (database)
//
// Each layer may set a role's provider, model, params and fallback. Every resolved choice, and
// its fallback, is checked against what the role needs (tool use, JSON schema, context size,
// vision, embeddings); an unsuitable model is rejected when it is configured and again when it is
// resolved. Admin overrides are settings only: provider keys never live in the database (ADR 0151).

export const MODEL_ROLES = [
  "build",
  // Stage 17 (ADR 0351): the front agent and the background agents replace `assistant`.
  "assistant.core",
  "assistant.subagent",
  "summarise",
  "extract",
  "classify",
  "embed",
  "vision",
  "review",
  "dictation.cleanup",
  // Speech (ADR 0349, ADR 0351): not text models; their own capability checks and price units.
  "transcribe",
  "speak",
] as const;
export type ModelRole = (typeof MODEL_ROLES)[number];

/** Roles that move audio, not text: never run through the text runner. */
export const SPEECH_ROLES: readonly ModelRole[] = ["transcribe", "speak"];

export function isSpeechRole(role: ModelRole): boolean {
  return SPEECH_ROLES.includes(role);
}

export function isModelRole(value: unknown): value is ModelRole {
  return typeof value === "string" && (MODEL_ROLES as readonly string[]).includes(value);
}

/**
 * Old role names still accepted in configuration (ADR 0351): `assistant` became `assistant.core`.
 * AI_MODEL_ROLES, admin settings stored before migration 0351 and old usage rows may use them.
 */
export const LEGACY_ROLES: Readonly<Record<string, ModelRole>> = { assistant: "assistant.core" };

/** A role name, or an old one mapped to its replacement; null when it is neither. */
export function normalizeRole(value: unknown): ModelRole | null {
  if (isModelRole(value)) return value;
  return typeof value === "string" ? (LEGACY_ROLES[value] ?? null) : null;
}

const warnedLegacy = new Set<string>();

/** Warns once per process and source that a configuration uses an old role name. */
function warnLegacyRole(name: string, where: string): void {
  if (warnedLegacy.has(`${where}:${name}`)) return;
  warnedLegacy.add(`${where}:${name}`);
  console.warn(
    `${where}: the model role "${name}" is deprecated; use "${LEGACY_ROLES[name]}" (ADR 0351)`,
  );
}

/** Tests only: forget which deprecation warnings were shown. */
export function resetLegacyRoleWarnings(): void {
  warnedLegacy.clear();
}

/**
 * Providers a role can use. Amazon Bedrock is the default for every text role and embeddings
 * (stage 71); the rest are optional, each with a key the operator sets as a secret.
 */
export const PROVIDERS = [
  "bedrock",
  "openai",
  "google",
  "openrouter",
  "deepseek",
  "anthropic",
  "openai-compatible",
  // Speech only (ADR 0349): speech-to-text and text-to-speech, one key.
  "assemblyai",
] as const;
export type ProviderId = (typeof PROVIDERS)[number];

export interface ProviderInfo {
  id: ProviderId;
  label: string;
  /**
   * Needs a key: a secret the operator sets (`AI_KEY_<PROVIDER>`, ADR 0151). Bedrock needs none:
   * the host signs as the box's role, which may invoke the catalogue's models (stage 70).
   */
  needsKey: boolean;
  /** The secret that holds the key (ADR 0151). */
  secretName?: string;
  /** The provider's OpenAI-compatible base URL. */
  baseURL?: string;
  /** Serves only the speech roles: its key alone does not make text AI "configured". */
  speechOnly?: boolean;
}

export const PROVIDER_INFO: Record<ProviderId, ProviderInfo> = {
  // Amazon Bedrock (stage 71, ADR 1310 decision 23): the shipped models, through the Australian
  // inference profile where a model has one, otherwise the US profile (`bedrockRoute`).
  bedrock: {
    id: "bedrock",
    label: "Amazon Bedrock",
    needsKey: false,
  },
  openai: {
    id: "openai",
    label: "OpenAI",
    needsKey: true,
    secretName: "AI_KEY_OPENAI",
    baseURL: "https://api.openai.com/v1",
  },
  google: {
    id: "google",
    label: "Google AI Studio",
    needsKey: true,
    secretName: "AI_KEY_GOOGLE",
    baseURL: "https://generativelanguage.googleapis.com/v1beta/openai",
  },
  openrouter: {
    id: "openrouter",
    label: "OpenRouter",
    needsKey: true,
    secretName: "AI_KEY_OPENROUTER",
    baseURL: "https://openrouter.ai/api/v1",
  },
  // OpenAI-compatible at https://api.deepseek.com. Optional: a deployment chooses it (the
  // `deepseek-flash` preset, ADR 0192). Never a shipped default.
  deepseek: {
    id: "deepseek",
    label: "DeepSeek",
    needsKey: true,
    secretName: "AI_KEY_DEEPSEEK",
    baseURL: "https://api.deepseek.com",
  },
  // Optional, operator-configured only. Never a default for any role.
  anthropic: {
    id: "anthropic",
    label: "Anthropic",
    needsKey: true,
    secretName: "AI_KEY_ANTHROPIC",
    baseURL: "https://api.anthropic.com/v1",
  },
  // Any OpenAI-compatible endpoint; base URL from deploy config (AI_PROVIDERS).
  "openai-compatible": {
    id: "openai-compatible",
    label: "OpenAI-compatible endpoint",
    needsKey: true,
    secretName: "AI_KEY_CUSTOM",
  },
  // AssemblyAI (ADR 0349): Universal-Streaming speech-to-text and AssemblyAI-TTS-1 text-to-speech
  // over streaming WebSockets. Configured when the AI_KEY_ASSEMBLYAI secret is set. Usage is
  // counted by us in core_voice_usage.
  assemblyai: {
    id: "assemblyai",
    label: "AssemblyAI",
    needsKey: true,
    secretName: "AI_KEY_ASSEMBLYAI",
    baseURL: "https://api.assemblyai.com",
    speechOnly: true,
  },
};

// ---- Bedrock's routes (stage 71, ADR 1310 decisions 10 and 23) ------------------------------

/** Sydney: where Bedrock is called for a model with the Australian profile or on demand here. */
export const BEDROCK_SYDNEY = "ap-southeast-2";
/** The US profile's home region. */
export const BEDROCK_US = "us-east-1";

/**
 * Where a Bedrock model can be called, from Bedrock's catalogue: its system inference profiles
 * that qualify (`au`, Sydney and Melbourne; `us`), and whether it runs on demand in Sydney
 * itself. APAC and Global profiles never qualify: they are neither Australian nor US.
 */
export interface BedrockAvailability {
  profiles: readonly ("au" | "us")[];
  /** On demand in Sydney, with no profile (the call never leaves Sydney). */
  inSydney?: boolean;
}

/** One call's route: the id Bedrock is called with and the region its endpoint is in. */
export interface BedrockRoute {
  /** The inference profile's id (`au.…`, `us.…`) or the model's own id (in Sydney). */
  modelId: string;
  region: string;
  /** In words, for Settings → AI and the residency statement. */
  profile: "Australian" | "Sydney" | "US";
}

/**
 * The route for a model (decision 23): the Australian profile, else on demand in Sydney, else
 * the US profile. Null when it has none of them. A model id that already names a profile
 * (`us.amazon.…`) is called as it is, in its profile's home region.
 */
export function bedrockRoute(
  model: string,
  availability: BedrockAvailability | undefined,
): BedrockRoute | null {
  const id = model.trim();
  if (id.startsWith("au.")) return { modelId: id, region: BEDROCK_SYDNEY, profile: "Australian" };
  if (id.startsWith("us.")) return { modelId: id, region: BEDROCK_US, profile: "US" };
  if (/^(apac|global|eu|jp|ca)\./.test(id)) return null;
  if (!availability) return { modelId: id, region: BEDROCK_SYDNEY, profile: "Sydney" };
  if (availability.profiles.includes("au")) {
    return { modelId: `au.${id}`, region: BEDROCK_SYDNEY, profile: "Australian" };
  }
  if (availability.inSydney) return { modelId: id, region: BEDROCK_SYDNEY, profile: "Sydney" };
  if (availability.profiles.includes("us")) {
    return { modelId: `us.${id}`, region: BEDROCK_US, profile: "US" };
  }
  return null;
}

/** What a model can do. Unknown models must declare this before a role accepts them. */
export interface ModelCapabilities {
  /** Chat / text generation. */
  chat: boolean;
  toolUse: boolean;
  /** Schema-constrained output (`response_format: json_schema`). Implies `jsonObject`. */
  jsonSchema: boolean;
  /**
   * JSON mode (`response_format: json_object`): the reply is valid JSON, but no schema is
   * enforced. Unset means "only if `jsonSchema`".
   */
  jsonObject?: boolean;
  vision: boolean;
  /** An embedding model; `dimensions` says its vector size. */
  embedding: boolean;
  /** Context window in tokens. */
  contextTokens: number;
  dimensions?: number;
  /** Batch limit for embeddings (texts per call). */
  maxBatch?: number;
  /** Speech-to-text over a streaming audio connection (the `transcribe` role). */
  streamingAudioIn?: boolean;
  /** Text-to-speech with a choice of voices (the `speak` role). */
  voicesOut?: boolean;
  /** Text-to-speech: the speaking speed can be set (Settings → Voice shows speed only then). */
  supportsSpeed?: boolean;
}

/**
 * USD per million tokens (ADR 0351). `cacheWrite` and `cachedInput` are the provider's prompt
 * cache prices; unknown means cached input is priced as uncached (modelPricing).
 */
export interface ModelPrice {
  input: number;
  output: number;
  cacheWrite?: number;
  cachedInput?: number;
}

/** Speech prices: per hour of audio (speech-to-text) or per million characters (speech). */
export interface SpeechPrice {
  unit: "audio-hour" | "million-characters";
  usd: number;
}

export interface CatalogueModel {
  provider: ProviderId;
  model: string;
  label: string;
  capabilities: ModelCapabilities;
  /** USD per million tokens, when the provider publishes it. */
  price?: ModelPrice;
  /** The provider's published prompt-cache lifetime in seconds, when it publishes one (ADR 0341). */
  cacheLifetimeSeconds?: number;
  /** Speech models (ADR 0351): their own price unit. */
  speechPrice?: SpeechPrice;
  /** A Bedrock model: where it can be called (`bedrockRoute` picks the route). */
  bedrock?: BedrockAvailability;
  /**
   * The model refuses a temperature (Ergo: "This model doesn't support the temperature field",
   * stage 71's probe, 2026-12-15): a call to it leaves the role's temperature out.
   */
  noTemperature?: true;
  note?: string;
}

const chat = (
  contextTokens: number,
  extra: Partial<ModelCapabilities> = {},
): ModelCapabilities => ({
  chat: true,
  toolUse: false,
  jsonSchema: false,
  vision: false,
  embedding: false,
  contextTokens,
  ...extra,
});

/** A speech model: no text, no context window; the flags say which way the audio goes. */
const speech = (extra: Partial<ModelCapabilities>): ModelCapabilities => ({
  chat: false,
  toolUse: false,
  jsonSchema: false,
  vision: false,
  embedding: false,
  contextTokens: 0,
  ...extra,
});

const embedding = (dimensions: number, contextTokens: number): ModelCapabilities => ({
  chat: false,
  toolUse: false,
  jsonSchema: false,
  vision: false,
  embedding: true,
  contextTokens,
  dimensions,
  maxBatch: 100,
});

/**
 * The size of every stored vector: migration 1760's `vector(512)` (stage 71 step 3), the shipped
 * embed model's size (Titan Text Embeddings V2 at 512). The embed role refuses another size.
 */
export const VECTOR_DIMENSIONS = 512;

/**
 * The step 1 probe has not run yet (stage 71): what the catalogue says of these Bedrock models
 * (their profiles, context and prices) is from AWS's documentation and the spike's reading, to be
 * confirmed by `scripts/spikes/bedrock/probe.mjs` in the owner's account.
 */
const UNPROBED = "Not yet probed in the fleet's account (stage 71 step 1).";

/**
 * Known models and their capabilities. Bedrock's entries are Amazon's own models (the owner's
 * direction, 2026-12-14: no Anthropic model is a default): Ergo for the text roles, Nova for
 * images and as the text roles' fallback, Titan for embeddings. Prices are on-demand USD per
 * million tokens (https://aws.amazon.com/bedrock/pricing/, read 2026-12-14). Other providers'
 * entries are a convenience; any model can be used by declaring its capabilities.
 */
export const MODEL_CATALOGUE: readonly CatalogueModel[] = [
  {
    provider: "bedrock",
    model: "amazon.ergo-1.0",
    label: "Amazon Ergo 1.0",
    // Text only; tool use and structured output (the spike's reading of AWS's announcement).
    capabilities: chat(128_000, { toolUse: true, jsonSchema: true }),
    // US and Global profiles only: no Australian one, no model in Sydney.
    bedrock: { profiles: ["us"] },
    noTemperature: true,
    note: `Called through the US profile: Ergo has no Australian one. No published price read yet. ${UNPROBED}`,
  },
  {
    provider: "bedrock",
    model: "amazon.nova-pro-v1:0",
    label: "Amazon Nova Pro",
    capabilities: chat(300_000, { toolUse: true, jsonObject: true, vision: true }),
    price: { input: 0.8, output: 3.2 },
    bedrock: { profiles: ["us"] },
    note: UNPROBED,
  },
  {
    provider: "bedrock",
    model: "amazon.nova-lite-v1:0",
    label: "Amazon Nova Lite",
    capabilities: chat(300_000, { toolUse: true, jsonObject: true, vision: true }),
    price: { input: 0.06, output: 0.24 },
    bedrock: { profiles: ["us"] },
    note: UNPROBED,
  },
  {
    provider: "bedrock",
    model: "amazon.titan-embed-text-v2:0",
    label: "Amazon Titan Text Embeddings V2 (512)",
    capabilities: { ...embedding(VECTOR_DIMENSIONS, 8_192), maxBatch: 1 },
    price: { input: 0.02, output: 0 },
    bedrock: { profiles: [], inSydney: true },
    note: `Asked for ${VECTOR_DIMENSIONS} dimensions, normalised. ${UNPROBED}`,
  },
  {
    provider: "openai",
    model: "gpt-4.1-mini",
    label: "GPT-4.1 mini",
    capabilities: chat(1_000_000, { toolUse: true, jsonSchema: true, vision: true }),
    // https://openai.com/api/pricing/: cached input is a quarter of input, with no separate write
    // price. OpenAI publishes no fixed cache lifetime, so the learner estimates it (ADR 0341).
    price: { input: 0.4, cachedInput: 0.1, output: 1.6 },
  },
  {
    provider: "openai",
    model: "text-embedding-3-small",
    label: "text-embedding-3-small",
    capabilities: { ...embedding(1536, 8191), maxBatch: 2048 },
  },
  // Probed against https://api.deepseek.com on 2026-11-05 (ADR 0192). `GET /models` lists a
  // 1,048,576-token context, 393,216 max output tokens and text + image input. Tool calls work.
  // `json_object` works, but `json_schema` is refused ("This response_format type is unavailable
  // now"). A base64 PNG is read correctly. `deepseek-flash` is an alias that tracks DeepSeek's
  // latest Flash (V4.1 Flash on that date); the platform has no dated id. It is a reasoning
  // model: thinking tokens count against max_tokens unless `params.thinking` is false.
  {
    provider: "deepseek",
    model: "deepseek-flash",
    label: "DeepSeek V4.1 Flash",
    capabilities: chat(1_048_576, { toolUse: true, jsonObject: true, vision: true }),
    // https://api-docs.deepseek.com/quick_start/pricing/, read 2026-11-07. These are the peak
    // rates; off-peak is half. Budgets use peak so a spend limit is never reached late.
    price: { input: 0.3, cachedInput: 0.006, output: 1.2 },
    note: "An alias for DeepSeek's latest Flash model. JSON mode only (no json_schema). Thinks by default.",
  },
  {
    provider: "google",
    model: "gemini-2.5-flash",
    label: "Gemini 2.5 Flash",
    capabilities: chat(1_000_000, { toolUse: true, jsonSchema: true, vision: true }),
  },
  // Speech (ADR 0349). No prices until checked against AssemblyAI's pricing page; usage is still
  // counted.
  {
    provider: "assemblyai",
    model: "universal-streaming",
    label: "AssemblyAI Universal-Streaming",
    capabilities: speech({ streamingAudioIn: true }),
    note: "Streaming speech-to-text with its own end-of-turn detection.",
  },
  {
    provider: "assemblyai",
    model: "assemblyai-tts-1",
    label: "AssemblyAI TTS-1",
    capabilities: speech({ voicesOut: true, supportsSpeed: false }),
    note: "Streaming text-to-speech with word timestamps. No speed control at launch.",
  },
];

/** What each role needs from its model. */
export interface RoleRequirements {
  description: string;
  chat?: boolean;
  toolUse?: boolean;
  /**
   * JSON output: the caller asks for JSON in the prompt, then parses and validates the reply
   * itself, so JSON mode is enough (a `jsonSchema` model qualifies too).
   */
  json?: boolean;
  /** Schema-constrained output: the caller sends `response_format: json_schema`. */
  jsonSchema?: boolean;
  vision?: boolean;
  embedding?: boolean;
  /** Speech-to-text over streaming audio. */
  streamingAudioIn?: boolean;
  /** Text-to-speech with voices. */
  voicesOut?: boolean;
  /** Minimum context window, in tokens. */
  minContextTokens: number;
}

export const ROLE_REQUIREMENTS: Record<ModelRole, RoleRequirements> = {
  build: {
    description: "Writes widgets, extension code summaries and other build output as JSON",
    chat: true,
    // widget.describe parses the reply and validates the widget, retrying once (ADR 0192).
    json: true,
    minContextTokens: 16_000,
  },
  "assistant.core": {
    description:
      "The assistant you chat with: answers, calls the CRM's tools and hands longer work to agents",
    chat: true,
    // Its structured output is the tool calls themselves (ADR 0192).
    toolUse: true,
    minContextTokens: 64_000,
  },
  "assistant.subagent": {
    description: "Agents the assistant starts for longer work in the background",
    chat: true,
    toolUse: true,
    minContextTokens: 64_000,
  },
  summarise: {
    description: "Record summaries, meeting prep, activity one-liners, change-set summaries",
    chat: true,
    minContextTokens: 16_000,
  },
  extract: {
    description: "Pulls structured fields out of text (extension code)",
    chat: true,
    // codemode:ai's extract parses the first JSON object in the reply (ADR 0192).
    json: true,
    minContextTokens: 8_000,
  },
  classify: {
    description: "Picks one label for a text (extension code)",
    chat: true,
    minContextTokens: 4_000,
  },
  embed: {
    description: "Embeddings for search by meaning",
    embedding: true,
    minContextTokens: 256,
  },
  vision: {
    description: "Reads images",
    chat: true,
    vision: true,
    minContextTokens: 8_000,
  },
  review: {
    description: "The policy adjudicator (stage 7b): judges pending changes against the policy",
    chat: true,
    // A verdict is parsed and validated, and one that fails escalates (ADR 0192).
    json: true,
    minContextTokens: 16_000,
  },
  "dictation.cleanup": {
    description:
      "Tidies dictated text: removes fillers, fixes punctuation, applies self-corrections",
    chat: true,
    minContextTokens: 4_000,
  },
  transcribe: {
    description: "Speech to text for voice chat and dictation (streaming)",
    streamingAudioIn: true,
    minContextTokens: 0,
  },
  speak: {
    description: "Text to speech for voice chat",
    voicesOut: true,
    minContextTokens: 0,
  },
};

/** How much a model thinks: off, on (the provider's default amount) or a level. */
export const THINKING_LEVELS = ["low", "medium", "high"] as const;
export type ThinkingLevel = (typeof THINKING_LEVELS)[number];
export type Thinking = boolean | ThinkingLevel;

export interface ModelParams {
  /** Upper bound on generated tokens (a reasoning model's thinking tokens count against it). */
  maxTokens?: number;
  temperature?: number;
  /**
   * Reasoning models (ADR 0351): false asks the provider to skip thinking (DeepSeek:
   * `thinking: {"type":"disabled"}`), true turns it on, and a level also says how much
   * (`reasoning_effort` on OpenAI-compatible providers). Unset keeps the provider's default.
   * Providers without such a switch (Bedrock's Amazon models) ignore it.
   */
  thinking?: Thinking;
}

export interface ModelRef {
  provider: ProviderId;
  model: string;
  /** Declared capabilities for a model the catalogue does not know (custom endpoints). */
  capabilities?: ModelCapabilities;
  /** Declared prices for a model the catalogue does not know (the catalogue's win). */
  price?: ModelPrice;
  /** Declared prompt-cache lifetime in seconds, for a model the catalogue does not know. */
  cacheLifetimeSeconds?: number;
}

/** One role's configuration, at any layer. */
export interface RoleConfig extends ModelRef {
  params?: ModelParams;
  fallback?: ModelRef | null;
}

/** The text roles' model (the owner's direction, 2026-12-14): Amazon Ergo, through the US profile. */
const ERGO = "amazon.ergo-1.0";
const NOVA_PRO = "amazon.nova-pro-v1:0";
const NOVA_LITE = "amazon.nova-lite-v1:0";

const onBedrock = (model: string): ModelRef => ({ provider: "bedrock", model });

/**
 * Shipped defaults (stage 71): every text role on Amazon Ergo, with an Amazon Nova model as the
 * fallback, images on Nova Pro and embeddings on Titan V2 at 512 in Sydney, so a deployment needs
 * no third-party key. No Anthropic model (the owner's direction). The record of each choice is
 * docs/research/models-vectors-mail-spike.md.
 */
export const SHIPPED_ROLES: Record<ModelRole, RoleConfig> = {
  build: {
    ...onBedrock(ERGO),
    params: { maxTokens: 1200, temperature: 0.1 },
    fallback: onBedrock(NOVA_PRO),
  },
  "assistant.core": {
    ...onBedrock(ERGO),
    params: { maxTokens: 2000, temperature: 0.2 },
    fallback: onBedrock(NOVA_PRO),
  },
  // The same as the front agent unless a deployment chooses otherwise (ADR 0351).
  "assistant.subagent": {
    ...onBedrock(ERGO),
    params: { maxTokens: 2000, temperature: 0.2 },
    fallback: onBedrock(NOVA_PRO),
  },
  summarise: {
    ...onBedrock(ERGO),
    params: { maxTokens: 500, temperature: 0.2 },
    fallback: onBedrock(NOVA_LITE),
  },
  extract: {
    ...onBedrock(ERGO),
    params: { maxTokens: 512, temperature: 0 },
    fallback: onBedrock(NOVA_LITE),
  },
  // Ergo reasons before it answers: at 20 tokens the probe got no label at all (2026-12-15).
  classify: {
    ...onBedrock(ERGO),
    params: { maxTokens: 400, temperature: 0 },
    fallback: onBedrock(NOVA_LITE),
  },
  embed: { ...onBedrock("amazon.titan-embed-text-v2:0"), fallback: null },
  // Ergo reads no images.
  vision: {
    ...onBedrock(NOVA_PRO),
    params: { maxTokens: 800, temperature: 0.1 },
    fallback: onBedrock(NOVA_LITE),
  },
  // The owner's direction puts every text role on Ergo, so the adjudicator shares the
  // assistant's model and Settings → AI warns (reviewIndependence, ADR 0031).
  review: {
    ...onBedrock(ERGO),
    params: { maxTokens: 400, temperature: 0 },
    fallback: onBedrock(NOVA_PRO),
  },
  // Quick and literal: thinking off (ADR 0351).
  "dictation.cleanup": {
    ...onBedrock(ERGO),
    params: { maxTokens: 1000, temperature: 0, thinking: false },
    fallback: onBedrock(NOVA_LITE),
  },
  // Voice is off until AI_KEY_ASSEMBLYAI is set (ADR 0349).
  transcribe: { provider: "assemblyai", model: "universal-streaming", fallback: null },
  speak: { provider: "assemblyai", model: "assemblyai-tts-1", fallback: null },
};

/** The shipped default model id for a role (eval harnesses, docs). */
export function shippedModel(role: ModelRole): string {
  return SHIPPED_ROLES[role].model;
}

export function catalogueModel(provider: ProviderId, model: string): CatalogueModel | undefined {
  return MODEL_CATALOGUE.find((m) => m.provider === provider && m.model === model);
}

/** Where a Bedrock model is called: its catalogue entry's route, or its id's (`us.…`). */
export function routeOf(ref: ModelRef): BedrockRoute | null {
  if (ref.provider !== "bedrock") return null;
  return bedrockRoute(ref.model, catalogueModel("bedrock", ref.model)?.bedrock);
}

/** A model's capabilities: the catalogue's, else what the configuration declares, else none. */
export function capabilitiesOf(ref: ModelRef): ModelCapabilities | null {
  return catalogueModel(ref.provider, ref.model)?.capabilities ?? ref.capabilities ?? null;
}

/**
 * Why `ref` cannot serve `role` (empty when it can). An embedding model must make vectors of the
 * stored size (`vectorDimensions`, VECTOR_DIMENSIONS unless a test says otherwise).
 */
export function capabilityProblems(
  role: ModelRole,
  ref: ModelRef,
  options: { vectorDimensions?: number } = {},
): string[] {
  if (!(PROVIDERS as readonly string[]).includes(ref.provider)) {
    // Jev was a provider here until stage 11; it is now the judge, beside the registry (ADR 0230).
    if ((ref.provider as string) === "jev") {
      return ['"jev" is no longer a model provider: Jev is the judge (Settings → AI, Judge)'];
    }
    // A provider removed since (stage 71 took the Cloudflare ones) reads as unknown: ignored.
    return [`unknown provider "${ref.provider}"`];
  }
  if (!ref.model?.trim()) return ["no model given"];
  if (ref.provider === "bedrock" && !routeOf(ref)) {
    return [
      `Amazon Bedrock ${ref.model} has neither an Australian nor a US profile, nor a model in Sydney`,
    ];
  }
  const caps = capabilitiesOf(ref);
  const name = `${PROVIDER_INFO[ref.provider].label} ${ref.model}`;
  if (!caps) {
    return [
      `${name} is not in the model catalogue; declare its capabilities (tool use, JSON schema, ` +
        "context size, vision) to use it",
    ];
  }
  const need = ROLE_REQUIREMENTS[role];
  const problems: string[] = [];
  if (need.embedding && !caps.embedding) problems.push(`${name} is not an embedding model`);
  if (!need.embedding && caps.embedding) problems.push(`${name} is an embedding model`);
  if (need.chat && !caps.chat) problems.push(`${name} cannot generate text`);
  if (need.toolUse && !caps.toolUse) problems.push(`${name} does not support tool use`);
  if (need.jsonSchema && !caps.jsonSchema) {
    problems.push(`${name} does not support JSON schema output`);
  }
  const jsonOutput = caps.jsonSchema || caps.jsonObject === true;
  if (need.json && !need.jsonSchema && !jsonOutput) {
    problems.push(`${name} does not support JSON output`);
  }
  if (need.vision && !caps.vision) problems.push(`${name} cannot read images`);
  if (need.streamingAudioIn && !caps.streamingAudioIn) {
    problems.push(`${name} cannot transcribe streaming audio`);
  }
  if (need.voicesOut && !caps.voicesOut) problems.push(`${name} cannot speak`);
  if (caps.contextTokens < need.minContextTokens) {
    problems.push(
      `${name} has a ${caps.contextTokens.toLocaleString("en")}-token context; the ${role} role ` +
        `needs at least ${need.minContextTokens.toLocaleString("en")}`,
    );
  }
  const stored = options.vectorDimensions ?? VECTOR_DIMENSIONS;
  if (need.embedding && caps.dimensions !== undefined && caps.dimensions !== stored) {
    problems.push(
      `${name} makes ${caps.dimensions}-dimension vectors but stored vectors have ${stored}; ` +
        "another size needs a migration of the vector table",
    );
  }
  return problems;
}

/** Thrown when a configured model cannot serve its role. */
export class ModelCapabilityError extends Error {
  override name = "ModelCapabilityError";
  readonly role: ModelRole;
  readonly problems: readonly string[];
  // No parameter properties: this file must stay erasable TypeScript (plain Node imports it).
  constructor(role: ModelRole, problems: readonly string[]) {
    super(`The ${role} role cannot use that model: ${problems.join("; ")}`);
    this.role = role;
    this.problems = problems;
  }
}

export function assertCapable(
  role: ModelRole,
  ref: ModelRef,
  options: { vectorDimensions?: number } = {},
): void {
  const problems = capabilityProblems(role, ref, options);
  if (problems.length) throw new ModelCapabilityError(role, problems);
}

/**
 * What the compaction planner prices a model at (ADR 0341, ADR 0351), USD per million tokens,
 * with every cache price filled in: an unknown cached-read price means cached input costs the
 * same as uncached, and an unknown cache-write price means a write costs the uncached input
 * price. `cacheKnown` says whether the provider's cache prices were known.
 */
export interface ModelPricing {
  input: number;
  cacheWrite: number;
  cachedInput: number;
  output: number;
  cacheKnown: boolean;
  /** The published cache lifetime in seconds; null when unpublished (the learner estimates it). */
  cacheLifetimeSeconds: number | null;
}

/** A model's prices for the planner, from the catalogue or the configuration; null when unknown. */
export function modelPricing(ref: ModelRef): ModelPricing | null {
  const listed = catalogueModel(ref.provider, ref.model);
  const price = listed?.price ?? ref.price;
  const lifetime = listed?.cacheLifetimeSeconds ?? ref.cacheLifetimeSeconds;
  const cacheLifetimeSeconds =
    typeof lifetime === "number" && Number.isFinite(lifetime) && lifetime > 0 ? lifetime : null;
  if (!price) return null;
  const cacheKnown = typeof price.cachedInput === "number";
  return {
    input: price.input,
    cacheWrite: price.cacheWrite ?? price.input,
    cachedInput: price.cachedInput ?? price.input,
    output: price.output,
    cacheKnown,
    cacheLifetimeSeconds,
  };
}

/** Where a resolved role's setting came from. */
export type ConfigLayer = "shipped" | "deploy" | "admin";

export interface ResolvedRole {
  role: ModelRole;
  provider: ProviderId;
  model: string;
  capabilities: ModelCapabilities;
  params: Required<Pick<ModelParams, "maxTokens" | "temperature">> & Pick<ModelParams, "thinking">;
  fallback: (ModelRef & { capabilities: ModelCapabilities }) | null;
  /** The primary model's prices for the compaction planner (ADR 0351); null when unknown. */
  pricing: ModelPricing | null;
  source: ConfigLayer;
  /** Problems with a layer that was skipped (e.g. an admin override for a model now rejected). */
  ignored: { layer: ConfigLayer; problems: string[] }[];
}

export type RoleLayer = Partial<Record<ModelRole, Partial<RoleConfig>>>;

const DEFAULT_PARAMS = { maxTokens: 800, temperature: 0.2 };

function mergeRole(base: RoleConfig, layer: Partial<RoleConfig> | undefined): RoleConfig {
  if (!layer) return base;
  const switched =
    (layer.provider !== undefined && layer.provider !== base.provider) ||
    (layer.model !== undefined && layer.model !== base.model);
  return {
    provider: layer.provider ?? base.provider,
    model: layer.model ?? base.model,
    ...((layer.capabilities ?? (switched ? undefined : base.capabilities))
      ? { capabilities: layer.capabilities ?? base.capabilities }
      : {}),
    params: { ...base.params, ...layer.params },
    fallback: layer.fallback !== undefined ? layer.fallback : base.fallback,
  };
}

/**
 * The roles that follow `assistant.core` within a layer that does not set them (ADR 0351): a
 * deployment that chose a model for the old `assistant` role keeps it for agents and dictation
 * too. Dictation cleanup keeps its own quick params (thinking off) unless the layer sets them.
 */
const FOLLOWS_ASSISTANT_CORE = ["assistant.subagent", "dictation.cleanup"] as const;

/** A layer with `assistant.core`'s choice copied to the roles that follow it. */
export function withInheritedRoles(layer: RoleLayer | undefined): RoleLayer | undefined {
  const core = layer?.["assistant.core"];
  if (!layer || !core || (core.provider === undefined && core.model === undefined)) return layer;
  const out: RoleLayer = { ...layer };
  for (const role of FOLLOWS_ASSISTANT_CORE) {
    if (out[role]) continue;
    out[role] =
      role === "dictation.cleanup"
        ? { ...core, params: { ...SHIPPED_ROLES[role].params } }
        : { ...core };
  }
  return out;
}

/**
 * Resolves every role through the layers. A layer whose model fails the role's capability check
 * is ignored (and reported in `ignored`) rather than breaking the role; the shipped defaults
 * always pass. A fallback that fails is dropped the same way.
 */
export function resolveRoles(
  layers: { deploy?: RoleLayer | undefined; admin?: RoleLayer | undefined } = {},
  options: { vectorDimensions?: number } = {},
): Record<ModelRole, ResolvedRole> {
  const out = {} as Record<ModelRole, ResolvedRole>;
  for (const role of MODEL_ROLES) {
    let config: RoleConfig = SHIPPED_ROLES[role];
    let source: ConfigLayer = "shipped";
    const ignored: ResolvedRole["ignored"] = [];
    for (const [layer, values] of [
      ["deploy", withInheritedRoles(layers.deploy)],
      ["admin", withInheritedRoles(layers.admin)],
    ] as const) {
      const next = mergeRole(config, values?.[role]);
      if (next === config) continue;
      const problems = capabilityProblems(role, next, options);
      if (problems.length) {
        ignored.push({ layer, problems });
        continue;
      }
      config = next;
      source = layer;
    }
    const capabilities = capabilitiesOf(config) as ModelCapabilities;
    let fallback: ResolvedRole["fallback"] = null;
    if (config.fallback) {
      const problems = capabilityProblems(role, config.fallback, options);
      if (problems.length) ignored.push({ layer: source, problems });
      else {
        fallback = {
          ...config.fallback,
          capabilities: capabilitiesOf(config.fallback) as ModelCapabilities,
        };
      }
    }
    out[role] = {
      role,
      provider: config.provider,
      model: config.model,
      capabilities,
      params: { ...DEFAULT_PARAMS, ...config.params } as ResolvedRole["params"],
      fallback,
      pricing: modelPricing(config),
      source,
      ignored,
    };
  }
  return out;
}

/** Parses a role layer from JSON (deploy config or the admin setting); bad input is dropped. */
export function parseRoleLayer(
  json: string | null | undefined,
  where = "AI_MODEL_ROLES",
): RoleLayer {
  if (!json?.trim()) return {};
  try {
    const value = JSON.parse(json) as unknown;
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    const out: RoleLayer = {};
    const entries = Object.entries(value as Record<string, unknown>);
    for (const [name, config] of entries) {
      const role = normalizeRole(name);
      if (!role || !config || typeof config !== "object") continue;
      if (role !== name) {
        warnLegacyRole(name, where);
        // The new name wins when both are given.
        if (entries.some(([other]) => other === role)) continue;
      }
      out[role] = config as Partial<RoleConfig>;
    }
    return out;
  } catch {
    return {};
  }
}

// ---- Deploy-config presets (ADR 0192) -------------------------------------------------------
//
// A preset is a ready deploy layer (AI_MODEL_ROLES) that one deployment can choose with
// `create-composable-os --model-roles <name>` or `COS_AI_MODEL_ROLES=<name> pnpm run deploy`. The shipped
// defaults never change: a preset is per-deployment config.

/** A role on DeepSeek V4.1 Flash, falling back to the role's shipped model. */
function onDeepSeekFlash(role: ModelRole, params: ModelParams): Partial<RoleConfig> {
  const shipped = SHIPPED_ROLES[role];
  return {
    provider: "deepseek",
    model: "deepseek-flash",
    params,
    fallback: { provider: shipped.provider, model: shipped.model },
  };
}

export interface RolePreset {
  description: string;
  roles: RoleLayer;
}

export const ROLE_PRESETS: Record<string, RolePreset> = {
  // Every text role on deepseek-flash, with thinking off where a short, direct answer is wanted
  // (it costs tokens and latency, and counts against maxTokens). The assistant, its agents and
  // the reviewer keep thinking, with room for it. `embed` stays on Bedrock, because DeepSeek has
  // no embedding model; the speech roles stay on AssemblyAI.
  "deepseek-flash": {
    description:
      "DeepSeek V4.1 Flash for every text role, each with its shipped Bedrock model as the fallback; embed stays on Bedrock and voice on AssemblyAI",
    roles: {
      build: onDeepSeekFlash("build", { maxTokens: 1200, temperature: 0.1, thinking: false }),
      "assistant.core": onDeepSeekFlash("assistant.core", { maxTokens: 8000, temperature: 0.2 }),
      "assistant.subagent": onDeepSeekFlash("assistant.subagent", {
        maxTokens: 8000,
        temperature: 0.2,
      }),
      summarise: onDeepSeekFlash("summarise", {
        maxTokens: 500,
        temperature: 0.2,
        thinking: false,
      }),
      extract: onDeepSeekFlash("extract", { maxTokens: 512, temperature: 0, thinking: false }),
      classify: onDeepSeekFlash("classify", { maxTokens: 64, temperature: 0, thinking: false }),
      vision: onDeepSeekFlash("vision", { maxTokens: 800, temperature: 0.1, thinking: false }),
      review: onDeepSeekFlash("review", { maxTokens: 4000, temperature: 0 }),
      "dictation.cleanup": onDeepSeekFlash("dictation.cleanup", {
        maxTokens: 1000,
        temperature: 0,
        thinking: false,
      }),
    },
  },
};

// ---- Review independence (ADR 0031, ADR 0203) ---------------------------------------------

/**
 * ADR 0031 wants the policy adjudicator (`review`) on a different model from the actor's (the
 * assistant's front agent, `assistant.core` since ADR 0351), so one model's blind spot is not both the change and its review. Not enforced:
 * the `deepseek-flash` preset knowingly shares one model (ADR 0192). Settings → AI shows the
 * message as a warning on the review role; saving is never blocked.
 */
export function reviewIndependence(
  roles: Record<"review" | "assistant.core", { provider: ProviderId; model: string }>,
): { ok: boolean; message?: string } {
  const { review, "assistant.core": assistant } = roles;
  if (review.provider !== assistant.provider || review.model.trim() !== assistant.model.trim()) {
    return { ok: true };
  }
  return {
    ok: false,
    message:
      `The review role uses the same model as the assistant (${PROVIDER_INFO[review.provider].label} ` +
      `${review.model}), so the policy adjudicator is not independent of the agent it reviews. ` +
      "Choose a different model for one of them.",
  };
}

/** Thrown when operator input for AI_MODEL_ROLES is not a usable deploy layer. */
export class RoleLayerError extends Error {
  override name = "RoleLayerError";
  readonly problems: readonly string[];
  constructor(problems: readonly string[]) {
    super(`Model roles: ${problems.join("; ")}`);
    this.problems = problems;
  }
}

/**
 * The AI_MODEL_ROLES value for operator input: a preset name (`deepseek-flash`), a JSON role
 * layer, or `default` (or empty) for the shipped defaults (""). Strict, unlike parseRoleLayer,
 * which drops bad input at run time: bad JSON, an unknown role, a model the role would reject,
 * or a fallback it would drop all throw a RoleLayerError, so a typo fails the deploy instead of
 * being ignored quietly.
 */
export function modelRolesVar(input: string, options: { vectorDimensions?: number } = {}): string {
  const text = input.trim();
  if (!text || text === "default") return "";
  const preset = ROLE_PRESETS[text];
  let value: unknown = preset?.roles;
  if (!preset) {
    if (!/^[[{]/.test(text)) {
      throw new RoleLayerError([
        `unknown preset "${text}" (presets: ${Object.keys(ROLE_PRESETS).join(", ")}, or default)`,
      ]);
    }
    try {
      value = JSON.parse(text);
    } catch (error) {
      throw new RoleLayerError([`not valid JSON: ${(error as Error).message}`]);
    }
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new RoleLayerError(["expected a JSON object of role → configuration"]);
  }
  const problems: string[] = [];
  const layer: RoleLayer = {};
  const entries = Object.entries(value as Record<string, unknown>);
  for (const [name, config] of entries) {
    const role = normalizeRole(name);
    if (!role) problems.push(`unknown role "${name}"`);
    else if (!config || typeof config !== "object" || Array.isArray(config)) {
      problems.push(`${name}: expected an object`);
    } else {
      if (role !== name) {
        warnLegacyRole(name, "AI_MODEL_ROLES");
        if (entries.some(([other]) => other === role)) continue;
      }
      layer[role] = config as Partial<RoleConfig>;
    }
  }
  if (problems.length) throw new RoleLayerError(problems);
  const resolved = resolveRoles({ deploy: layer }, options);
  for (const role of MODEL_ROLES) {
    for (const ignored of resolved[role].ignored) {
      problems.push(`${role}: ${ignored.problems.join(", ")}`);
    }
  }
  if (problems.length) throw new RoleLayerError(problems);
  return JSON.stringify(layer);
}
