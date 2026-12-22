// The evals' model on Amazon Bedrock (issue #926): the same models, routes and credentials the
// host uses for its model roles. Bedrock's Converse API is called with plain fetch, signed with
// SigV4 by @composable-os/aws; the agent loop's chat-completions shapes are turned into Converse's
// and back here, so the loop, the judge and the reports do not change.
//
// Credentials come as the host's do (@composable-os/aws): AWS keys in the environment, the
// credentials file (COS_AWS_CREDENTIALS_FILE), else the instance's role.

import { type AwsCredentialProvider, awsFetch } from "@composable-os/aws";
import { catalogueModel, routeOf } from "@composable-os/core/ai-roles";
import type {
  AssistantMessage,
  ChatCompletionRequest,
  ChatCompletionResponse,
  ChatMessage,
  ChatToolCall,
} from "./model.ts";

/** One Converse content block, as far as the evals use them. */
export type ConverseBlock =
  | { text: string }
  | { toolUse: { toolUseId: string; name: string; input: unknown } }
  | {
      toolResult: {
        toolUseId: string;
        content: { text: string }[];
      };
    }
  | Record<string, unknown>;

export interface ConverseMessage {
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

export interface ConverseResponse {
  output?: { message?: { role?: string; content?: ConverseBlock[] } };
  stopReason?: string;
  usage?: { inputTokens?: number; outputTokens?: number };
}

/** Where one model is called: Bedrock's id for it (a profile's, `us.…`) and its region. */
export interface BedrockTarget {
  modelId: string;
  region: string;
  /** The catalogue says the model refuses a temperature (Ergo): leave it out. */
  noTemperature: boolean;
}

/**
 * The route for a model id, as the host picks it (`routeOf`): the catalogue's profile for a
 * catalogued model, or the id's own (`us.…`, `au.…`). Null when Bedrock cannot be called for it.
 */
export function bedrockTarget(model: string): BedrockTarget | null {
  const route = routeOf({ provider: "bedrock", model });
  if (!route) return null;
  return {
    modelId: route.modelId,
    region: route.region,
    noTemperature: catalogueModel("bedrock", model)?.noTemperature === true,
  };
}

/** Converse's endpoint for a target. */
export function converseUrl(target: BedrockTarget): string {
  return `https://bedrock-runtime.${target.region}.amazonaws.com/model/${encodeURIComponent(target.modelId)}/converse`;
}

/** A tool call's arguments as an object: Converse takes the input itself, not its JSON. */
function toolInput(args: string): unknown {
  if (!args.trim()) return {};
  try {
    return JSON.parse(args);
  } catch {
    return {};
  }
}

/**
 * A chat-completions request as Converse's: system messages become `system`, tool results go in
 * the user turn that follows the assistant's calls, and turns of one role in a row are merged
 * (Converse wants user and assistant to alternate). Sampling fields Converse has no place for
 * (reasoning_effort, DeepSeek's thinking, response_format) are left out.
 */
export function toConverseRequest(
  request: ChatCompletionRequest,
  target: Pick<BedrockTarget, "noTemperature">,
): ConverseRequest {
  const system: { text: string }[] = [];
  const messages: ConverseMessage[] = [];
  const push = (role: ConverseMessage["role"], blocks: ConverseBlock[]) => {
    if (blocks.length === 0) return;
    const last = messages.at(-1);
    if (last?.role === role) last.content.push(...blocks);
    else messages.push({ role, content: blocks });
  };
  for (const message of request.messages as ChatMessage[]) {
    switch (message.role) {
      case "system":
        if (message.content) system.push({ text: message.content });
        break;
      case "user":
        push("user", message.content ? [{ text: message.content }] : []);
        break;
      case "tool":
        push("user", [
          {
            toolResult: {
              toolUseId: message.tool_call_id,
              content: [{ text: message.content || "(empty)" }],
            },
          },
        ]);
        break;
      case "assistant": {
        const blocks: ConverseBlock[] = [];
        if (typeof message.content === "string" && message.content.trim()) {
          blocks.push({ text: message.content });
        }
        for (const call of message.tool_calls ?? []) {
          blocks.push({
            toolUse: {
              toolUseId: call.id,
              name: call.function.name,
              input: toolInput(call.function.arguments),
            },
          });
        }
        push("assistant", blocks);
        break;
      }
    }
  }
  const inferenceConfig: NonNullable<ConverseRequest["inferenceConfig"]> = {
    ...(request.max_tokens !== undefined ? { maxTokens: request.max_tokens } : {}),
    ...(request.temperature !== undefined && !target.noTemperature
      ? { temperature: request.temperature }
      : {}),
  };
  return {
    messages,
    ...(system.length ? { system } : {}),
    ...(Object.keys(inferenceConfig).length ? { inferenceConfig } : {}),
    ...(request.tools?.length
      ? {
          toolConfig: {
            tools: request.tools.map((tool) => ({
              toolSpec: {
                name: tool.function.name,
                description: tool.function.description,
                inputSchema: { json: tool.function.parameters },
              },
            })),
          },
        }
      : {}),
  };
}

/** Converse's stop reasons in chat-completions' words. */
const FINISH: Record<string, string> = {
  end_turn: "stop",
  stop_sequence: "stop",
  tool_use: "tool_calls",
  max_tokens: "length",
  guardrail_intervened: "content_filter",
  content_filtered: "content_filter",
};

/** A Converse answer as a chat completion: text joined, tool uses as tool calls. */
export function fromConverseResponse(
  response: ConverseResponse,
  model: string,
): ChatCompletionResponse {
  const blocks = response.output?.message?.content;
  if (!Array.isArray(blocks)) {
    throw new Error(`Bedrock returned no message: ${JSON.stringify(response).slice(0, 500)}`);
  }
  const text: string[] = [];
  const calls: ChatToolCall[] = [];
  for (const block of blocks) {
    if ("text" in block && typeof block.text === "string") text.push(block.text);
    if ("toolUse" in block && block.toolUse && typeof block.toolUse === "object") {
      const use = block.toolUse as { toolUseId: string; name: string; input: unknown };
      calls.push({
        id: use.toolUseId,
        type: "function",
        function: { name: use.name, arguments: JSON.stringify(use.input ?? {}) },
      });
    }
  }
  const message: AssistantMessage = {
    role: "assistant",
    content: text.length ? text.join("") : null,
    ...(calls.length ? { tool_calls: calls } : {}),
  };
  const stop = response.stopReason ?? null;
  return {
    model,
    choices: [{ index: 0, message, finish_reason: stop ? (FINISH[stop] ?? stop) : null }],
    usage: {
      prompt_tokens: response.usage?.inputTokens ?? 0,
      completion_tokens: response.usage?.outputTokens ?? 0,
    },
  };
}

/** Sends one signed Converse request for a target (the retry loop is model.ts's). */
export function sendConverse(
  target: BedrockTarget,
  body: ConverseRequest,
  options: { credentials: AwsCredentialProvider; fetch: typeof fetch; signal: AbortSignal },
): Promise<Response> {
  return awsFetch(
    {
      service: "bedrock",
      region: target.region,
      credentials: options.credentials,
      fetch: (url, init) => options.fetch(url, { ...init, signal: options.signal }),
    },
    {
      method: "POST",
      url: converseUrl(target),
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(body),
    },
  );
}
