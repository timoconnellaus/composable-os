// Amazon Bedrock for the evals: the provider the shipped model roles use (stage 71, ADR 1310).
// The evals speak OpenAI's chat-completions format, Bedrock speaks Converse, so a request is
// translated on the way out and the reply on the way back (ported from the stage 71 spike,
// scripts/spikes/bedrock/bedrock.mjs). A call is signed with SigV4 by @composable-os/aws from the
// same sources the host reads (keys in the environment, a credentials file, the box's role) and
// goes to the region of its model's route (core's `routeOf`), as the host's calls do.

import { type AwsCredentialProvider, awsCredentialProvider, awsFetch } from "@composable-os/aws";
import { catalogueModel, routeOf } from "@composable-os/core/ai-roles";
import type {
  AssistantMessage,
  ChatCompletionRequest,
  ChatCompletionResponse,
  ChatToolCall,
  Provider,
} from "./model.ts";

type ConverseBlock =
  | { text: string }
  | { toolUse: { toolUseId: string; name: string; input: unknown } }
  | { toolResult: { toolUseId: string; content: { text: string }[] } };

interface ConverseMessage {
  role: "user" | "assistant";
  content: ConverseBlock[];
}

export interface ConverseRequest {
  messages: ConverseMessage[];
  system?: { text: string }[];
  inferenceConfig?: { maxTokens?: number; temperature?: number };
  toolConfig?: {
    tools: {
      toolSpec: { name: string; description: string; inputSchema: { json: unknown } };
    }[];
  };
}

/** The slice of a Converse reply the evals read. */
export interface ConverseResponse {
  output?: { message?: { content?: Record<string, unknown>[] } };
  stopReason?: string;
  usage?: { inputTokens?: number; outputTokens?: number };
}

/** Added to the system prompt for JSON mode: Converse has no `response_format: json_object`. */
export const JSON_ONLY = "Reply with a single JSON object only: no prose, no code fence.";

/** Converse refuses an empty text block, so an empty tool result says so in words. */
const EMPTY_RESULT = "(empty)";

function parseArguments(text: string): unknown {
  try {
    return JSON.parse(text || "{}");
  } catch {
    return {};
  }
}

/**
 * A chat-completions request as a Converse body. Converse alternates user and assistant turns, so
 * neighbouring messages of one role (a tool result and the next user message) become one message.
 * `reasoning_effort` and `thinking` are left out (Bedrock's Amazon models have no such switch), and
 * so is the temperature for a model that refuses one (`noTemperature` in core's catalogue).
 */
export function toConverse(request: ChatCompletionRequest): ConverseRequest {
  const system: { text: string }[] = [];
  const messages: ConverseMessage[] = [];
  const push = (role: ConverseMessage["role"], blocks: ConverseBlock[]) => {
    if (!blocks.length) return;
    const last = messages.at(-1);
    if (last && last.role === role) last.content.push(...blocks);
    else messages.push({ role, content: blocks });
  };
  for (const message of request.messages) {
    if (message.role === "system") {
      if (message.content) system.push({ text: message.content });
    } else if (message.role === "user") {
      push("user", message.content ? [{ text: message.content }] : []);
    } else if (message.role === "tool") {
      push("user", [
        {
          toolResult: {
            toolUseId: message.tool_call_id,
            content: [{ text: String(message.content) || EMPTY_RESULT }],
          },
        },
      ]);
    } else {
      const blocks: ConverseBlock[] = [];
      if (message.content) blocks.push({ text: message.content });
      for (const call of message.tool_calls ?? []) {
        blocks.push({
          toolUse: {
            toolUseId: call.id,
            name: call.function.name,
            input: parseArguments(call.function.arguments),
          },
        });
      }
      push("assistant", blocks);
    }
  }
  // The adjudicator eval asks for JSON mode, a field outside the typed slice of the request.
  const format = (request as { response_format?: { type?: string } }).response_format?.type;
  if (format === "json_object") system.push({ text: JSON_ONLY });

  const body: ConverseRequest = { messages };
  if (system.length) body.system = system;
  const inference: NonNullable<ConverseRequest["inferenceConfig"]> = {};
  if (request.max_tokens !== undefined) inference.maxTokens = request.max_tokens;
  if (
    request.temperature !== undefined &&
    !catalogueModel("bedrock", request.model)?.noTemperature
  ) {
    inference.temperature = request.temperature;
  }
  if (Object.keys(inference).length) body.inferenceConfig = inference;
  if (request.tools?.length) {
    body.toolConfig = {
      tools: request.tools.map((tool) => ({
        toolSpec: {
          name: tool.function.name,
          description: tool.function.description || tool.function.name,
          inputSchema: { json: tool.function.parameters ?? { type: "object", properties: {} } },
        },
      })),
    };
  }
  return body;
}

const FINISH_REASONS: Record<string, string> = {
  end_turn: "stop",
  stop_sequence: "stop",
  tool_use: "tool_calls",
  max_tokens: "length",
  guardrail_intervened: "content_filter",
  content_filtered: "content_filter",
};

/** A Converse reply as a chat-completions response. */
export function fromConverse(reply: ConverseResponse, model: string): ChatCompletionResponse {
  const blocks = reply.output?.message?.content;
  if (!Array.isArray(blocks)) {
    throw new Error(`Amazon Bedrock returned no message: ${JSON.stringify(reply).slice(0, 500)}`);
  }
  let text = "";
  const calls: ChatToolCall[] = [];
  for (const block of blocks) {
    if (typeof block.text === "string") text += block.text;
    const use = block.toolUse as { toolUseId: string; name: string; input?: unknown } | undefined;
    if (use) {
      calls.push({
        id: use.toolUseId,
        type: "function",
        function: { name: use.name, arguments: JSON.stringify(use.input ?? {}) },
      });
    }
  }
  const message: AssistantMessage = {
    role: "assistant",
    content: text || (calls.length ? null : ""),
    ...(calls.length ? { tool_calls: calls } : {}),
  };
  const stop = reply.stopReason;
  return {
    model,
    choices: [{ index: 0, message, finish_reason: stop ? (FINISH_REASONS[stop] ?? stop) : null }],
    ...(reply.usage
      ? {
          usage: {
            ...(reply.usage.inputTokens !== undefined
              ? { prompt_tokens: reply.usage.inputTokens }
              : {}),
            ...(reply.usage.outputTokens !== undefined
              ? { completion_tokens: reply.usage.outputTokens }
              : {}),
          },
        }
      : {}),
  };
}

/** The id and region a model is called with, as the host routes it. */
function routeFor(model: string) {
  const route = routeOf({ provider: "bedrock", model });
  if (!route) {
    throw new Error(
      `Amazon Bedrock: ${model} has no Australian or US profile and is not in Sydney`,
    );
  }
  return route;
}

/** The Converse URL of a model, in its route's region. */
export function converseUrl(model: string): string {
  const route = routeFor(model);
  return `https://bedrock-runtime.${route.region}.amazonaws.com/model/${encodeURIComponent(route.modelId)}/converse`;
}

/** What the environment gives Bedrock's credentials from; the host reads the same names. */
export interface BedrockEnv {
  AI_BEDROCK?: string | undefined;
  AWS_ACCESS_KEY_ID?: string | undefined;
  AWS_SECRET_ACCESS_KEY?: string | undefined;
  AWS_SESSION_TOKEN?: string | undefined;
  COS_AWS_CREDENTIALS_FILE?: string | undefined;
}

/**
 * Can Bedrock be called from here: AWS keys or a credentials file in the environment, or
 * AI_BEDROCK=true where the machine has a role of its own (the fleet's box)? The host's
 * `bedrockOn`, plus the credentials file.
 */
export function bedrockReady(env: BedrockEnv): boolean {
  return (
    Boolean(env.AWS_ACCESS_KEY_ID?.trim() && env.AWS_SECRET_ACCESS_KEY?.trim()) ||
    Boolean(env.COS_AWS_CREDENTIALS_FILE?.trim()) ||
    env.AI_BEDROCK?.trim().toLowerCase() === "true"
  );
}

/** The evals' default provider. `credentials` is for tests; by default the environment's. */
export function bedrockProvider(
  env: BedrockEnv,
  credentials: AwsCredentialProvider = awsCredentialProvider({ env }),
): Provider {
  return {
    label: "Amazon Bedrock",
    url: converseUrl,
    headers: {},
    modelId: (model) => routeFor(model).modelId,
    wire: {
      send: (request, io) =>
        awsFetch(
          {
            service: "bedrock",
            region: routeFor(request.model).region,
            credentials,
            // awsFetch takes no signal of its own, so the attempt's timeout rides on the fetch.
            fetch: (url, init) => io.fetch(url, { ...init, signal: io.signal }),
          },
          {
            method: "POST",
            url: converseUrl(request.model),
            headers: { "content-type": "application/json" },
            body: JSON.stringify(toConverse(request)),
          },
        ),
      read: (json, request) => fromConverse(json as ConverseResponse, request.model),
    },
  };
}
