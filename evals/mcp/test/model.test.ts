// The model clients (Bedrock, the default, and any OpenAI-compatible endpoint) and provider
// selection, against a fake fetch.

import { routeOf } from "@composable-os/core/ai-roles";
import { describe, expect, it } from "vitest";
import { bedrockTarget, toConverseRequest } from "../lib/bedrock.ts";
import {
  chatCompletionsModel,
  DEFAULT_MODEL,
  describeError,
  isFatalModelError,
  MISSING_CREDENTIALS_MESSAGE,
  ModelApiError,
  ModelNetworkError,
  modelClient,
  type Provider,
  resolveProvider,
  samplingFields,
} from "../lib/model.ts";

function provider(env: Record<string, string>): Provider {
  const result = resolveProvider(env);
  if (!result.ok) throw new Error(result.message);
  return result.provider;
}

const ok = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

const completion = {
  choices: [{ message: { role: "assistant", content: "hi" }, finish_reason: "stop" }],
};

const AWS = { AWS_ACCESS_KEY_ID: "AKIDEXAMPLE", AWS_SECRET_ACCESS_KEY: "secret" };

describe("resolveProvider", () => {
  it("targets Amazon Bedrock by default, with the host's credentials", () => {
    const p = provider(AWS);
    expect(p.kind).toBe("bedrock");
    expect(p.label).toBe("Amazon Bedrock");
    expect(provider({ COS_AWS_CREDENTIALS_FILE: "/run/creds.json" }).kind).toBe("bedrock");
    expect(provider({ AI_BEDROCK: "true" }).kind).toBe("bedrock");
  });

  it("asks for credentials when there are none, and no Cloudflare variable counts", () => {
    const missing = resolveProvider({ CLOUDFLARE_ACCOUNT_ID: "acc", CLOUDFLARE_API_TOKEN: "tok" });
    expect(missing).toEqual({ ok: false, message: MISSING_CREDENTIALS_MESSAGE });
    expect(MISSING_CREDENTIALS_MESSAGE).not.toMatch(/Workers AI|CLOUDFLARE/);
  });

  it("uses any OpenAI-compatible endpoint when EVAL_BASE_URL is set", () => {
    const p = provider({
      EVAL_BASE_URL: "http://localhost:11434/v1/",
      EVAL_API_KEY: "none",
      ...AWS,
    });
    if (p.kind !== "openai-compatible") throw new Error("expected the compatible endpoint");
    expect(p.url).toBe("http://localhost:11434/v1/chat/completions");
    expect(p.headers).toEqual({ authorization: "Bearer none" });
    const other = provider({
      EVAL_BASE_URL: "https://x.test/v1/chat/completions",
      EVAL_API_KEY: "k",
    });
    expect(other.kind === "openai-compatible" && other.url).toBe(
      "https://x.test/v1/chat/completions",
    );
    const missing = resolveProvider({ EVAL_BASE_URL: "https://x.test/v1" });
    expect(missing.ok).toBe(false);
  });
});

describe("bedrockModel", () => {
  const converseAnswer = {
    output: {
      message: {
        role: "assistant",
        content: [
          { text: "Looking." },
          { toolUse: { toolUseId: "t2", name: "search_global", input: { q: "Ada" } } },
        ],
      },
    },
    stopReason: "tool_use",
    usage: { inputTokens: 120, outputTokens: 30 },
  };

  it("calls the shipped model through its route, signed, and answers as a chat completion", async () => {
    const seen: { url: string; init: RequestInit }[] = [];
    const model = modelClient(provider(AWS), {
      fetch: async (url, init) => {
        seen.push({ url: String(url), init: init ?? {} });
        return ok(converseAnswer);
      },
    });
    const response = await model.createCompletion({
      model: DEFAULT_MODEL,
      messages: [{ role: "user", content: "Find Ada" }],
      temperature: 0,
    });
    const route = routeOf({ provider: "bedrock", model: DEFAULT_MODEL });
    if (!route) throw new Error("the shipped model has no route");
    const [request] = seen;
    if (!request) throw new Error("no request was sent");
    expect(request.url).toBe(
      `https://bedrock-runtime.${route.region}.amazonaws.com/model/${encodeURIComponent(route.modelId)}/converse`,
    );
    const headers = request.init.headers as Record<string, string>;
    expect(headers.authorization).toMatch(
      new RegExp(
        `^AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE/\\d{8}/${route.region}/bedrock/aws4_request`,
      ),
    );
    expect(request.init.signal).toBeInstanceOf(AbortSignal);
    expect(response).toEqual({
      model: DEFAULT_MODEL,
      choices: [
        {
          index: 0,
          message: {
            role: "assistant",
            content: "Looking.",
            tool_calls: [
              {
                id: "t2",
                type: "function",
                function: { name: "search_global", arguments: '{"q":"Ada"}' },
              },
            ],
          },
          finish_reason: "tool_calls",
        },
      ],
      usage: { prompt_tokens: 120, completion_tokens: 30 },
    });
  });

  it("retries Bedrock's throttling and stops on a refusal", async () => {
    const statuses = [429];
    const model = modelClient(provider(AWS), {
      sleep: async () => {},
      fetch: async () => {
        const status = statuses.shift();
        return status ? new Response("ThrottlingException", { status }) : ok(converseAnswer);
      },
    });
    await expect(
      model.createCompletion({ model: DEFAULT_MODEL, messages: [] }),
    ).resolves.toBeTruthy();
    const denied = modelClient(provider(AWS), {
      fetch: async () => new Response("AccessDeniedException", { status: 403 }),
    });
    const error = await denied
      .createCompletion({ model: DEFAULT_MODEL, messages: [] })
      .catch((e) => e);
    expect(isFatalModelError(error)).toBe(true);
  });

  it("refuses a model Bedrock has no Australian or US route for, before sending", async () => {
    let sent = 0;
    const model = modelClient(provider(AWS), {
      fetch: async () => {
        sent += 1;
        return ok(converseAnswer);
      },
    });
    const error = await model
      .createCompletion({ model: "eu.amazon.nova-pro-v1:0", messages: [] })
      .catch((e) => e);
    expect(isFatalModelError(error)).toBe(true);
    expect(sent).toBe(0);
  });
});

describe("toConverseRequest", () => {
  it("moves system text out, alternates turns and puts tool results in the user's turn", () => {
    const request = toConverseRequest(
      {
        model: "m",
        max_tokens: 500,
        temperature: 0.2,
        messages: [
          { role: "system", content: "Be brief." },
          { role: "user", content: "Find Ada" },
          {
            role: "assistant",
            content: null,
            tool_calls: [
              { id: "a", type: "function", function: { name: "one", arguments: '{"x":1}' } },
              { id: "b", type: "function", function: { name: "two", arguments: "" } },
            ],
          },
          { role: "tool", tool_call_id: "a", content: "1" },
          { role: "tool", tool_call_id: "b", content: "" },
          { role: "user", content: "and?" },
        ],
        tools: [
          {
            type: "function",
            function: { name: "one", description: "One", parameters: { type: "object" } },
          },
        ],
      },
      { noTemperature: false },
    );
    expect(request).toEqual({
      system: [{ text: "Be brief." }],
      messages: [
        { role: "user", content: [{ text: "Find Ada" }] },
        {
          role: "assistant",
          content: [
            { toolUse: { toolUseId: "a", name: "one", input: { x: 1 } } },
            { toolUse: { toolUseId: "b", name: "two", input: {} } },
          ],
        },
        {
          role: "user",
          content: [
            { toolResult: { toolUseId: "a", content: [{ text: "1" }] } },
            { toolResult: { toolUseId: "b", content: [{ text: "(empty)" }] } },
            { text: "and?" },
          ],
        },
      ],
      inferenceConfig: { maxTokens: 500, temperature: 0.2 },
      toolConfig: {
        tools: [
          {
            toolSpec: {
              name: "one",
              description: "One",
              inputSchema: { json: { type: "object" } },
            },
          },
        ],
      },
    });
  });

  it("leaves the temperature out for a model that refuses one", () => {
    const shipped = bedrockTarget(DEFAULT_MODEL);
    const request = toConverseRequest(
      { model: DEFAULT_MODEL, messages: [{ role: "user", content: "hi" }], temperature: 0 },
      { noTemperature: true },
    );
    expect(request.inferenceConfig).toBeUndefined();
    expect(shipped).not.toBeNull();
  });
});

describe("chatCompletionsModel", () => {
  const compatible = provider({
    EVAL_BASE_URL: "https://llm.example.test/v1",
    EVAL_API_KEY: "tok",
  });
  if (compatible.kind !== "openai-compatible") throw new Error("expected the compatible endpoint");
  const p = compatible;

  it("posts the request with the provider's headers and model id", async () => {
    const seen: { url: string; init: RequestInit }[] = [];
    const model = chatCompletionsModel(p, {
      fetch: async (url, init) => {
        seen.push({ url: String(url), init: init ?? {} });
        return ok(completion);
      },
    });
    const response = await model.createCompletion({
      model: "@cf/x/y",
      messages: [{ role: "user", content: "hello" }],
      temperature: 0,
    });
    expect(response.choices[0]?.message.content).toBe("hi");
    const [request] = seen;
    if (!request) throw new Error("no request was sent");
    expect(request.url).toBe(p.url);
    expect((request.init.headers as Record<string, string>).authorization).toBe("Bearer tok");
    expect(JSON.parse(String(request.init.body))).toEqual({
      model: "@cf/x/y",
      messages: [{ role: "user", content: "hello" }],
      temperature: 0,
    });
  });

  it("unwraps a result envelope", async () => {
    const model = chatCompletionsModel(p, {
      fetch: async () => ok({ success: true, result: completion }),
    });
    const response = await model.createCompletion({ model: "m", messages: [] });
    expect(response.choices).toHaveLength(1);
  });

  it("retries 429 and 5xx, and fails fatally on 401", async () => {
    const statuses = [429, 503];
    const model = chatCompletionsModel(p, {
      sleep: async () => {},
      fetch: async () => {
        const status = statuses.shift();
        return status ? new Response("busy", { status }) : ok(completion);
      },
    });
    await expect(model.createCompletion({ model: "m", messages: [] })).resolves.toBeTruthy();

    const denied = chatCompletionsModel(p, {
      sleep: async () => {},
      fetch: async () => new Response("bad token", { status: 401 }),
    });
    const error = await denied.createCompletion({ model: "m", messages: [] }).catch((e) => e);
    expect(error).toBeInstanceOf(ModelApiError);
    expect(error.message).toContain("401");
    expect(isFatalModelError(error)).toBe(true);
    expect(isFatalModelError(new ModelApiError(400, "bad request"))).toBe(false);
  });

  it("retries network errors and reports their cause, not just 'fetch failed'", async () => {
    const offline = () =>
      new TypeError("fetch failed", {
        cause: Object.assign(new Error("getaddrinfo ENOTFOUND api.example.test"), {
          code: "ENOTFOUND",
        }),
      });
    let calls = 0;
    const retries: string[] = [];
    const flaky = chatCompletionsModel(p, {
      sleep: async () => {},
      onRetry: ({ reason }) => retries.push(reason),
      fetch: async () => {
        calls += 1;
        if (calls < 3) throw offline();
        return ok(completion);
      },
    });
    await expect(flaky.createCompletion({ model: "m", messages: [] })).resolves.toBeTruthy();
    expect(retries).toEqual([
      "fetch failed, caused by getaddrinfo ENOTFOUND api.example.test",
      "fetch failed, caused by getaddrinfo ENOTFOUND api.example.test",
    ]);

    const down = chatCompletionsModel(p, {
      retries: 2,
      sleep: async () => {},
      fetch: async () => {
        throw offline();
      },
    });
    const error = await down.createCompletion({ model: "m", messages: [] }).catch((e) => e);
    expect(error).toBeInstanceOf(ModelNetworkError);
    expect(error.message).toMatch(/failed after 3 attempt\(s\)/);
    expect(error.message).toContain("ENOTFOUND api.example.test");
  });

  it("retries a timed-out attempt, and passes each attempt a timeout signal", async () => {
    const signals: (AbortSignal | null | undefined)[] = [];
    let calls = 0;
    const model = chatCompletionsModel(p, {
      sleep: async () => {},
      timeoutMs: 1000,
      fetch: async (_url, init) => {
        signals.push(init?.signal);
        calls += 1;
        if (calls === 1) throw new DOMException("The operation timed out.", "TimeoutError");
        return ok(completion);
      },
    });
    await expect(model.createCompletion({ model: "m", messages: [] })).resolves.toBeTruthy();
    expect(signals).toHaveLength(2);
    expect(signals.every((s) => s instanceof AbortSignal)).toBe(true);
  });
});

describe("describeError", () => {
  it("follows causes, codes and aggregate errors", () => {
    const error = new TypeError("fetch failed", {
      cause: new AggregateError(
        [
          Object.assign(new Error("connect ECONNREFUSED ::1:443"), { code: "ECONNREFUSED" }),
          Object.assign(new Error("connect timed out"), { code: "ETIMEDOUT" }),
        ],
        "",
      ),
    });
    expect(describeError(error)).toBe(
      "fetch failed, caused by AggregateError [connect ECONNREFUSED ::1:443; ETIMEDOUT: connect timed out]",
    );
    expect(describeError("plain")).toBe("plain");
  });
});

describe("samplingFields", () => {
  it("sends DeepSeek's thinking switch only when configured", () => {
    expect(samplingFields({})).toEqual({});
    expect(samplingFields({ thinking: "off", temperature: 0 })).toEqual({
      temperature: 0,
      thinking: { type: "disabled" },
    });
    expect(samplingFields({ thinking: "on", reasoningEffort: "high" })).toEqual({
      reasoning_effort: "high",
      thinking: { type: "enabled" },
    });
  });
});
