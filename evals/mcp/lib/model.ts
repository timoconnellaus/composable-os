// The model behind the evals, reached with plain fetch. By default that is Amazon Bedrock, as the
// host reaches it for its model roles (bedrock.ts, issue #926); EVAL_BASE_URL points it at any
// OpenAI-compatible chat-completions server with tool calling instead.
//
// The agent loop speaks the chat-completions wire format; only the slice of it the loop uses is
// typed here. Bedrock's Converse API is translated to and from it in bedrock.ts.

import { type AwsCredentialProvider, awsCredentialProvider } from "@composable-os/aws";
import { shippedModel } from "@composable-os/core/ai-roles";
import {
  bedrockTarget,
  type ConverseResponse,
  fromConverseResponse,
  sendConverse,
  toConverseRequest,
} from "./bedrock.ts";

/**
 * The default model: the model role registry's shipped `assistant.core` model (ADR 0150), a
 * Bedrock model with multi-turn tool use and a long context. Evals stand in for an agent, so they
 * use the role an agent uses; --model or EVAL_MODEL overrides it.
 */
export const DEFAULT_MODEL = shippedModel("assistant.core");

export interface ChatToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

export type ChatMessage =
  | { role: "system"; content: string }
  | { role: "user"; content: string }
  | {
      role: "assistant";
      content: string | null;
      tool_calls?: ChatToolCall[];
      /** Some providers return (and want back) reasoning alongside the reply. */
      [extra: string]: unknown;
    }
  | { role: "tool"; tool_call_id: string; content: string };

export type AssistantMessage = Extract<ChatMessage, { role: "assistant" }>;

export interface ChatTool {
  type: "function";
  function: { name: string; description: string; parameters: Record<string, unknown> };
}

export interface ChatCompletionRequest {
  model: string;
  messages: ChatMessage[];
  tools?: ChatTool[];
  max_tokens?: number;
  temperature?: number;
  reasoning_effort?: string;
  /** DeepSeek's thinking switch (and that of servers copying it); sent only when configured. */
  thinking?: { type: "enabled" | "disabled" };
}

export interface ChatCompletionResponse {
  id?: string;
  model?: string;
  choices: {
    index?: number;
    message: AssistantMessage;
    /** "stop", "tool_calls", "length", "content_filter", … */
    finish_reason: string | null;
  }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
}

/** The seam the agent loop talks to; tests replace it with a scripted model. */
export interface ModelClient {
  createCompletion(request: ChatCompletionRequest): Promise<ChatCompletionResponse>;
}

/** Sampling options passed through to every request. */
export interface ModelParams {
  temperature?: number;
  maxTokens?: number;
  /** Sent as `reasoning_effort` for models that take it (e.g. "low", "high"). */
  reasoningEffort?: string;
  /**
   * Sent as DeepSeek's `thinking: { type: "enabled" | "disabled" }` (--thinking, EVAL_THINKING).
   * Unset sends nothing, so the server's default applies (DeepSeek thinks by default, and the
   * thinking counts against max_tokens).
   */
  thinking?: "on" | "off";
}

/** The request fields for `params`' sampling options, shared by the agent loop and the judge. */
export function samplingFields(
  params: ModelParams,
): Pick<ChatCompletionRequest, "temperature" | "reasoning_effort" | "thinking"> {
  return {
    ...(params.temperature !== undefined ? { temperature: params.temperature } : {}),
    ...(params.reasoningEffort ? { reasoning_effort: params.reasoningEffort } : {}),
    ...(params.thinking
      ? { thinking: { type: params.thinking === "on" ? "enabled" : "disabled" } as const }
      : {}),
  };
}

/** A non-2xx answer from the endpoint. 401/403/404 stop the whole run (see isFatalModelError). */
export class ModelApiError extends Error {
  readonly status: number;
  constructor(status: number, body: string) {
    super(`Model endpoint returned ${status}: ${body.slice(0, 500)}`);
    this.name = "ModelApiError";
    this.status = status;
  }
}

/** A rejected token, a forbidden account or an unknown model: no task can pass, so stop. */
export const isFatalModelError = (error: unknown) =>
  error instanceof ModelApiError && [401, 403, 404].includes(error.status);

/** An OpenAI-compatible chat-completions endpoint (EVAL_BASE_URL). */
export interface CompatibleProvider {
  kind: "openai-compatible";
  /** For the report, e.g. "OpenAI-compatible (api.deepseek.com)". */
  label: string;
  /** The full chat-completions URL. */
  url: string;
  headers: Record<string, string>;
  /** Turns the model id the user chose into the one the endpoint expects. */
  modelId(model: string): string;
}

/** Amazon Bedrock, signed with the host's credentials path (the default). */
export interface BedrockProvider {
  kind: "bedrock";
  /** For the report: "Amazon Bedrock". */
  label: string;
  credentials: AwsCredentialProvider;
}

export type Provider = CompatibleProvider | BedrockProvider;

export type ProviderResult = { ok: true; provider: Provider } | { ok: false; message: string };

export const MISSING_CREDENTIALS_MESSAGE =
  "No model credentials. The eval calls Amazon Bedrock by default, as the host does for its\n" +
  "model roles, with AWS keys allowed to invoke the model:\n" +
  "  export AWS_ACCESS_KEY_ID=…  AWS_SECRET_ACCESS_KEY=…  AWS_SESSION_TOKEN=…\n" +
  "  (or COS_AWS_CREDENTIALS_FILE=… for a credentials file, or AI_BEDROCK=true on a box with a role)\n" +
  "or any OpenAI-compatible endpoint:\n" +
  "  export EVAL_BASE_URL=https://…/v1  EVAL_API_KEY=…\n" +
  "then run it again. No report was written.";

const chatUrl = (base: string) =>
  /\/chat\/completions\/?$/.test(base) ? base : `${base.replace(/\/+$/, "")}/chat/completions`;

/**
 * Picks the endpoint from the environment; a clear message when credentials are missing.
 * EVAL_BASE_URL wins; otherwise Bedrock when it is on as the host decides it (`bedrockOn`): AWS
 * keys in the environment or AI_BEDROCK=true, or a credentials file named.
 */
export function resolveProvider(
  env: Record<string, string | undefined>,
  options: { fetch?: typeof fetch } = {},
): ProviderResult {
  const value = (name: string) => env[name]?.trim() || undefined;
  const baseUrl = value("EVAL_BASE_URL");
  if (baseUrl) {
    const key = value("EVAL_API_KEY");
    if (!key) {
      return {
        ok: false,
        message:
          `EVAL_BASE_URL is set but EVAL_API_KEY is not. Set EVAL_API_KEY (any non-empty value ` +
          `for a server that takes no key).\n${MISSING_CREDENTIALS_MESSAGE}`,
      };
    }
    return {
      ok: true,
      provider: {
        kind: "openai-compatible",
        label: `OpenAI-compatible (${new URL(chatUrl(baseUrl)).host})`,
        url: chatUrl(baseUrl),
        headers: { authorization: `Bearer ${key}` },
        modelId: (model) => model,
      },
    };
  }
  const keys = Boolean(value("AWS_ACCESS_KEY_ID") && value("AWS_SECRET_ACCESS_KEY"));
  const file = value("COS_AWS_CREDENTIALS_FILE");
  const role = value("AI_BEDROCK")?.toLowerCase() === "true";
  if (!keys && !file && !role) return { ok: false, message: MISSING_CREDENTIALS_MESSAGE };
  return {
    ok: true,
    provider: {
      kind: "bedrock",
      label: "Amazon Bedrock",
      credentials: awsCredentialProvider({
        env: {
          AWS_ACCESS_KEY_ID: value("AWS_ACCESS_KEY_ID"),
          AWS_SECRET_ACCESS_KEY: value("AWS_SECRET_ACCESS_KEY"),
          AWS_SESSION_TOKEN: value("AWS_SESSION_TOKEN"),
          COS_AWS_CREDENTIALS_FILE: file,
        },
        ...(options.fetch ? { fetch: options.fetch } : {}),
      }),
    },
  };
}

export interface ChatClientOptions {
  /**
   * Retries for 429 and 5xx answers, network errors and timeouts. The backoff doubles from 2 s up
   * to 60 s, so the default 6 retries ride out about two minutes without a network.
   */
  retries?: number;
  /** One attempt's limit, response headers and body together. Default 10 minutes. */
  timeoutMs?: number;
  /** Told about every retry and its reason (the underlying cause, not just "fetch failed"). */
  onRetry?: (info: { attempt: number; delayMs: number; reason: string }) => void;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
}

/**
 * An error's message followed by its causes. Node's fetch says only "fetch failed"; the reason
 * (DNS, a refused or reset connection, a timeout) is in `cause`, sometimes an AggregateError.
 */
export function describeError(error: unknown): string {
  const one = (value: unknown): string => {
    if (!(value instanceof Error)) return String(value);
    const code = (value as { code?: unknown }).code;
    const text = value.message || value.name;
    const own = typeof code === "string" && !text.includes(code) ? `${code}: ${text}` : text;
    return value instanceof AggregateError && value.errors.length
      ? `${own} [${value.errors.map(one).join("; ")}]`
      : own;
  };
  const parts: string[] = [];
  let current: unknown = error;
  for (let depth = 0; current !== undefined && current !== null && depth < 5; depth += 1) {
    parts.push(one(current));
    current = current instanceof Error ? (current as { cause?: unknown }).cause : undefined;
  }
  return parts.join(", caused by ");
}

/** A point in time on both clocks, for sleptMs. */
export const clockMark = () => ({ wall: Date.now(), mono: performance.now() });

/**
 * How long the machine slept since `start`: wall-clock time runs on in sleep, the monotonic clock
 * (performance.now) does not. A laptop that sleeps mid-run has no network, and every request it
 * makes in its brief dark wakes fails with "fetch failed".
 */
export function sleptMs(start: { wall: number; mono: number }): number {
  return Math.max(0, Date.now() - start.wall - (performance.now() - start.mono));
}

/** A note for an error message when the machine slept during the failed work; else "". */
export function sleepNote(start: { wall: number; mono: number }): string {
  const slept = sleptMs(start);
  return slept > 5000
    ? ` (this machine was asleep for about ${Math.round(slept / 1000)} s meanwhile, with no ` +
        "network: keep it awake and the lid open for the whole run)"
    : "";
}

/** A model request that got no HTTP answer (network error, timeout), after its retries. */
export class ModelNetworkError extends Error {
  override name = "ModelNetworkError";
  constructor(message: string, cause: unknown) {
    super(message, { cause });
  }
}

/**
 * One model request with the retries ChatClientOptions describes: `send` is called once per
 * attempt with that attempt's timeout signal; the parsed JSON body of the first 2xx answer is
 * returned.
 */
async function requestJson(
  host: string,
  options: ChatClientOptions,
  send: (fetchImpl: typeof fetch, signal: AbortSignal) => Promise<Response>,
): Promise<unknown> {
  const fetchImpl = options.fetch ?? fetch;
  const sleep = options.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  const retries = options.retries ?? 6;
  const timeoutMs = options.timeoutMs ?? 10 * 60_000;
  const backoff = (attempt: number) => Math.min(2000 * 2 ** attempt, 60_000);
  const started = clockMark();
  for (let attempt = 0; ; attempt++) {
    const retry = async (reason: string) => {
      const delayMs = backoff(attempt);
      options.onRetry?.({ attempt: attempt + 1, delayMs, reason });
      await sleep(delayMs);
    };
    try {
      // The timeout covers the body too: a non-streaming answer arrives in one piece when
      // the model is done, which for a long thinking turn takes minutes.
      const response = await send(fetchImpl, AbortSignal.timeout(timeoutMs));
      if (!response.ok) {
        const text = await response.text();
        if ((response.status === 429 || response.status >= 500) && attempt < retries) {
          await retry(`HTTP ${response.status}`);
          continue;
        }
        throw new ModelApiError(response.status, text);
      }
      const text = await response.text();
      try {
        return JSON.parse(text) as unknown;
      } catch {
        throw new Error(`Model endpoint returned invalid JSON: ${text.slice(0, 300)}`);
      }
    } catch (error) {
      // Only failures without an HTTP answer are retried here: network errors, timeouts.
      if (error instanceof ModelApiError || !isNetworkFailure(error)) throw error;
      const reason = describeError(error);
      if (attempt >= retries) {
        throw new ModelNetworkError(
          `Model request to ${host} failed after ${attempt + 1} attempt(s) in ` +
            `${Math.round((Date.now() - started.wall) / 1000)} s: ${reason}${sleepNote(started)}`,
          error,
        );
      }
      await retry(reason);
    }
  }
}

/** A ModelClient over an OpenAI-compatible chat-completions endpoint. */
export function chatCompletionsModel(
  provider: CompatibleProvider,
  options: ChatClientOptions = {},
): ModelClient {
  const host = new URL(provider.url).host;
  return {
    async createCompletion(request) {
      const body = JSON.stringify({ ...request, model: provider.modelId(request.model) });
      const json = (await requestJson(host, options, (fetchImpl, signal) =>
        fetchImpl(provider.url, {
          method: "POST",
          headers: { "content-type": "application/json", ...provider.headers },
          body,
          signal,
        }),
      )) as ChatCompletionResponse & { result?: ChatCompletionResponse };
      // A `{ result: … }` envelope (some gateways wrap the answer) is unwrapped when present.
      const data = Array.isArray(json.choices) ? json : json.result;
      if (!data || !Array.isArray(data.choices) || data.choices.length === 0) {
        throw new Error(
          `Model endpoint returned no choices: ${JSON.stringify(json).slice(0, 500)}`,
        );
      }
      return data;
    },
  };
}

/**
 * A ModelClient over Amazon Bedrock's Converse API: each request goes to its model's route (the
 * host's `routeOf`), signed with the provider's credentials.
 */
export function bedrockModel(
  provider: BedrockProvider,
  options: ChatClientOptions = {},
): ModelClient {
  return {
    async createCompletion(request) {
      const target = bedrockTarget(request.model);
      if (!target) {
        throw new ModelApiError(
          404,
          `Amazon Bedrock: ${request.model} has no Australian or US profile and is not in Sydney`,
        );
      }
      const body = toConverseRequest(request, target);
      const host = `bedrock-runtime.${target.region}.amazonaws.com`;
      const json = await requestJson(host, options, (fetchImpl, signal) =>
        sendConverse(target, body, { credentials: provider.credentials, fetch: fetchImpl, signal }),
      );
      return fromConverseResponse(json as ConverseResponse, request.model);
    },
  };
}

/** The ModelClient for a provider. */
export function modelClient(provider: Provider, options: ChatClientOptions = {}): ModelClient {
  return provider.kind === "bedrock"
    ? bedrockModel(provider, options)
    : chatCompletionsModel(provider, options);
}

/** fetch's own failures: "fetch failed" and "terminated" (TypeError), and aborts or timeouts. */
function isNetworkFailure(error: unknown): boolean {
  return (
    error instanceof TypeError ||
    (error instanceof DOMException &&
      (error.name === "TimeoutError" || error.name === "AbortError"))
  );
}
