#!/usr/bin/env node
// Stage 71 step 1 (COS-120): a local OpenAI-compatible endpoint in front of Bedrock, so the repo's
// evals (EVAL_BASE_URL) and a local deployment (the `openai-compatible` provider) can run on
// Bedrock models before stage 71 step 2 builds the real provider. Listens on 127.0.0.1 only.
//
//   node scripts/spikes/bedrock/bridge.mjs [--port 8787]
//
// The model id in each request is a Bedrock model or inference profile id (us.amazon.ergo-1.0,
// au.…, amazon.titan-embed-text-v2:0); the region follows its prefix (bedrock.mjs). Credentials
// come from this shell only (bedrock.mjs, credentialsFromEnv). Spike code: aws/COS-120-spike only.
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import {
  credentialsFromEnv,
  embedBody,
  fromConverse,
  JSON_ONLY,
  liveClient,
  parseEmbedding,
  regionForModelId,
  toConverse,
} from "./bedrock.mjs";

async function readJson(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}

function send(res, status, body) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

/** Converse, retrying once without native structured output if Bedrock refuses it. */
async function converseWithFallback(client, model, body, region, log) {
  try {
    return await client.converse(model, body, region);
  } catch (error) {
    if (!body.outputConfig || error.status !== 400) throw error;
    log(
      `  ${model}: native structured output refused (${String(error.message).slice(0, 160)}); retrying with a JSON-only instruction`,
    );
    const { outputConfig: _, ...rest } = body;
    return client.converse(
      model,
      { ...rest, system: [...(rest.system ?? []), { text: JSON_ONLY }] },
      region,
    );
  }
}

function streamReply(res, reply, includeUsage) {
  res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
  const base = {
    id: reply.id,
    object: "chat.completion.chunk",
    created: Math.floor(Date.now() / 1000),
    model: reply.model,
  };
  const write = (obj) => res.write(`data: ${JSON.stringify({ ...base, ...obj })}\n\n`);
  const { message, finish_reason } = reply.choices[0];
  const delta = { role: "assistant" };
  if (message.content) delta.content = message.content;
  if (message.tool_calls)
    delta.tool_calls = message.tool_calls.map((c, index) => ({ index, ...c }));
  write({ choices: [{ index: 0, delta, finish_reason: null }] });
  write({ choices: [{ index: 0, delta: {}, finish_reason }] });
  if (includeUsage && reply.usage) {
    write({
      choices: [],
      usage: {
        ...reply.usage,
        total_tokens: reply.usage.prompt_tokens + reply.usage.completion_tokens,
      },
    });
  }
  res.end("data: [DONE]\n\n");
}

export function startBridge({ port = 8787, client, log = console.log }) {
  const totals = { calls: 0, input: 0, output: 0 };
  const server = createServer(async (req, res) => {
    const started = Date.now();
    try {
      if (req.method === "GET" && req.url === "/v1/models")
        return send(res, 200, { object: "list", data: [] });
      if (req.method !== "POST") return send(res, 404, { error: { message: "not found" } });
      const body = await readJson(req);
      if (req.url === "/v1/chat/completions") {
        const region = regionForModelId(body.model);
        const out = await converseWithFallback(client, body.model, toConverse(body), region, log);
        const reply = fromConverse(out, body.model);
        totals.calls++;
        totals.input += reply.usage?.prompt_tokens ?? 0;
        totals.output += reply.usage?.completion_tokens ?? 0;
        log(
          `${body.model} (${region}) ${Date.now() - started} ms, ${reply.usage?.prompt_tokens ?? "?"} in / ${reply.usage?.completion_tokens ?? "?"} out, ${reply.choices[0].finish_reason}`,
        );
        if (body.stream) return streamReply(res, reply, body.stream_options?.include_usage);
        return send(res, 200, reply);
      }
      if (req.url === "/v1/embeddings") {
        const inputs = Array.isArray(body.input) ? body.input : [body.input];
        const region = regionForModelId(body.model);
        const data = [];
        for (const [index, text] of inputs.entries()) {
          const out = await client.invoke(
            body.model,
            embedBody(body.model, text, body.dimensions),
            region,
          );
          data.push({ object: "embedding", index, embedding: parseEmbedding(out) });
        }
        log(`${body.model} (${region}) ${inputs.length} embeddings, ${Date.now() - started} ms`);
        return send(res, 200, { object: "list", model: body.model, data });
      }
      return send(res, 404, { error: { message: `no route ${req.url}` } });
    } catch (error) {
      const status = Number.isInteger(error.status) ? error.status : 502;
      log(`error ${status}: ${String(error.message).slice(0, 300)}`);
      return send(res, status, {
        error: { message: String(error.message), type: "bedrock_error" },
      });
    }
  });
  return new Promise((resolve) => {
    server.listen(port, "127.0.0.1", () => {
      resolve({
        port: server.address().port,
        totals,
        close: () => new Promise((r) => server.close(r)),
      });
    });
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: { port: { type: "string", default: "8787" } } });
  const client = liveClient(credentialsFromEnv(process.env));
  const bridge = await startBridge({ port: Number(values.port), client });
  console.log(`Bedrock bridge on http://127.0.0.1:${bridge.port}/v1 (Ctrl-C to stop)`);
  process.on("SIGINT", () => {
    console.log(
      `\n${bridge.totals.calls} calls, ${bridge.totals.input} tokens in, ${bridge.totals.output} out`,
    );
    process.exit(0);
  });
}
