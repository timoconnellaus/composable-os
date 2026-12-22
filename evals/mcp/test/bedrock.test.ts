// Bedrock as the evals' provider: the translation to and from Converse, and a signed call against
// a fake fetch. Nothing here reaches AWS.
import { AwsCredentialsError } from "@composable-os/aws";
import { describe, expect, it } from "vitest";
import {
  bedrockProvider,
  bedrockReady,
  converseUrl,
  fromConverse,
  JSON_ONLY,
  toConverse,
} from "../lib/bedrock.ts";
import {
  type ChatCompletionRequest,
  chatCompletionsModel,
  DEFAULT_MODEL,
  isFatalModelError,
  ModelApiError,
} from "../lib/model.ts";

const NOVA = "amazon.nova-pro-v1:0";

const request: ChatCompletionRequest = {
  model: NOVA,
  max_tokens: 400,
  temperature: 0,
  reasoning_effort: "high",
  thinking: { type: "enabled" },
  messages: [
    { role: "system", content: "Be brief." },
    { role: "user", content: "Find Ada." },
    {
      role: "assistant",
      content: null,
      tool_calls: [
        { id: "c1", type: "function", function: { name: "search", arguments: '{"q":"Ada"}' } },
        { id: "c2", type: "function", function: { name: "ping", arguments: "" } },
      ],
    },
    { role: "tool", tool_call_id: "c1", content: '{"id":"p1"}' },
    { role: "tool", tool_call_id: "c2", content: "" },
    { role: "user", content: "And her email?" },
  ],
  tools: [
    {
      type: "function",
      function: {
        name: "search",
        description: "Search people",
        parameters: { type: "object", properties: { q: { type: "string" } } },
      },
    },
    { type: "function", function: { name: "ping", description: "", parameters: {} } },
  ],
};

describe("toConverse", () => {
  it("translates the system prompt, tools and a tool round trip", () => {
    expect(toConverse(request)).toEqual({
      system: [{ text: "Be brief." }],
      inferenceConfig: { maxTokens: 400, temperature: 0 },
      messages: [
        { role: "user", content: [{ text: "Find Ada." }] },
        {
          role: "assistant",
          content: [
            { toolUse: { toolUseId: "c1", name: "search", input: { q: "Ada" } } },
            { toolUse: { toolUseId: "c2", name: "ping", input: {} } },
          ],
        },
        // Converse alternates roles: the tool results and the next user turn are one message.
        {
          role: "user",
          content: [
            { toolResult: { toolUseId: "c1", content: [{ text: '{"id":"p1"}' }] } },
            { toolResult: { toolUseId: "c2", content: [{ text: "(empty)" }] } },
            { text: "And her email?" },
          ],
        },
      ],
      toolConfig: {
        tools: [
          {
            toolSpec: {
              name: "search",
              description: "Search people",
              inputSchema: { json: { type: "object", properties: { q: { type: "string" } } } },
            },
          },
          { toolSpec: { name: "ping", description: "ping", inputSchema: { json: {} } } },
        ],
      },
    });
  });

  it("sends no temperature to a model that refuses one, and asks for JSON in words", () => {
    const body = toConverse({
      model: DEFAULT_MODEL,
      temperature: 0,
      messages: [{ role: "user", content: "hi" }],
      response_format: { type: "json_object" },
    } as ChatCompletionRequest);
    expect(body.inferenceConfig).toBeUndefined();
    expect(body.system).toEqual([{ text: JSON_ONLY }]);
    expect(body.toolConfig).toBeUndefined();
  });
});

describe("fromConverse", () => {
  it("reads text, tool calls, the stop reason and usage", () => {
    const reply = fromConverse(
      {
        output: {
          message: {
            content: [
              { text: "Looking. " },
              { reasoningContent: { reasoningText: { text: "…" } } },
              { toolUse: { toolUseId: "t1", name: "search", input: { q: "Ada" } } },
            ],
          },
        },
        stopReason: "tool_use",
        usage: { inputTokens: 12, outputTokens: 5 },
      },
      NOVA,
    );
    expect(reply).toEqual({
      model: NOVA,
      choices: [
        {
          index: 0,
          finish_reason: "tool_calls",
          message: {
            role: "assistant",
            content: "Looking. ",
            tool_calls: [
              {
                id: "t1",
                type: "function",
                function: { name: "search", arguments: '{"q":"Ada"}' },
              },
            ],
          },
        },
      ],
      usage: { prompt_tokens: 12, completion_tokens: 5 },
    });
    const plain = fromConverse(
      { output: { message: { content: [{ text: "Done." }] } }, stopReason: "max_tokens" },
      NOVA,
    );
    expect(plain.choices[0]).toMatchObject({
      finish_reason: "length",
      message: { role: "assistant", content: "Done." },
    });
    expect(() => fromConverse({ message: "nope" } as never, NOVA)).toThrow("returned no message");
  });
});

describe("bedrockProvider", () => {
  const credentials = async () => ({
    accessKeyId: "AKIDEXAMPLE",
    secretAccessKey: "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY",
    sessionToken: "token",
  });

  it("routes each model as the host does", () => {
    expect(converseUrl(DEFAULT_MODEL)).toBe(
      `https://bedrock-runtime.us-east-1.amazonaws.com/model/us.${DEFAULT_MODEL}/converse`,
    );
    expect(converseUrl("amazon.titan-embed-text-v2:0")).toBe(
      "https://bedrock-runtime.ap-southeast-2.amazonaws.com/model/amazon.titan-embed-text-v2%3A0/converse",
    );
    expect(converseUrl("au.example.model-v1")).toContain("bedrock-runtime.ap-southeast-2.");
  });

  it("knows when Bedrock can be called", () => {
    expect(bedrockReady({})).toBe(false);
    expect(bedrockReady({ AWS_ACCESS_KEY_ID: "a" })).toBe(false);
    expect(bedrockReady({ AWS_ACCESS_KEY_ID: "a", AWS_SECRET_ACCESS_KEY: "s" })).toBe(true);
    expect(bedrockReady({ COS_AWS_CREDENTIALS_FILE: "/run/keys.json" })).toBe(true);
    expect(bedrockReady({ AI_BEDROCK: "TRUE" })).toBe(true);
  });

  it("sends a signed Converse call and returns a chat-completions reply", async () => {
    const seen: { url: string; init: RequestInit }[] = [];
    const model = chatCompletionsModel(bedrockProvider({}, credentials), {
      fetch: async (url, init) => {
        seen.push({ url: String(url), init: init ?? {} });
        return Response.json({
          output: { message: { role: "assistant", content: [{ text: "hi" }] } },
          stopReason: "end_turn",
          usage: { inputTokens: 3, outputTokens: 1 },
        });
      },
    });
    const response = await model.createCompletion({
      model: NOVA,
      messages: [{ role: "user", content: "hello" }],
      max_tokens: 50,
    });
    expect(response.choices[0]).toMatchObject({
      finish_reason: "stop",
      message: { role: "assistant", content: "hi" },
    });
    expect(response.usage).toEqual({ prompt_tokens: 3, completion_tokens: 1 });

    const [call] = seen;
    if (!call) throw new Error("no request was sent");
    expect(call.url).toBe(
      "https://bedrock-runtime.us-east-1.amazonaws.com/model/us.amazon.nova-pro-v1%3A0/converse",
    );
    expect(call.init.signal).toBeInstanceOf(AbortSignal);
    const headers = call.init.headers as Record<string, string>;
    expect(headers.authorization).toMatch(
      /^AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE\/\d{8}\/us-east-1\/bedrock\/aws4_request, /,
    );
    expect(headers["x-amz-security-token"]).toBe("token");
    expect(JSON.parse(String(call.init.body))).toEqual({
      messages: [{ role: "user", content: [{ text: "hello" }] }],
      inferenceConfig: { maxTokens: 50 },
    });
  });

  it("retries a throttled call and stops the run on a refusal or missing keys", async () => {
    const statuses = [429];
    const flaky = chatCompletionsModel(bedrockProvider({}, credentials), {
      sleep: async () => {},
      fetch: async () => {
        const status = statuses.shift();
        return status
          ? new Response('{"message":"Too many requests"}', { status })
          : Response.json({ output: { message: { content: [{ text: "ok" }] } } });
      },
    });
    await expect(
      flaky.createCompletion({ model: NOVA, messages: [{ role: "user", content: "x" }] }),
    ).resolves.toBeTruthy();

    const denied = chatCompletionsModel(bedrockProvider({}, credentials), {
      fetch: async () => new Response('{"message":"not authorized"}', { status: 403 }),
    });
    const refused = await denied.createCompletion({ model: NOVA, messages: [] }).catch((e) => e);
    expect(refused).toBeInstanceOf(ModelApiError);
    expect(isFatalModelError(refused)).toBe(true);

    const keyless = chatCompletionsModel(
      bedrockProvider({}, async () => {
        throw new AwsCredentialsError("No AWS keys");
      }),
      { fetch: async () => new Response("unreachable") },
    );
    const missing = await keyless.createCompletion({ model: NOVA, messages: [] }).catch((e) => e);
    expect(missing).toBeInstanceOf(AwsCredentialsError);
    expect(isFatalModelError(missing)).toBe(true);
  });
});
