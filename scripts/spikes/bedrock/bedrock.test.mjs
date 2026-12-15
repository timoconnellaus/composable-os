// Stage 71 step 1 (COS-120): the spike's pure parts, with no AWS. Run: node --test scripts/spikes/bedrock/
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  canonicalPath,
  chooseRoute,
  credentialsFromEnv,
  embedBody,
  fromConverse,
  parseEmbedding,
  regionForModelId,
  signRequest,
  toConverse,
} from "./bedrock.mjs";
import { checkClassify, checkDictation, checkExtract, checkRetrieval, cosine } from "./checks.mjs";
import { pngSquare } from "./png.mjs";
import { renderReport } from "./report.mjs";

// AWS's SigV4 test suite, case get-vanilla (aws-sig-v4-test-suite).
test("SigV4 signs AWS's get-vanilla test case to its published signature", () => {
  const headers = signRequest({
    method: "GET",
    url: "https://example.amazonaws.com/",
    headers: {},
    body: "",
    service: "service",
    region: "us-east-1",
    credentials: {
      accessKeyId: "AKIDEXAMPLE",
      secretAccessKey: "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY",
    },
    now: new Date("2015-08-30T12:36:00Z"),
    signPayloadHeader: false,
  });
  assert.equal(
    headers.authorization,
    "AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE/20150830/us-east-1/service/aws4_request, " +
      "SignedHeaders=host;x-amz-date, " +
      "Signature=5fa00fa31553b73ebf1942676e86291e8372ff2a2260956d9b8aae1d763fbf31",
  );
});

test("SigV4 adds the session token and escapes a model id's colon in the path", () => {
  const headers = signRequest({
    method: "POST",
    url: "https://bedrock-runtime.ap-southeast-2.amazonaws.com/model/amazon.titan-embed-text-v2:0/invoke",
    headers: { "content-type": "application/json" },
    body: "{}",
    service: "bedrock",
    region: "ap-southeast-2",
    credentials: { accessKeyId: "A", secretAccessKey: "S", sessionToken: "T" },
    now: new Date("2026-12-14T00:00:00Z"),
  });
  assert.equal(headers["x-amz-security-token"], "T");
  assert.match(
    headers.authorization,
    /SignedHeaders=content-type;host;x-amz-content-sha256;x-amz-date;x-amz-security-token/,
  );
});

test("SigV4's canonical path encodes the sent path again (a model id's colon becomes %253A)", () => {
  assert.equal(
    canonicalPath(`/model/${encodeURIComponent("amazon.titan-embed-text-v2:0")}/invoke`),
    "/model/amazon.titan-embed-text-v2%253A0/invoke",
  );
  assert.equal(canonicalPath("/"), "/");
});

test("credentials: a Bedrock API key wins; access keys otherwise; none is an error", () => {
  assert.deepEqual(credentialsFromEnv({ AWS_BEARER_TOKEN_BEDROCK: "k", AWS_ACCESS_KEY_ID: "a" }), {
    bearer: "k",
  });
  assert.deepEqual(
    credentialsFromEnv({
      AWS_ACCESS_KEY_ID: "a",
      AWS_SECRET_ACCESS_KEY: "s",
      AWS_SESSION_TOKEN: "t",
    }),
    { accessKeyId: "a", secretAccessKey: "s", sessionToken: "t" },
  );
  assert.throws(() => credentialsFromEnv({}), /No AWS credentials/);
});

test("the region a model id is called in follows its profile prefix", () => {
  assert.equal(regionForModelId("au.amazon.nova-2-lite-v1:0"), "ap-southeast-2");
  assert.equal(regionForModelId("us.amazon.ergo-1.0"), "us-east-1");
  assert.equal(regionForModelId("global.amazon.ergo-1.0"), "us-east-1");
  assert.equal(regionForModelId("amazon.titan-embed-text-v2:0"), "ap-southeast-2");
  assert.equal(regionForModelId("amazon.titan-embed-text-v2:0", "us-east-1"), "us-east-1");
});

// Decision 23: the Australian profile where a model has one, otherwise the US. Sydney in-region
// on-demand counts as Australian; APAC and Global are neither.
test("chooseRoute: Australian profile first, then Sydney in region, then the US profile", () => {
  const catalogue = {
    sydney: {
      profiles: ["au.amazon.nova-2-lite-v1:0", "apac.amazon.nova-pro-v1:0"],
      onDemand: ["amazon.titan-embed-text-v2:0"],
    },
    us: {
      profiles: ["us.amazon.ergo-1.0", "global.amazon.ergo-1.0", "us.amazon.nova-2-lite-v1:0"],
      onDemand: ["amazon.titan-embed-text-v2:0"],
    },
  };
  assert.deepEqual(chooseRoute("amazon.nova-2-lite-v1:0", catalogue), {
    modelId: "au.amazon.nova-2-lite-v1:0",
    region: "ap-southeast-2",
    profile: "Australian",
  });
  assert.deepEqual(chooseRoute("amazon.titan-embed-text-v2:0", catalogue), {
    modelId: "amazon.titan-embed-text-v2:0",
    region: "ap-southeast-2",
    profile: "Sydney, in region",
  });
  assert.deepEqual(chooseRoute("amazon.ergo-1.0", catalogue), {
    modelId: "us.amazon.ergo-1.0",
    region: "us-east-1",
    profile: "US",
  });
  // APAC only: not Australian, not US, so no route under decision 23.
  assert.equal(chooseRoute("amazon.nova-pro-v1:0", catalogue), null);
});

test("toConverse: system, tools, a tool round trip and JSON mode", () => {
  const body = toConverse({
    model: "us.amazon.ergo-1.0",
    max_tokens: 400,
    temperature: 0,
    response_format: { type: "json_object" },
    tools: [
      {
        type: "function",
        function: {
          name: "find",
          description: "Find",
          parameters: { type: "object", properties: {} },
        },
      },
    ],
    tool_choice: "required",
    messages: [
      { role: "system", content: "Be brief." },
      { role: "user", content: "Find Acme" },
      {
        role: "assistant",
        content: null,
        tool_calls: [
          { id: "c1", type: "function", function: { name: "find", arguments: '{"q":"Acme"}' } },
        ],
      },
      { role: "tool", tool_call_id: "c1", content: '{"id":1}' },
      { role: "user", content: "Thanks" },
    ],
  });
  assert.equal(body.system[0].text, "Be brief.");
  assert.match(body.system[1].text, /single JSON object/);
  assert.deepEqual(body.inferenceConfig, { maxTokens: 400, temperature: 0 });
  assert.deepEqual(body.toolConfig.toolChoice, { any: {} });
  assert.equal(body.toolConfig.tools[0].toolSpec.inputSchema.json.type, "object");
  assert.deepEqual(body.messages[1].content[0].toolUse, {
    toolUseId: "c1",
    name: "find",
    input: { q: "Acme" },
  });
  // The tool result and the next user turn are one user message: Converse alternates roles.
  assert.equal(body.messages.length, 3);
  assert.equal(body.messages[2].role, "user");
  assert.equal(body.messages[2].content[0].toolResult.toolUseId, "c1");
  assert.equal(body.messages[2].content[1].text, "Thanks");
});

test("toConverse: an image data URL becomes an image block; json_schema asks for native output", () => {
  const body = toConverse({
    model: "m",
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: "Colour?" },
          { type: "image_url", image_url: { url: "data:image/png;base64,AAAA" } },
        ],
      },
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "answer",
        schema: { type: "object", properties: { c: { type: "string" } } },
      },
    },
  });
  assert.deepEqual(body.messages[0].content[1], {
    image: { format: "png", source: { bytes: "AAAA" } },
  });
  assert.equal(body.outputConfig.textFormat.type, "json_schema");
  assert.equal(body.outputConfig.textFormat.structure.jsonSchema.name, "answer");
  assert.equal(typeof body.outputConfig.textFormat.structure.jsonSchema.schema, "string");
});

test("fromConverse: text, tool calls, stop reasons and usage", () => {
  const reply = fromConverse(
    {
      output: {
        message: {
          role: "assistant",
          content: [
            { reasoningContent: { reasoningText: { text: "hmm" } } },
            { text: "Looking." },
            { toolUse: { toolUseId: "t1", name: "find", input: { q: "Acme" } } },
          ],
        },
      },
      stopReason: "tool_use",
      usage: { inputTokens: 10, outputTokens: 5 },
    },
    "us.amazon.ergo-1.0",
  );
  assert.equal(reply.choices[0].finish_reason, "tool_calls");
  assert.equal(reply.choices[0].message.content, "Looking.");
  assert.deepEqual(reply.choices[0].message.tool_calls[0].function, {
    name: "find",
    arguments: '{"q":"Acme"}',
  });
  assert.deepEqual(reply.usage, { prompt_tokens: 10, completion_tokens: 5 });
  assert.equal(
    fromConverse({ output: { message: { content: [] } }, stopReason: "max_tokens" }, "m").choices[0]
      .finish_reason,
    "length",
  );
});

test("embeddings: each family's request body, and the vector found in any reply shape", () => {
  assert.deepEqual(embedBody("amazon.titan-embed-text-v2:0", "hi", 512), {
    inputText: "hi",
    dimensions: 512,
    normalize: true,
  });
  assert.equal(
    embedBody("amazon.nova-2-multimodal-embeddings-v1:0", "hi", 1024).singleEmbeddingParams
      .embeddingDimension,
    1024,
  );
  assert.deepEqual(embedBody("cohere.embed-v4:0", "hi"), {
    texts: ["hi"],
    input_type: "search_document",
  });
  assert.deepEqual(parseEmbedding({ embedding: [1, 2] }), [1, 2]);
  assert.deepEqual(
    parseEmbedding({ embeddings: [{ embeddingType: "TEXT", embedding: [3] }] }),
    [3],
  );
  assert.deepEqual(parseEmbedding({ embeddings: { float: [[4, 5]] } }), [4, 5]);
  assert.throws(() => parseEmbedding({ nothing: true }), /No embedding/);
});

test("checks: classify, extract and dictation score against their expected answers", () => {
  assert.deepEqual(
    checkClassify(["billing", "Support ", "sales"], ["billing", "support", "spam"]),
    {
      passed: 2,
      total: 3,
      failures: ["case 3: expected spam, got sales"],
    },
  );
  const extract = checkExtract(
    ['{"name":"Ann","phone":"0400"}', "not json"],
    [{ name: "Ann", phone: "0400" }, { name: "Bo" }],
  );
  assert.equal(extract.passed, 1);
  assert.equal(checkDictation(["Send it Friday."], ["send it friday"]).passed, 1);
});

test("checks: retrieval recall@1 and cosine", () => {
  assert.equal(cosine([1, 0], [1, 0]), 1);
  const r = checkRetrieval(
    [
      [1, 0],
      [0, 1],
    ],
    [
      [0.9, 0.1],
      [0.2, 0.8],
    ],
  );
  assert.equal(r.passed, 2);
});

test("pngSquare makes a valid PNG", () => {
  const png = pngSquare(8, [255, 0, 0]);
  assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.equal(png.subarray(12, 16).toString("ascii"), "IHDR");
});

test("the report lists each role's model, profile and checks", () => {
  const md = renderReport({
    at: "2026-12-14T00:00:00Z",
    catalogue: { ergo: [{ id: "us.amazon.ergo-1.0", region: "us-east-1" }] },
    roles: [
      {
        role: "review",
        model: "amazon.ergo-1.0",
        route: { modelId: "us.amazon.ergo-1.0", region: "us-east-1", profile: "US" },
        checks: [{ name: "json", ok: true, detail: "parsed" }],
      },
    ],
  });
  assert.match(md, /\| review \| amazon\.ergo-1\.0 \| US \(`us\.amazon\.ergo-1\.0`/);
  assert.match(md, /json: pass/);
});
