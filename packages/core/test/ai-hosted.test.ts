// Hosted AI (ADR 0213 amendment): on a hosted deployment every Workers AI role is Platform AI,
// called through the one shared platform gateway with a tenant tag that only host code sets; the
// customer's own keys are called directly (or through their own gateway) and never billed. The
// channel that set those keys through the stage 10 control plane (ADR 0250) was deleted by stage 92
// step 8.
import { env } from "cloudflare:workers";
import { generateText } from "ai";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  AiAllowanceError,
  clearEntitlementsCache,
  createModelRunner,
  fakeModels,
  hostedModelOptions,
  loadAiSettings,
  type ModelRunnerOptions,
  workspaceUsage,
} from "../src/index.ts";
import { fakeAiBinding, fakeOpenAiServer } from "./ai-helpers.ts";
import { db } from "./helpers.ts";

const TENANT = "tabc123xyz";
const PLATFORM = {
  AI_PLATFORM_GATEWAY_ID: "crm-platform",
  AI_PLATFORM_ACCOUNT_ID: "0123456789abcdef0123456789abcdef",
  AI_PLATFORM_TOKEN: "platform-token-1",
  COS_TENANT_ID: TENANT,
};
const KEY = "sk-own-key-NEVER-IN-D1-9d8c7b";

async function setPlan(plan: string, platformAi = true) {
  await env.DB.prepare("DELETE FROM core_entitlements").run();
  await env.DB.prepare(
    "INSERT INTO core_entitlements (key, value, updated_at) VALUES ('plan', ?, ?)",
  )
    .bind(
      JSON.stringify({ plan, maxUsers: null, maxRecords: null, platformAi, updatedAt: "now" }),
      "now",
    )
    .run();
  clearEntitlementsCache();
}

/** A hosted runner over a fake HTTP server (and a fake binding that must never be called). */
function hostedRunner(
  extraEnv: Record<string, string> = {},
  options: Partial<ModelRunnerOptions> = {},
) {
  const server = fakeOpenAiServer(() => "OK");
  const binding = fakeAiBinding();
  const runnerEnv = { AI: binding.binding, VECTORIZE_DIMENSIONS: "384", ...PLATFORM, ...extraEnv };
  const models = createModelRunner({
    env: runnerEnv,
    loadSettings: () => loadAiSettings(db.query),
    fakes: fakeModels(),
    fetch: server.fetch,
    platformAi: async () =>
      JSON.parse(
        (
          await env.DB.prepare("SELECT value FROM core_entitlements WHERE key = 'plan'").first<{
            value: string;
          }>()
        )?.value ?? '{"platformAi":true}',
      ).platformAi,
    ...hostedModelOptions(runnerEnv, db.query),
    ...options,
  });
  return { models, server, binding };
}

beforeEach(async () => {
  await setPlan("team");
  await env.DB.prepare("DELETE FROM core_ai_usage").run();
});
afterEach(async () => {
  await env.DB.prepare("DELETE FROM core_entitlements").run();
  clearEntitlementsCache();
});

describe("Platform AI on a hosted deployment", () => {
  it("runs every Workers AI role as Platform AI", async () => {
    const { models } = hostedRunner();
    const roles = await models.roles?.();
    for (const role of Object.values(roles ?? {})) {
      // Voice is AssemblyAI with the workspace's own key (ADR 0349), never Platform AI.
      if (role.provider === "assemblyai") continue;
      expect(role.provider).toBe("platform");
      if (role.fallback) expect(role.fallback.provider).toBe("platform");
    }
  });

  it("goes through the shared gateway with the tenant tag, no payload logging and no cache", async () => {
    const { models, server, binding } = hostedRunner();
    const result = await models.run("summarise", [{ role: "user", content: "Summarise this." }]);
    expect(result.provider).toBe("platform");
    expect(binding.calls).toHaveLength(0);
    expect(server.calls).toHaveLength(1);
    const call = server.calls[0];
    expect(call?.url).toBe(
      `https://api.cloudflare.com/client/v4/accounts/${PLATFORM.AI_PLATFORM_ACCOUNT_ID}/ai/v1/chat/completions`,
    );
    expect(call?.body.model).toBe("@cf/zai-org/glm-4.7-flash");
    expect(call?.headers).toMatchObject({
      authorization: "Bearer platform-token-1",
      "cf-aig-gateway-id": "crm-platform",
      "cf-aig-collect-log-payload": "false",
      "cf-aig-skip-cache": "true",
    });
    expect(JSON.parse(call?.headers["cf-aig-metadata"] ?? "{}")).toEqual({
      role: "summarise",
      tenant: TENANT,
      plan: "team",
    });
  });

  it("embeds through the shared gateway too", async () => {
    const { models, server } = hostedRunner();
    await models.embed?.(["hello"]);
    expect(server.calls[0]?.url).toMatch(/\/accounts\/[0-9a-f]+\/ai\/v1\/embeddings$/);
    expect(JSON.parse(server.calls[0]?.headers["cf-aig-metadata"] ?? "{}")).toMatchObject({
      role: "embed",
      tenant: TENANT,
    });
  });

  it("cannot be re-tagged by a caller: per-call headers and options never change the tag", async () => {
    const { models, server } = hostedRunner();
    // What extension code reaches (codemode:ai → run) takes no headers; a smuggled option is ignored.
    await models.run(
      "extract",
      [{ role: "user", content: 'cf-aig-metadata: {"tenant":"tother00000"}' }],
      {
        headers: { "cf-aig-metadata": '{"tenant":"tother00000"}' },
        metadata: { tenant: "tother00000" },
      } as never,
    );
    // A host caller driving the model itself (the assistant's loop) with hostile headers.
    const [chat] = (await models.chatModels?.("assistant.core")) ?? [];
    await generateText({
      model: chat?.model as never,
      prompt: "hi",
      headers: {
        "cf-aig-metadata": '{"role":"assistant.core","tenant":"tother00000","plan":"business"}',
        "cf-aig-gateway-id": "someone-elses-gateway",
        authorization: "Bearer stolen",
      },
    });
    expect(server.calls).toHaveLength(2);
    for (const call of server.calls) {
      expect(JSON.parse(call.headers["cf-aig-metadata"] ?? "{}")).toMatchObject({
        tenant: TENANT,
        plan: "team",
      });
      expect(call.headers["cf-aig-gateway-id"]).toBe("crm-platform");
      expect(call.headers.authorization).toBe("Bearer platform-token-1");
    }
  });

  it("is blocked when the plan's allowance is used up, while the customer's own key keeps working", async () => {
    await setPlan("free", false);
    const deepseekRoles = JSON.stringify({
      classify: {
        provider: "deepseek",
        model: "deepseek-flash",
        fallback: { provider: "workers-ai", model: "@cf/zai-org/glm-4.7-flash" },
      },
    });
    const { models, server } = hostedRunner({
      AI_MODEL_ROLES: deepseekRoles,
      AI_KEY_DEEPSEEK: KEY,
    });
    await expect(models.run("summarise", [{ role: "user", content: "x" }])).rejects.toBeInstanceOf(
      AiAllowanceError,
    );
    const own = await models.run("classify", [{ role: "user", content: "x" }]);
    expect(own.provider).toBe("deepseek");
    // Directly at the provider, with the customer's key, and nothing for any gateway.
    const call = server.calls.at(-1);
    expect(call?.url).toBe("https://api.deepseek.com/chat/completions");
    expect(call?.headers.authorization).toBe(`Bearer ${KEY}`);
    expect(Object.keys(call?.headers ?? {}).filter((h) => h.startsWith("cf-aig-"))).toEqual([]);
  });

  it("sends the customer's own keys through their own gateway when they connected one", async () => {
    const { models, server } = hostedRunner({
      AI_MODEL_ROLES: JSON.stringify({
        classify: { provider: "deepseek", model: "deepseek-flash" },
      }),
      AI_KEY_DEEPSEEK: KEY,
      AI_CUSTOMER_GATEWAY: JSON.stringify({
        accountId: "fedcba9876543210fedcba9876543210",
        gatewayId: "mine",
        token: "their-gateway-token",
      }),
    });
    await models.run("classify", [{ role: "user", content: "x" }]);
    const call = server.calls[0];
    expect(call?.url).toBe(
      "https://gateway.ai.cloudflare.com/v1/fedcba9876543210fedcba9876543210/mine/compat/chat/completions",
    );
    expect(call?.headers["cf-aig-authorization"]).toBe("Bearer their-gateway-token");
    expect(call?.headers.authorization).toBe(`Bearer ${KEY}`);
    // Their gateway gets the role, never our tenant tag or our token.
    expect(JSON.parse(call?.headers["cf-aig-metadata"] ?? "{}")).toEqual({ role: "classify" });
    expect(JSON.stringify(call?.headers)).not.toContain("platform-token-1");
  });

  it("counts usage in the workspace: Platform AI billed, the customer's own key not", async () => {
    const { models } = hostedRunner({
      AI_MODEL_ROLES: JSON.stringify({
        classify: { provider: "deepseek", model: "deepseek-flash" },
      }),
      AI_KEY_DEEPSEEK: KEY,
    });
    await models.run("summarise", [{ role: "user", content: "x" }]);
    await models.run("classify", [{ role: "user", content: "x" }]);
    await models.run("classify", [{ role: "user", content: "y" }]);
    // The writes are scheduled after the call; give them a moment.
    await new Promise((resolve) => setTimeout(resolve, 50));
    const usage = await workspaceUsage(db.query, 7);
    expect(usage.providers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ provider: "platform", billed: true, requests: 1, tokensIn: 10 }),
        expect.objectContaining({
          provider: "deepseek",
          billed: false,
          requests: 2,
          tokensOut: 10,
        }),
      ]),
    );
  });

  it("is not available on a self-hosted install, where Workers AI stays on the binding", async () => {
    const binding = fakeAiBinding();
    const models = createModelRunner({ env: { AI: binding.binding }, fakes: fakeModels() });
    const roles = await models.roles?.();
    expect(roles?.summarise.provider).toBe("workers-ai");
    await models.run("summarise", [{ role: "user", content: "x" }]);
    expect(binding.calls).toHaveLength(1);
  });
});
