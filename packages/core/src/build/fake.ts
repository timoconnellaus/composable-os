// A scripted stand-in for the builder's model (role `build`, stage 87): local development, e2e and
// tests run with AI_FAKE_MODEL=true, so the builder's whole tool loop (its MCP server, the dry run,
// the draft) runs without a model. Simple rules on the person's last words, as the scripted
// assistant's (assistant/fake.ts).
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { LanguageModel } from "ai";
import {
  type ChatRequestBody,
  type FakeChatServerOptions,
  fakeChatServer,
  type ScriptedReply,
} from "../assistant/fake.ts";

function textOf(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((p) => (p && typeof p === "object" && "text" in p ? String(p.text) : ""))
      .join("");
  }
  return "";
}

/** The person's words, without the tail block the turn put before them. */
function wordsOf(raw: string): string {
  const end = raw.lastIndexOf("</context>");
  return (end >= 0 ? raw.slice(end + "</context>".length) : raw).trim();
}

const change = (name: string, input: Record<string, unknown>, reason: string): ScriptedReply => ({
  toolCalls: [{ name: "call_operation", arguments: { name, input, reason } }],
});

/** "projects" → "Project". */
function singular(id: string): string {
  const one = id.endsWith("s") ? id.slice(0, -1) : id;
  return one.charAt(0).toUpperCase() + one.slice(1);
}

/**
 * The scripted builder's extension for "add a record called Projects": a record linked to an
 * organisation, with a status, a budget and a lead, and a board by status.
 */
export function recordSource(id: string): string {
  const object = singular(id).toLowerCase();
  const label = singular(id);
  const plural = `${label}s`;
  return `import { defineExtension } from "@composable-os/sdk";

export default defineExtension({
  id: "${id}",
  version: "1.0.0",
  contractVersion: 1,
  label: "${plural}",
  objects: {
    ${object}: {
      role: "work",
      queue: { waiting: ["planned", "active"], field: "status" },
      label: "${label}",
      plural: "${plural}",
      icon: "folder-kanban",
      titleField: "name",
      description: "${plural} the business runs for its clients.",
      fields: {
        name: { type: "text", label: "Name", required: true },
        organisation: { type: "relation", label: "Client", to: "organisation" },
        status: {
          type: "select",
          label: "Status",
          options: [
            { value: "planned", label: "Planned" },
            { value: "active", label: "Active" },
            { value: "done", label: "Done" },
          ],
          board: true,
        },
        budget: { type: "currency", label: "Budget" },
        lead: { type: "user", label: "Lead" },
      },
    },
  },
  views: {
    board: { label: "${plural} by status", object: "${id}.${object}", type: "board", groupBy: "status" },
  },
});
`;
}

/** The rules: deterministic answers and builder tool calls for the e2e journey and tests. */
export function scriptedBuilder(body: ChatRequestBody): ScriptedReply {
  const messages = body.messages ?? [];
  const last = messages.at(-1);
  if (last?.role === "tool") {
    const result = textOf(last.content);
    try {
      const parsed = JSON.parse(result) as {
        change?: { words?: string };
        error?: { message?: string };
      };
      // A business's own extension (stage 87 step 3): written, then put in the draft.
      const written = parsed as { id?: unknown; written?: unknown };
      if (typeof written.id === "string" && Array.isArray(written.written)) {
        return change("build.extension", { id: written.id }, `New record: ${singular(written.id)}`);
      }
      if (parsed.change?.words) {
        return {
          content: `In the draft: ${parsed.change.words}. Check it in Changes, then press Publish when you are ready.`,
        };
      }
      if (parsed.error?.message) return { content: `I could not do that: ${parsed.error.message}` };
    } catch {
      // Not JSON: say what came back.
    }
    return { content: "Done." };
  }
  const raw = textOf(last?.content);
  const text = wordsOf(raw);
  // Pointing (step 6): the names of what the person pointed at ride in the <context> block.
  if (/\bwhat am i pointing at\b/i.test(text)) {
    const pointed = /Pointed at in the preview:\n([\s\S]*?)(?:\n[A-Z][^\n]*:|\n<\/context>|$)/.exec(
      raw,
    )?.[1];
    return {
      content: pointed
        ? `You pointed at:\n${pointed.trim()}`
        : "You have not pointed at anything. Press Point over the preview, then click something.",
    };
  }
  // Running the business is not the builder's: it tries, and the refusal comes back.
  const name = /\b(?:call|rename) (?:the|my|our) business(?: to)? (.+)$/i.exec(text)?.[1];
  if (name) {
    const orgName = name
      .replace(/[.!?"]+$/, "")
      .trim()
      .slice(0, 120);
    return change("settings.update", { orgName }, `Business name: ${orgName}`);
  }
  const record = /\b(?:make|add) (?:a )?record called ([A-Za-z][A-Za-z0-9]*)/i.exec(text)?.[1];
  if (record) {
    const id = record.toLowerCase().slice(0, 30);
    return {
      toolCalls: [
        {
          name: "call_operation",
          arguments: {
            name: "extension.write",
            input: { id, files: { "index.ts": recordSource(id) } },
            reason: `New record: ${singular(id)}`,
          },
        },
      ],
    };
  }
  const dashboard = /\b(?:make|add) a dashboard called (.+)$/i.exec(text)?.[1];
  if (dashboard) {
    const title = dashboard
      .replace(/[.!?"]+$/, "")
      .trim()
      .slice(0, 120);
    return change("dashboard.create", { title, shared: true }, `New dashboard: ${title}`);
  }
  // Something the builder may not do: it tries, and the refusal comes back as the result.
  const forbidden = /\b(publish|eject)\b/i.exec(text)?.[1]?.toLowerCase();
  if (forbidden) {
    return change(
      forbidden === "publish" ? "build.publish" : "extension.eject",
      forbidden === "publish" ? { through: 1 } : { id: "deals" },
      "Asked to in the chat",
    );
  }
  return {
    content:
      'I\'m the builder. Tell me what your app needs, for example "Add a record called Projects" or "Add a dashboard called This month", and it goes in the draft for you to publish.',
  };
}

/** The scripted builder as an AI SDK language model. */
export function fakeBuilderModel(options: FakeChatServerOptions = {}): LanguageModel {
  const server = fakeChatServer(scriptedBuilder, options);
  return createOpenAICompatible({
    name: "fake",
    baseURL: "https://fake-builder.invalid/v1",
    fetch: server.fetch,
  }).chatModel("fake-builder");
}
