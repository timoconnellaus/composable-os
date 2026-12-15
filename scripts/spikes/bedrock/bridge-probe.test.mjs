// Stage 71 step 1 (COS-120): the bridge and the probe end to end against a fake Bedrock.
import assert from "node:assert/strict";
import { test } from "node:test";
import { startBridge } from "./bridge.mjs";
import { runProbe } from "./probe.mjs";

const reply = (content, stopReason = "end_turn") => ({
  output: { message: { role: "assistant", content } },
  stopReason,
  usage: { inputTokens: 3, outputTokens: 2 },
});

async function withBridge(fake, fn) {
  const bridge = await startBridge({ port: 0, client: fake, log: () => {} });
  try {
    await fn(`http://127.0.0.1:${bridge.port}/v1`);
  } finally {
    await bridge.close();
  }
}

test("bridge: chat completions go to Converse in the profile's region and come back", async () => {
  const calls = [];
  const fake = {
    converse: async (modelId, body, region) => {
      calls.push({ modelId, body, region });
      return reply([{ toolUse: { toolUseId: "t1", name: "find", input: { q: "x" } } }], "tool_use");
    },
  };
  await withBridge(fake, async (base) => {
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer any" },
      body: JSON.stringify({
        model: "us.amazon.ergo-1.0",
        messages: [{ role: "user", content: "hi" }],
      }),
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.choices[0].finish_reason, "tool_calls");
    assert.equal(json.choices[0].message.tool_calls[0].function.name, "find");
  });
  assert.equal(calls[0].region, "us-east-1");
  assert.equal(calls[0].modelId, "us.amazon.ergo-1.0");
});

test("bridge: a streamed request gets one chunk per part, usage and [DONE]", async () => {
  const fake = { converse: async () => reply([{ text: "Hello" }]) };
  await withBridge(fake, async (base) => {
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        model: "au.amazon.nova-2-lite-v1:0",
        stream: true,
        stream_options: { include_usage: true },
        messages: [{ role: "user", content: "hi" }],
      }),
    });
    const text = await res.text();
    assert.match(res.headers.get("content-type"), /text\/event-stream/);
    assert.match(text, /"delta":\{"role":"assistant","content":"Hello"\}/);
    assert.match(text, /"finish_reason":"stop"/);
    assert.match(text, /"prompt_tokens":3/);
    assert.match(text, /data: \[DONE\]/);
  });
});

test("bridge: native structured output refused falls back to a JSON-only instruction", async () => {
  const bodies = [];
  const fake = {
    converse: async (_m, body) => {
      bodies.push(body);
      if (body.outputConfig)
        throw Object.assign(new Error("ValidationException: outputConfig not supported"), {
          status: 400,
        });
      return reply([{ text: '{"a":1}' }]);
    },
  };
  await withBridge(fake, async (base) => {
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        model: "us.amazon.ergo-1.0",
        response_format: {
          type: "json_schema",
          json_schema: { name: "x", schema: { type: "object" } },
        },
        messages: [{ role: "user", content: "hi" }],
      }),
    });
    assert.equal(res.status, 200);
  });
  assert.equal(bodies.length, 2);
  assert.equal(bodies[1].outputConfig, undefined);
  assert.match(bodies[1].system.at(-1).text, /single JSON object/);
});

test("bridge: embeddings go to InvokeModel", async () => {
  const fake = {
    invoke: async (modelId) => ({ embedding: modelId.includes("titan") ? [0.1, 0.2] : [] }),
  };
  await withBridge(fake, async (base) => {
    const res = await fetch(`${base}/embeddings`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ model: "amazon.titan-embed-text-v2:0", input: ["a", "b"] }),
    });
    const json = await res.json();
    assert.equal(json.data.length, 2);
    assert.deepEqual(json.data[1].embedding, [0.1, 0.2]);
  });
});

test("bridge: a Bedrock error comes back with its status", async () => {
  const fake = {
    converse: async () => Promise.reject(Object.assign(new Error("AccessDenied"), { status: 403 })),
  };
  await withBridge(fake, async (base) => {
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ model: "m", messages: [{ role: "user", content: "hi" }] }),
    });
    assert.equal(res.status, 403);
  });
});

test("probe: discovers Ergo, routes it, runs every check and writes the record", async () => {
  const models = {
    "ap-southeast-2": [
      {
        modelId: "amazon.titan-embed-text-v2:0",
        providerName: "Amazon",
        inputModalities: ["TEXT"],
        outputModalities: ["EMBEDDING"],
        inferenceTypesSupported: ["ON_DEMAND"],
      },
      {
        modelId: "amazon.nova-2-lite-v1:0",
        providerName: "Amazon",
        inputModalities: ["TEXT", "IMAGE"],
        outputModalities: ["TEXT"],
        inferenceTypesSupported: ["INFERENCE_PROFILE"],
      },
    ],
    "us-east-1": [
      {
        modelId: "amazon.ergo-1.0",
        providerName: "Amazon",
        inputModalities: ["TEXT"],
        outputModalities: ["TEXT"],
        inferenceTypesSupported: ["INFERENCE_PROFILE"],
      },
    ],
  };
  const profiles = {
    "ap-southeast-2": [{ inferenceProfileId: "au.amazon.nova-2-lite-v1:0" }],
    "us-east-1": [
      { inferenceProfileId: "us.amazon.ergo-1.0" },
      { inferenceProfileId: "global.amazon.ergo-1.0" },
    ],
  };
  const seen = [];
  const fake = {
    listFoundationModels: async (region) => models[region],
    listInferenceProfiles: async (region) => profiles[region],
    converse: async (modelId, body) => {
      seen.push(modelId);
      const prompt = JSON.stringify(body.messages);
      if (body.toolConfig) {
        if (prompt.includes("toolResult"))
          return reply([{ text: "Acme's phone is 02 5550 1234." }]);
        return reply(
          [{ toolUse: { toolUseId: "t", name: "find_organisation", input: { name: "Acme" } } }],
          "tool_use",
        );
      }
      if (body.messages[0].content.some((b) => b.image)) return reply([{ text: "Red" }]);
      return reply([{ text: "{}" }]);
    },
    invoke: async () => ({ embedding: [1, 0, 0] }),
  };
  const record = await runProbe({
    client: fake,
    now: new Date("2026-12-14T00:00:00Z"),
    context: false,
  });
  const review = record.roles.find((r) => r.role === "review");
  assert.equal(review.model, "amazon.ergo-1.0");
  assert.equal(review.route.modelId, "us.amazon.ergo-1.0");
  const core = record.roles.find((r) => r.role === "assistant.core");
  assert.ok(core.checks.find((c) => c.name === "tool use").ok);
  const vision = record.roles.find(
    (r) => r.role === "vision" && r.model === "amazon.nova-2-lite-v1:0",
  );
  assert.equal(vision.route.profile, "Australian");
  const embed = record.roles.find((r) => r.role === "embed");
  assert.equal(embed.route.profile, "Sydney, in region");
  assert.match(embed.checks.map((c) => c.detail).join(" "), /3 dimensions/);
  assert.ok(seen.includes("au.amazon.nova-2-lite-v1:0"));
  assert.match(record.markdown, /\| review \| amazon\.ergo-1\.0 \| US/);
});
