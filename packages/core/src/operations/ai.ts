// ai.* operations: Settings → AI (ADR 0150, stage 71). The model role registry per role (provider,
// model, fallback, params) with capability checks and a Test button, which providers are ready, and
// usage and spend per role from the host's own count priced from the catalogue. Keys are the
// operator's secrets, never set here. All admin-only and human-only; none is exposed to MCP.
import { z } from "zod";
import { type AiAdminSettings, providerStatus } from "../ai/client.ts";
import {
  capabilityProblems,
  isSpeechRole,
  MODEL_CATALOGUE,
  MODEL_ROLES,
  PROVIDER_INFO,
  PROVIDERS,
  ROLE_REQUIREMENTS,
  resolveRoles,
  reviewIndependence,
  routeOf,
  THINKING_LEVELS,
  VECTOR_DIMENSIONS,
} from "../ai/roles.ts";
import { voiceUsage, workspaceUsage } from "../ai/usage.ts";
import { ValidationError } from "../errors.ts";
import { defineOperation } from "../operation.ts";
import { AI_SETTINGS, loadAiSettings } from "../settings.ts";

const capabilitiesSchema = z.object({
  chat: z.boolean(),
  toolUse: z.boolean(),
  jsonSchema: z.boolean(),
  /** JSON mode without a schema (ADR 0192). */
  jsonObject: z.boolean().optional(),
  vision: z.boolean(),
  embedding: z.boolean(),
  /** 0 for speech models, which have no text context. */
  contextTokens: z.number().int().min(0).max(10_000_000),
  dimensions: z.number().int().min(1).max(4096).optional(),
  maxBatch: z.number().int().min(1).max(4096).optional(),
  /** Speech (ADR 0351): streaming speech-to-text, text-to-speech voices, a speed setting. */
  streamingAudioIn: z.boolean().optional(),
  voicesOut: z.boolean().optional(),
  supportsSpeed: z.boolean().optional(),
});

/** Thinking (ADR 0351): off, on (the provider's default amount) or a level. */
const thinkingSchema = z.union([z.boolean(), z.enum(THINKING_LEVELS)]);

/** USD per million tokens, cache prices filled in (unknown: cached priced as uncached). */
const pricingSchema = z.object({
  input: z.number(),
  cacheWrite: z.number(),
  cachedInput: z.number(),
  output: z.number(),
  cacheKnown: z.boolean(),
  cacheLifetimeSeconds: z.number().nullable(),
});

const modelRefSchema = z.object({
  provider: z.enum(PROVIDERS),
  model: z.string().trim().min(1).max(200),
  capabilities: capabilitiesSchema.optional(),
});

const roleSchema = z.enum(MODEL_ROLES);

const resolvedRoleSchema = z.object({
  role: roleSchema,
  /** Text roles run through the model runner; speech roles move audio (voice, a later wave). */
  kind: z.enum(["text", "embedding", "speech"]),
  provider: z.enum(PROVIDERS),
  model: z.string(),
  label: z.string(),
  capabilities: capabilitiesSchema,
  params: z.object({
    maxTokens: z.number(),
    temperature: z.number(),
    thinking: thinkingSchema.optional(),
  }),
  fallback: z.object({ provider: z.enum(PROVIDERS), model: z.string() }).nullable(),
  /** The model's prices for the compaction planner (ADR 0351); null when unknown. */
  pricing: pricingSchema.nullable(),
  source: z.enum(["shipped", "deploy", "admin"]),
  ignored: z.array(z.object({ layer: z.string(), problems: z.array(z.string()) })),
  requirements: z.object({
    description: z.string(),
    toolUse: z.boolean(),
    /** JSON output, JSON mode or schema (ADR 0192). */
    json: z.boolean(),
    jsonSchema: z.boolean(),
    vision: z.boolean(),
    embedding: z.boolean(),
    streamingAudioIn: z.boolean(),
    voicesOut: z.boolean(),
    minContextTokens: z.number(),
  }),
  ready: z.boolean(),
  notReadyReason: z.string().nullable(),
  /**
   * A Bedrock model's route (stage 71): the Australian profile, the model in Sydney, or the US
   * profile, and the region called. Null for other providers.
   */
  route: z
    .object({ profile: z.enum(["Australian", "Sydney", "US"]), region: z.string() })
    .nullable(),
  /** Non-blocking advice, e.g. the review role sharing the assistant's model (ADR 0031). */
  warnings: z.array(z.string()),
});

const settingsOutput = z.object({
  /** Some model is configured (Bedrock, another provider, or the local stand-in). */
  configured: z.boolean(),
  roles: z.array(resolvedRoleSchema),
  providers: z.array(
    z.object({
      id: z.enum(PROVIDERS),
      label: z.string(),
      needsKey: z.boolean(),
      ready: z.boolean(),
      /** The host's role (Bedrock) or a secret the operator set. */
      keySource: z.enum(["role", "secret"]).nullable(),
      reason: z.string().nullable(),
      secretName: z.string().nullable(),
    }),
  ),
  catalogue: z.array(
    z.object({
      provider: z.enum(PROVIDERS),
      model: z.string(),
      label: z.string(),
      capabilities: capabilitiesSchema,
      note: z.string().nullable(),
    }),
  ),
  semanticSearch: z.object({
    configured: z.boolean(),
    dimensions: z.number().nullable(),
    embedded: z.number(),
    queued: z.number(),
  }),
});

function modelLabel(provider: string, model: string): string {
  return MODEL_CATALOGUE.find((m) => m.provider === provider && m.model === model)?.label ?? model;
}

export const aiSettingsGet = defineOperation({
  name: "ai.settings",
  description:
    "Settings → AI (admins): every model role with its provider, model, fallback, params, " +
    "capabilities and where the setting comes from (shipped default, deploy config or admin " +
    "override), where a Bedrock model is called (its profile and region), which providers are " +
    "ready (Bedrock, or a key the operator set, never the key itself), and search by meaning. " +
    "Read-only.",
  input: z.object({}),
  output: settingsOutput,
  permission: "settings:manage",
  risk: "read",
  actors: ["human"],
  mcp: { expose: false },
  async handler(_input, ctx) {
    const settings = await loadAiSettings(ctx.db);
    const env = ctx.aiEnv ?? {};
    const roles = ctx.models?.roles
      ? await ctx.models.roles()
      : resolveRoles({ admin: settings.roles });
    const providers = PROVIDERS.map((id) => {
      const info = PROVIDER_INFO[id];
      const status = providerStatus(env, id);
      return {
        id,
        label: info.label,
        needsKey: info.needsKey,
        ready: status.ready,
        keySource: status.keySource ?? null,
        reason: status.reason ?? null,
        secretName: info.secretName ?? null,
      };
    });
    const ready = new Map(providers.map((p) => [p.id, p]));
    const independence = reviewIndependence(roles);
    const kind = (role: (typeof MODEL_ROLES)[number]) =>
      isSpeechRole(role)
        ? ("speech" as const)
        : role === "embed"
          ? ("embedding" as const)
          : ("text" as const);
    const counts = await ctx.db
      .selectFrom("core_embedding")
      .select((eb) => eb.fn.countAll<number>().as("n"))
      .executeTakeFirst();
    const queued = await ctx.db
      .selectFrom("core_embedding_queue")
      .select((eb) => eb.fn.countAll<number>().as("n"))
      .executeTakeFirst();
    return {
      configured: Boolean(ctx.models),
      roles: MODEL_ROLES.map((role) => {
        const r = roles[role];
        const need = ROLE_REQUIREMENTS[role];
        const p = ready.get(r.provider);
        const route = routeOf(r);
        return {
          role,
          kind: kind(role),
          provider: r.provider,
          model: r.model,
          label: modelLabel(r.provider, r.model),
          capabilities: r.capabilities,
          params: r.params,
          fallback: r.fallback ? { provider: r.fallback.provider, model: r.fallback.model } : null,
          pricing: r.pricing,
          source: r.source,
          ignored: r.ignored,
          requirements: {
            description: need.description,
            toolUse: Boolean(need.toolUse),
            json: Boolean(need.json),
            jsonSchema: Boolean(need.jsonSchema),
            vision: Boolean(need.vision),
            embedding: Boolean(need.embedding),
            streamingAudioIn: Boolean(need.streamingAudioIn),
            voicesOut: Boolean(need.voicesOut),
            minContextTokens: need.minContextTokens,
          },
          ready: Boolean(p?.ready),
          notReadyReason: p?.ready ? null : (p?.reason ?? "Not configured"),
          route: route ? { profile: route.profile, region: route.region } : null,
          warnings: role === "review" && independence.message ? [independence.message] : [],
        };
      }),
      providers,
      catalogue: MODEL_CATALOGUE.map((m) => ({
        provider: m.provider,
        model: m.model,
        label: m.label,
        capabilities: m.capabilities,
        note: m.note ?? null,
      })),
      semanticSearch: {
        configured: Boolean(ctx.vectors && ctx.models?.embed),
        dimensions: VECTOR_DIMENSIONS,
        embedded: Number(counts?.n ?? 0),
        queued: Number(queued?.n ?? 0),
      },
    };
  },
});

async function saveSettings(
  ctx: Parameters<typeof aiSettingsGet.handler>[1],
  next: AiAdminSettings,
) {
  const value = JSON.stringify(next);
  ctx.write(
    ctx.db
      .insertInto("core_settings")
      .values({ key: AI_SETTINGS, value, updated_at: ctx.now, updated_by: ctx.user.id })
      .onConflict((oc) =>
        oc.column("key").doUpdateSet({ value, updated_at: ctx.now, updated_by: ctx.user.id }),
      ),
  );
}

export const aiUpdateRole = defineOperation({
  name: "ai.updateRole",
  description:
    "Choose the provider, model, fallback and settings (max output tokens, temperature, " +
    "thinking off, on or a level) for one model role (admins), or reset it " +
    "to the deploy/shipped default. The model and the fallback must have every capability the " +
    "role needs (tool use, JSON schema, context size, vision, embeddings): an unsuitable model " +
    "is rejected. Keys are not set here: the operator sets them as secrets.",
  input: z.object({
    role: roleSchema,
    reset: z.boolean().default(false),
    provider: z.enum(PROVIDERS).optional(),
    model: z.string().trim().min(1).max(200).optional(),
    capabilities: capabilitiesSchema.optional(),
    params: z
      .object({
        maxTokens: z.number().int().min(16).max(32_000).optional(),
        temperature: z.number().min(0).max(2).optional(),
        thinking: thinkingSchema.optional(),
      })
      .optional(),
    fallback: modelRefSchema.nullable().optional(),
  }),
  output: z.object({
    role: roleSchema,
    provider: z.string(),
    model: z.string(),
    source: z.string(),
  }),
  permission: "settings:manage",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const before = await loadAiSettings(ctx.db);
    const roles = { ...before.roles };
    if (input.reset) {
      delete roles[input.role];
    } else {
      if (!input.provider || !input.model) {
        throw new ValidationError("Choose a provider and a model, or reset the role");
      }
      const ref = {
        provider: input.provider,
        model: input.model,
        ...(input.capabilities ? { capabilities: input.capabilities } : {}),
      };
      const problems = capabilityProblems(input.role, ref);
      if (input.fallback) {
        for (const p of capabilityProblems(input.role, input.fallback)) {
          problems.push(`fallback: ${p}`);
        }
      }
      if (problems.length) {
        throw new ValidationError(
          `The ${input.role} role cannot use that model: ${problems.join("; ")}`,
          {
            role: input.role,
            problems,
          },
        );
      }
      roles[input.role] = {
        ...ref,
        ...(input.params ? { params: input.params } : {}),
        ...(input.fallback !== undefined ? { fallback: input.fallback } : {}),
      };
    }
    const after: AiAdminSettings = { ...before, roles };
    await saveSettings(ctx, after);
    ctx.recordChange({
      object: "ai_settings",
      id: input.role,
      action: "update",
      before: { config: before.roles[input.role] ?? null },
      after: { config: roles[input.role] ?? null },
    });
    const resolved = resolveRoles({ admin: roles })[input.role];
    return {
      role: input.role,
      provider: resolved.provider,
      model: resolved.model,
      source: resolved.source,
    };
  },
});

export const aiTestRole = defineOperation({
  name: "ai.testRole",
  description:
    "Settings → AI's Test button (admins): send one tiny request to a role's model (or to the " +
    "given provider and model, before saving it) and report whether it answered, how long it " +
    "took and which model replied. Uses a few tokens; read-only otherwise.",
  input: z.object({ role: roleSchema, target: modelRefSchema.optional() }),
  output: z.object({
    ok: z.boolean(),
    model: z.string().nullable(),
    provider: z.string().nullable(),
    reply: z.string().nullable(),
    ms: z.number(),
    error: z.string().nullable(),
  }),
  permission: "settings:manage",
  risk: "read",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const started = Date.now();
    if (!ctx.models?.test) {
      return {
        ok: false,
        model: null,
        provider: null,
        reply: null,
        ms: 0,
        error: "AI is not configured: Amazon Bedrock is not on here (docs/deploying.md)",
      };
    }
    try {
      const result = await ctx.models.test(input.role, input.target);
      return {
        ok: true,
        model: result.model,
        provider: result.provider ?? null,
        reply: result.text.slice(0, 200),
        ms: Date.now() - started,
        error: null,
      };
    } catch (error) {
      return {
        ok: false,
        model: input.target?.model ?? null,
        provider: input.target?.provider ?? null,
        reply: null,
        ms: Date.now() - started,
        error: (error instanceof Error ? error.message : String(error)).slice(0, 500),
      };
    }
  },
});

const usageRole = z.object({
  role: z.string(),
  requests: z.number(),
  tokensIn: z.number(),
  tokensOut: z.number(),
  /** USD at the catalogue's prices. */
  cost: z.number(),
  /** Some tokens were of a model with no known price: `cost` is less than the spend. */
  unpriced: z.boolean(),
});

export const aiUsage = defineOperation({
  name: "ai.usage",
  description:
    "Usage and spend per model role over the last N days (admins), from the host's own count of " +
    "every model call: requests, tokens and cost in USD at the model catalogue's prices, per role " +
    "and per provider, and speech. Read-only.",
  input: z.object({ days: z.number().int().min(1).max(31).default(7) }),
  output: z.object({
    days: z.number(),
    roles: z.array(usageRole),
    providers: z.array(
      z.object({
        provider: z.string(),
        label: z.string(),
        /** Paid for by the fleet (Bedrock), or by the operator's own key at another provider. */
        billed: z.boolean(),
        requests: z.number(),
        tokensIn: z.number(),
        tokensOut: z.number(),
        cost: z.number(),
      }),
    ),
    /** Speech, counted by us (ADR 0349). */
    speech: z.array(
      z.object({
        role: z.string(),
        provider: z.string(),
        requests: z.number(),
        audioSeconds: z.number(),
        characters: z.number(),
      }),
    ),
    fetchedAt: z.string(),
  }),
  permission: "settings:manage",
  risk: "read",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const now = new Date(ctx.now);
    const usage = await workspaceUsage(ctx.db, input.days, now);
    const speech = await voiceUsage(ctx.db, input.days, now);
    return { days: input.days, ...usage, speech, fetchedAt: ctx.now };
  },
});

export const aiOperations = [aiSettingsGet, aiUpdateRole, aiTestRole, aiUsage] as const;
