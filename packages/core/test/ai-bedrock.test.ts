// Amazon Bedrock as the model provider (stage 71 step 2): the shipped defaults are Bedrock's, each
// call goes to the region of its model's route (the Australian profile, the model in Sydney, or
// the US profile), it is signed with SigV4, and every call's tokens are counted in the workspace
// with its cost from the catalogue (there is no gateway). The plan's allowance blocks the models the
// fleet pays for, never a provider the operator set a key for. No network: Bedrock and an
// OpenAI-compatible server are faked at the fetch boundary.
import { jsonColumn } from "@composable-os/db";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AiAllowanceError,
  BEDROCK_SYDNEY,
  BEDROCK_US,
  bedrockRoute,
  clearEntitlementsCache,
  createModelRunner,
  fakeModels,
  invoke,
  loadAiSettings,
  MODEL_CATALOGUE,
  MODEL_ROLES,
  type ModelRunnerOptions,
  modelRunnerFromEnv,
  resolveRoles,
  routeOf,
  SHIPPED_ROLES,
  usageCost,
  usageModelOptions,
  useHostAwsCredentials,
  VECTOR_DIMENSIONS,
  workspaceUsage,
} from "../src/index.ts";
import { fakeBedrock, fakeOpenAiServer, routedFetch, TEST_AWS_CREDENTIALS } from "./ai-helpers.ts";
import { rawSql } from "./database.ts";
import { context, createUser, db } from "./helpers.ts";

const KEY = "sk-own-key-NEVER-IN-DB-9d8c7b";

async function setPlan(plan: string, platformAi = true) {
  await rawSql.run("DELETE FROM core_entitlements");
  await rawSql.run(
    "INSERT INTO core_entitlements (key, value, updated_at) VALUES ('plan', ?, ?)",
    JSON.stringify({ plan, maxUsers: null, maxRecords: null, platformAi, updatedAt: "now" }),
    "now",
  );
  clearEntitlementsCache();
}

/** A runner on fake Bedrock (and a fake OpenAI-compatible server), counting usage. */
function bedrockRunner(
  extraEnv: Record<string, string> = {},
  options: Partial<ModelRunnerOptions> = {},
) {
  const bedrock = fakeBedrock(() => "OK");
  const server = fakeOpenAiServer(() => "OK");
  const models = createModelRunner({
    env: { AI_BEDROCK: "true", ...extraEnv },
    loadSettings: () => loadAiSettings(db.query),
    fakes: fakeModels(),
    awsCredentials: TEST_AWS_CREDENTIALS,
    fetch: routedFetch(bedrock.fetch, server.fetch),
    platformAi: async () =>
      jsonColumn<{ platformAi: boolean }>(
        (
          await rawSql.first<{ value: unknown }>(
            "SELECT value FROM core_entitlements WHERE key = 'plan'",
          )
        )?.value ?? '{"platformAi":true}',
      ).platformAi,
    ...usageModelOptions(db.query),
    ...options,
  });
  return { models, bedrock, server };
}

/** Usage writes are scheduled after the call. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

beforeEach(async () => {
  await setPlan("team");
  await rawSql.run("DELETE FROM core_ai_usage");
});
afterEach(async () => {
  await rawSql.run("DELETE FROM core_entitlements");
  clearEntitlementsCache();
});

describe("the shipped defaults", () => {
  it("put every text role and embeddings on Bedrock, Amazon's own models, and speech on AssemblyAI", () => {
    const roles = resolveRoles();
    for (const role of MODEL_ROLES) {
      const r = roles[role];
      if (role === "transcribe" || role === "speak") {
        expect(r.provider).toBe("assemblyai");
        continue;
      }
      expect(r.provider, role).toBe("bedrock");
      expect(r.model, role).toMatch(/^amazon\./);
      expect(r.ignored, role).toEqual([]);
      if (r.fallback) expect(r.fallback.provider, role).toBe("bedrock");
    }
    expect(roles["assistant.core"].model).toBe("amazon.ergo-1.0");
    expect(roles.build.model).toBe("amazon.ergo-1.0");
    expect(roles.vision.model).toBe("amazon.nova-pro-v1:0");
    expect(roles.embed.model).toBe("amazon.titan-embed-text-v2:0");
    expect(roles.embed.capabilities.dimensions).toBe(VECTOR_DIMENSIONS);
    expect(JSON.stringify(SHIPPED_ROLES)).not.toMatch(/anthropic|claude/i);
  });
});

describe("where a call goes", () => {
  it("is the Australian profile when the model has one, else Sydney, else the US profile", () => {
    expect(bedrockRoute("amazon.example-v1", { profiles: ["au", "us"] })).toEqual({
      modelId: "au.amazon.example-v1",
      region: BEDROCK_SYDNEY,
      profile: "Australian",
    });
    expect(bedrockRoute("amazon.example-v1", { profiles: ["us"], inSydney: true })).toEqual({
      modelId: "amazon.example-v1",
      region: BEDROCK_SYDNEY,
      profile: "Sydney",
    });
    expect(bedrockRoute("amazon.example-v1", { profiles: ["us"] })).toEqual({
      modelId: "us.amazon.example-v1",
      region: BEDROCK_US,
      profile: "US",
    });
    expect(bedrockRoute("amazon.example-v1", { profiles: [] })).toBeNull();
    // A model id that names a profile is called as it is; APAC and Global never qualify.
    expect(bedrockRoute("au.amazon.example-v1", undefined)?.region).toBe(BEDROCK_SYDNEY);
    expect(bedrockRoute("us.amazon.example-v1", undefined)?.region).toBe(BEDROCK_US);
    expect(bedrockRoute("apac.amazon.example-v1", undefined)).toBeNull();
    expect(bedrockRoute("global.amazon.example-v1", undefined)).toBeNull();
  });

  it("is read from the catalogue for every Bedrock entry: the US profile only where there is no Australian one", () => {
    const bedrock = MODEL_CATALOGUE.filter((m) => m.provider === "bedrock");
    expect(bedrock.length).toBeGreaterThan(0);
    for (const m of bedrock) {
      const route = routeOf(m);
      expect(route, m.model).not.toBeNull();
      const availability = m.bedrock ?? { profiles: [] };
      if (availability.profiles.includes("au")) {
        expect(route?.profile, m.model).toBe("Australian");
      } else if (availability.inSydney) {
        expect(route?.profile, m.model).toBe("Sydney");
      } else {
        expect(route?.profile, m.model).toBe("US");
      }
    }
    expect(Object.fromEntries(bedrock.map((m) => [m.model, routeOf(m)?.profile]))).toEqual({
      "amazon.ergo-1.0": "US",
      "amazon.nova-pro-v1:0": "US",
      "amazon.nova-lite-v1:0": "US",
      "amazon.titan-embed-text-v2:0": "Sydney",
    });
  });

  it("calls Ergo through the US profile in us-east-1, signed with SigV4", async () => {
    const { models, bedrock } = bedrockRunner();
    const result = await models.run("assistant.core", [
      { role: "system", content: "Be brief." },
      { role: "user", content: "Hello" },
    ]);
    expect(result).toMatchObject({ text: "OK", provider: "bedrock", model: "amazon.ergo-1.0" });
    const call = bedrock.calls[0];
    expect(call?.url).toBe(
      "https://bedrock-runtime.us-east-1.amazonaws.com/model/us.amazon.ergo-1.0/converse",
    );
    expect(call?.region).toBe("us-east-1");
    expect(call?.headers.authorization).toMatch(
      /^AWS4-HMAC-SHA256 Credential=AKIDEXAMPLETEST\/\d{8}\/us-east-1\/bedrock\/aws4_request/,
    );
    expect(call?.input.messages).toEqual([{ role: "user", content: "Hello" }]);
    expect(call?.input.system).toEqual([{ text: "Be brief." }]);
  });

  it("embeds with Titan in Sydney at the stored size, normalised", async () => {
    const { models, bedrock } = bedrockRunner();
    const result = await models.embed?.(["hello world"]);
    expect(result?.dimensions).toBe(VECTOR_DIMENSIONS);
    const call = bedrock.calls[0];
    expect(call?.url).toBe(
      "https://bedrock-runtime.ap-southeast-2.amazonaws.com/model/amazon.titan-embed-text-v2%3A0/invoke",
    );
    expect(call?.input).toMatchObject({
      inputText: "hello world",
      dimensions: 512,
      normalize: true,
    });
  });

  it("falls back to Nova when Ergo fails", async () => {
    const bedrock = fakeBedrock((model) => {
      if (model.includes("ergo")) throw new Error("ergo is down");
      return "From Nova";
    });
    const models = createModelRunner({
      env: { AI_BEDROCK: "true" },
      awsCredentials: TEST_AWS_CREDENTIALS,
      fetch: async (input, init) => {
        try {
          return await bedrock.fetch(input, init);
        } catch {
          return Response.json({ message: "ServiceUnavailable" }, { status: 503 });
        }
      },
    });
    const result = await models.run("assistant.core", [{ role: "user", content: "hi" }]);
    expect(result).toMatchObject({ text: "From Nova", fellBack: true });
    expect(result.model).toBe("amazon.nova-pro-v1:0");
  });
});

describe("readiness", () => {
  it("needs AI_BEDROCK or AWS keys; with neither and no stand-ins there is no runner", () => {
    expect(modelRunnerFromEnv({})).toBeUndefined();
    expect(modelRunnerFromEnv({ AI_BEDROCK: "true" })).toBeDefined();
    expect(
      modelRunnerFromEnv({ AWS_ACCESS_KEY_ID: "AKID", AWS_SECRET_ACCESS_KEY: "secret" }),
    ).toBeDefined();
    // AI_FAKE_MODEL alone: the stand-ins.
    expect(modelRunnerFromEnv({ AI_FAKE_MODEL: "true" }, { fakes: fakeModels() })).toBeDefined();
  });

  it("uses the stand-ins only when Bedrock is off", async () => {
    const bedrock = fakeBedrock();
    const off = createModelRunner({
      env: { AI_FAKE_MODEL: "true" },
      fakes: fakeModels(),
      fetch: bedrock.fetch,
    });
    expect((await off.run("summarise", [{ role: "user", content: "x" }])).provider).toBe("fake");
    expect(bedrock.calls).toHaveLength(0);
    const on = createModelRunner({
      env: { AI_FAKE_MODEL: "true", AI_BEDROCK: "true" },
      fakes: fakeModels(),
      awsCredentials: TEST_AWS_CREDENTIALS,
      fetch: bedrock.fetch,
    });
    expect((await on.run("summarise", [{ role: "user", content: "x" }])).provider).toBe("bedrock");
    expect(bedrock.calls).toHaveLength(1);
  });
});

describe("usage with no gateway", () => {
  it("counts each call per role, provider and model: Bedrock billed, the operator's own key not", async () => {
    const { models } = bedrockRunner({
      AI_MODEL_ROLES: JSON.stringify({
        classify: { provider: "deepseek", model: "deepseek-flash" },
      }),
      AI_KEY_DEEPSEEK: KEY,
    });
    await models.run("summarise", [{ role: "user", content: "x" }]);
    await models.run("classify", [{ role: "user", content: "x" }]);
    await models.run("classify", [{ role: "user", content: "y" }]);
    await models.embed?.(["one two three"]);
    await settle();
    const rows = await rawSql.all<{ role: string; provider: string; model: string }>(
      "SELECT role, provider, model FROM core_ai_usage ORDER BY role",
    );
    expect(rows).toEqual([
      { role: "classify", provider: "deepseek", model: "deepseek-flash" },
      { role: "embed", provider: "bedrock", model: "amazon.titan-embed-text-v2:0" },
      { role: "summarise", provider: "bedrock", model: "amazon.ergo-1.0" },
    ]);
    const usage = await workspaceUsage(db.query, 7);
    expect(usage.providers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ provider: "bedrock", billed: true, requests: 2 }),
        expect.objectContaining({
          provider: "deepseek",
          billed: false,
          requests: 2,
          tokensOut: 10,
        }),
      ]),
    );
  });

  it("prices tokens from the catalogue; a model with no price is marked unpriced", async () => {
    expect(usageCost("bedrock", "amazon.nova-pro-v1:0", 1_000_000, 1_000_000)).toBeCloseTo(4.0);
    expect(usageCost("bedrock", "amazon.ergo-1.0", 1000, 1000)).toBeNull();
    await rawSql.run(
      "INSERT INTO core_ai_usage (day, role, provider, model, billed, requests, tokens_in, tokens_out) VALUES (?, 'vision', 'bedrock', 'amazon.nova-pro-v1:0', true, 3, 2000000, 500000), (?, 'build', 'bedrock', 'amazon.ergo-1.0', true, 1, 100, 10)",
      new Date().toISOString().slice(0, 10),
      new Date().toISOString().slice(0, 10),
    );
    const usage = await workspaceUsage(db.query, 7);
    const vision = usage.roles.find((r) => r.role === "vision");
    expect(vision).toMatchObject({ requests: 3, unpriced: false });
    expect(vision?.cost).toBeCloseTo(2 * 0.8 + 0.5 * 3.2);
    expect(usage.roles.find((r) => r.role === "build")).toMatchObject({ cost: 0, unpriced: true });
  });

  it("is what ai.usage shows in Settings → AI", async () => {
    const admin = await createUser("admin");
    const { models } = bedrockRunner();
    await models.run("vision", [{ role: "user", content: "x" }]);
    await settle();
    const report = (await invoke("ai.usage", { days: 7 }, context(admin))) as {
      roles: { role: string; requests: number; tokensIn: number; cost: number }[];
      providers: { provider: string; billed: boolean }[];
    };
    expect(report.roles).toEqual([
      expect.objectContaining({ role: "vision", requests: 1, tokensIn: 10, tokensOut: 5 }),
    ]);
    expect(report.roles[0]?.cost).toBeCloseTo((10 * 0.8 + 5 * 3.2) / 1_000_000);
    expect(report.providers).toEqual([
      expect.objectContaining({ provider: "bedrock", billed: true }),
    ]);
  });
});

describe("the plan's allowance", () => {
  it("blocks Bedrock when it is used up, while the operator's own key keeps working", async () => {
    await setPlan("free", false);
    const { models, server, bedrock } = bedrockRunner({
      AI_MODEL_ROLES: JSON.stringify({
        classify: {
          provider: "deepseek",
          model: "deepseek-flash",
          fallback: { provider: "bedrock", model: "amazon.nova-lite-v1:0" },
        },
      }),
      AI_KEY_DEEPSEEK: KEY,
    });
    await expect(models.run("summarise", [{ role: "user", content: "x" }])).rejects.toBeInstanceOf(
      AiAllowanceError,
    );
    const own = await models.run("classify", [{ role: "user", content: "x" }]);
    expect(own.provider).toBe("deepseek");
    const call = server.calls.at(-1);
    expect(call?.url).toBe("https://api.deepseek.com/chat/completions");
    expect(call?.headers.authorization).toBe(`Bearer ${KEY}`);
    expect(bedrock.calls).toHaveLength(0);
  });
});

describe("the host's credentials (stage 70)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sign a client's model call, whose own environment has no AWS keys or credentials file", async () => {
    const bedrock = fakeBedrock(() => "OK");
    vi.stubGlobal("fetch", bedrock.fetch);
    let asked = 0;
    useHostAwsCredentials(async () => {
      asked += 1;
      return { accessKeyId: "AKIDHOSTROLE", secretAccessKey: "host-secret" };
    });
    // A client's environment on the fleet: Bedrock on, nothing of the host's.
    const models = modelRunnerFromEnv({ AI_BEDROCK: "true" }, { fakes: fakeModels() });
    const result = await models?.run("assistant.core", [{ role: "user", content: "hi" }]);
    expect(result?.text).toBe("OK");
    expect(asked).toBeGreaterThan(0);
    expect(bedrock.calls[0]?.headers.authorization).toContain("Credential=AKIDHOSTROLE/");
  });
});
