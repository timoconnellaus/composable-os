// Fakes for the model role registry: Amazon Bedrock and an OpenAI-compatible server, at the fetch
// boundary, deterministic and recording what they were asked. No network, no real models.
import {
  createModelRunner,
  fakeEmbed,
  fakeModels,
  type ModelRunner,
  type ModelRunnerOptions,
  memoryVectorStore,
} from "../src/index.ts";
import { db } from "./helpers.ts";

export interface BedrockCall {
  url: string;
  /** The region of the endpoint called (`bedrock-runtime.<region>.amazonaws.com`). */
  region: string;
  /** The id Bedrock was called with: an inference profile (`us.…`) or a model in its region. */
  model: string;
  /** The request body, its messages flattened to `{ role, content }` text. */
  input: Record<string, unknown> & { messages?: { role: string; content: string }[] };
  headers: Record<string, string>;
}

/** Fixed credentials for the fake: the signature is made, never checked by AWS. */
export const TEST_AWS_CREDENTIALS = async () => ({
  accessKeyId: "AKIDEXAMPLETEST",
  secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
});

const BEDROCK_URL =
  /^https:\/\/bedrock-runtime\.([a-z0-9-]+)\.amazonaws\.com\/model\/([^/]+)\/(converse|converse-stream|invoke)$/;

/** Is this URL Bedrock's runtime? */
export const isBedrockUrl = (url: string) => BEDROCK_URL.test(url);

/**
 * Amazon Bedrock's runtime: Converse answers `answer(model, input)`, InvokeModel on an embedding
 * model returns fakeEmbed at the size asked for. Every call must be signed (SigV4).
 */
export function fakeBedrock(
  answer: (model: string, input: Record<string, unknown>) => string = (m) => `OK from ${m}`,
) {
  const calls: BedrockCall[] = [];
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const match = BEDROCK_URL.exec(url);
    if (!match) return new Response("not Bedrock", { status: 404 });
    const [, region, encoded, action] = match as unknown as [string, string, string, string];
    const model = decodeURIComponent(encoded);
    const headers = Object.fromEntries(new Headers(init?.headers).entries());
    if (!headers.authorization?.startsWith("AWS4-HMAC-SHA256 ")) {
      return Response.json({ message: "Missing Authentication Token" }, { status: 403 });
    }
    const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
    const raw = (body.messages ?? []) as { role: string; content: { text?: string }[] }[];
    const messages = raw.map((m) => ({
      role: m.role,
      content: m.content.map((c) => c.text ?? "").join(""),
    }));
    const call: BedrockCall = { url, region, model, input: { ...body, messages }, headers };
    calls.push(call);
    if (action === "invoke") {
      const text = String(body.inputText ?? "");
      const dimensions = typeof body.dimensions === "number" ? body.dimensions : 1024;
      return Response.json({
        embedding: fakeEmbed(text, dimensions),
        inputTextTokenCount: Math.max(1, text.split(/\s+/).length),
      });
    }
    return Response.json({
      output: { message: { role: "assistant", content: [{ text: answer(model, call.input) }] } },
      stopReason: "end_turn",
      usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
      metrics: { latencyMs: 1 },
    });
  }) as typeof fetch;
  return { calls, fetch: fetchFn };
}

export interface FetchCall {
  url: string;
  headers: Record<string, string>;
  body: Record<string, unknown>;
}

/** An OpenAI-compatible server: chat completions answer `reply(body)`; embeddings use fakeEmbed. */
export function fakeOpenAiServer(
  reply: (body: Record<string, unknown>) => string = () => "Fake summary.",
) {
  const calls: FetchCall[] = [];
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
    const headers = Object.fromEntries(new Headers(init?.headers).entries());
    calls.push({ url, headers, body });
    if (url.endsWith("/embeddings")) {
      const inputs = (Array.isArray(body.input) ? body.input : [body.input]) as string[];
      return Response.json({
        object: "list",
        data: inputs.map((t, index) => ({ object: "embedding", index, embedding: fakeEmbed(t) })),
        model: body.model,
        usage: { prompt_tokens: 1, total_tokens: 1 },
      });
    }
    return Response.json({
      id: "chatcmpl-fake",
      object: "chat.completion",
      created: 1,
      model: body.model,
      choices: [
        { index: 0, message: { role: "assistant", content: reply(body) }, finish_reason: "stop" },
      ],
      usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
    });
  }) as typeof fetch;
  return { calls, fetch: fetchFn };
}

/**
 * A fetch that sends Bedrock's calls to `bedrock` and every other call to `other` (a fake
 * OpenAI-compatible server), as one runner's `fetch`.
 */
export function routedFetch(bedrock: typeof fetch, other?: typeof fetch): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (isBedrockUrl(url) || !other) return bedrock(input, init);
    return other(input, init);
  }) as typeof fetch;
}

/** A registry-backed runner over fake Bedrock (and optional extra options). */
export function testRunner(
  options: Partial<ModelRunnerOptions> & {
    answer?: (model: string, input: Record<string, unknown>) => string;
  } = {},
): { models: ModelRunner; binding: ReturnType<typeof fakeBedrock> } {
  const binding = fakeBedrock(options.answer);
  const { answer: _answer, env, fetch: other, ...rest } = options;
  const models = createModelRunner({
    env: { AI_BEDROCK: "true", ...env },
    loadSettings: async () => (await import("../src/index.ts")).loadAiSettings(db.query),
    fakes: fakeModels(),
    awsCredentials: TEST_AWS_CREDENTIALS,
    fetch: routedFetch(binding.fetch, other),
    ...rest,
  });
  return { models, binding };
}

export { memoryVectorStore };
