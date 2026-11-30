// DeepSeek V4.1 Flash on Workers AI (ADR 1003): the catalogue says what Cloudflare's model page
// documents, the `workers-deepseek-flash` preset puts every text role but `review` on it through
// the deployment's own Workers AI (no third-party key), and a role's thinking reaches the model as
// its `reasoning_effort`, over the binding and over REST alike. No network: a fake binding and a
// fake OpenAI-compatible server.
import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import {
  AI_SETTINGS,
  catalogueModel,
  MODEL_ROLES,
  modelPricing,
  modelRolesVar,
  parseRoleLayer,
  providerBody,
  ROLE_PRESETS,
  resolveRoles,
  reviewIndependence,
  SHIPPED_ROLES,
  WORKERS_DEEPSEEK_FLASH,
} from "../src/index.ts";
import { fakeOpenAiServer, testRunner } from "./ai-helpers.ts";

const ACCOUNT = "0123456789abcdef0123456789abcdef";
const REST = {
  AI_GATEWAY_ID: "cos",
  CLOUDFLARE_ACCOUNT_ID: ACCOUNT,
  AI_GATEWAY_TOKEN: "aig-and-workers-ai-token",
  AI_GATEWAY_REST: "true",
};

beforeEach(async () => {
  await env.DB.prepare("DELETE FROM core_settings WHERE key = ?").bind(AI_SETTINGS).run();
});

describe("DeepSeek V4.1 Flash in the Workers AI catalogue", () => {
  it("has what Cloudflare's model page documents", () => {
    const model = catalogueModel("workers-ai", WORKERS_DEEPSEEK_FLASH);
    expect(WORKERS_DEEPSEEK_FLASH).toBe("@cf/deepseek-ai/deepseek-v4.1-flash-1017");
    expect(model?.capabilities).toMatchObject({
      chat: true,
      toolUse: true,
      jsonSchema: true,
      vision: true,
      embedding: false,
      contextTokens: 1_048_576,
    });
    expect(model?.reasoningEffort).toEqual({
      off: "none",
      low: "low",
      medium: "high",
      high: "high",
    });
    expect(model?.note).toMatch(/Paid plan/);
    expect(modelPricing({ provider: "workers-ai", model: WORKERS_DEEPSEEK_FLASH })).toMatchObject({
      input: 0.3,
      cachedInput: 0.006,
      output: 1.2,
    });
    // The deprecated 0731 model is not catalogued.
    expect(catalogueModel("workers-ai", "@cf/deepseek-ai/deepseek-v4-flash-0731")).toBeUndefined();
  });

  it("maps thinking to its reasoning_effort, in both spellings, and nothing for 'on'", () => {
    const body = (thinking: boolean | "low" | "medium" | "high") =>
      providerBody("workers-ai", { thinking }, WORKERS_DEEPSEEK_FLASH);
    expect(body(false)).toEqual({
      "workers-ai": { reasoning_effort: "none", reasoningEffort: "none" },
    });
    expect(body("low")).toEqual({
      "workers-ai": { reasoning_effort: "low", reasoningEffort: "low" },
    });
    // The model has no medium; its page maps medium to high.
    expect(body("medium")).toEqual({
      "workers-ai": { reasoning_effort: "high", reasoningEffort: "high" },
    });
    expect(body(true)).toBeUndefined();
    expect(providerBody("workers-ai", {}, WORKERS_DEEPSEEK_FLASH)).toBeUndefined();
    // A Workers AI model without a map gets nothing, as before.
    expect(
      providerBody("workers-ai", { thinking: false }, SHIPPED_ROLES.summarise.model),
    ).toBeUndefined();
    expect(providerBody("workers-ai", { thinking: false })).toBeUndefined();
  });
});

describe("the workers-deepseek-flash preset", () => {
  const preset = () => JSON.parse(modelRolesVar("workers-deepseek-flash"));

  it("is a valid deploy layer, distinct from deepseek-flash", () => {
    expect(preset()).toEqual(ROLE_PRESETS["workers-deepseek-flash"]?.roles);
    expect(ROLE_PRESETS["deepseek-flash"]?.roles.summarise?.provider).toBe("deepseek");
  });

  it("puts every text role but review on the model through Workers AI, with its own fallback", () => {
    const roles = resolveRoles({ deploy: parseRoleLayer(modelRolesVar("workers-deepseek-flash")) });
    for (const role of MODEL_ROLES) {
      const resolved = roles[role];
      if (["review", "embed", "transcribe", "speak"].includes(role)) {
        // Not in the preset: the shipped model stands.
        expect(resolved.provider, role).toBe(SHIPPED_ROLES[role].provider);
        expect(resolved.model, role).toBe(SHIPPED_ROLES[role].model);
        continue;
      }
      expect(resolved.ignored, role).toEqual([]);
      expect(resolved.provider, role).toBe("workers-ai");
      expect(resolved.model, role).toBe(WORKERS_DEEPSEEK_FLASH);
      expect(resolved.fallback?.model, role).toBe(SHIPPED_ROLES[role].model);
    }
  });

  it("keeps the reviewer independent of the assistant (ADR 0031)", () => {
    const roles = resolveRoles({ deploy: parseRoleLayer(modelRolesVar("workers-deepseek-flash")) });
    expect(roles.review.model).not.toBe(roles["assistant.core"].model);
    expect(reviewIndependence(roles)).toEqual({ ok: true });
  });

  it("needs no key: the role runs on the binding, with thinking off sent as none", async () => {
    const { models, binding } = testRunner({
      env: { AI_MODEL_ROLES: modelRolesVar("workers-deepseek-flash") },
      answer: () => "A summary.",
    });
    const result = await models.run("summarise", [{ role: "user", content: "x" }]);
    expect(result).toMatchObject({ text: "A summary.", provider: "workers-ai" });
    expect(result.model).toBe(WORKERS_DEEPSEEK_FLASH);
    expect(binding.calls[0]?.model).toBe(WORKERS_DEEPSEEK_FLASH);
    expect(binding.calls[0]?.input.reasoning_effort).toBe("none");
  });

  it("sends reasoning_effort over REST through the gateway too", async () => {
    const server = fakeOpenAiServer(() => "Over REST.");
    const { models, binding } = testRunner({
      env: { ...REST, AI_MODEL_ROLES: modelRolesVar("workers-deepseek-flash") },
      fetch: server.fetch,
    });
    await models.run("classify", [{ role: "user", content: "x" }]);
    expect(binding.calls).toEqual([]);
    expect(server.calls[0]?.body.model).toBe(WORKERS_DEEPSEEK_FLASH);
    expect(server.calls[0]?.body.reasoning_effort).toBe("none");
    // The camel-cased copy is the client's option, never sent as a field of its own.
    expect(server.calls[0]?.body.reasoningEffort).toBeUndefined();
  });

  it("leaves the assistant's thinking at the model's default", async () => {
    const { models, binding } = testRunner({
      env: { AI_MODEL_ROLES: modelRolesVar("workers-deepseek-flash") },
    });
    await models.run("assistant.core", [{ role: "user", content: "x" }]);
    expect(binding.calls[0]?.model).toBe(WORKERS_DEEPSEEK_FLASH);
    expect(binding.calls[0]?.input).not.toHaveProperty("reasoning_effort");
  });
});
