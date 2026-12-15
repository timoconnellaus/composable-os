// Stage 71 step 1 (COS-120): a dependency-free Bedrock client for the spike. SigV4 by hand (or a
// Bedrock API key), the Converse and InvokeModel calls, the catalogue lists, and the translation
// between OpenAI's chat-completions format (what the repo's evals speak) and Converse.
// Spike code: it lives on aws/COS-120-spike only. Stage 71 step 2 builds the real provider.
import { createHash, createHmac } from "node:crypto";

export const SYDNEY = "ap-southeast-2";
export const US = "us-east-1";

// --- Credentials -----------------------------------------------------------------------------

/** From the shell only: a Bedrock API key, or temporary access keys. Never read from a file. */
export function credentialsFromEnv(env) {
  if (env.AWS_BEARER_TOKEN_BEDROCK) return { bearer: env.AWS_BEARER_TOKEN_BEDROCK };
  if (env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY) {
    return {
      accessKeyId: env.AWS_ACCESS_KEY_ID,
      secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
      ...(env.AWS_SESSION_TOKEN ? { sessionToken: env.AWS_SESSION_TOKEN } : {}),
    };
  }
  throw new Error(
    "No AWS credentials in this shell. Export temporary keys (AWS_ACCESS_KEY_ID, " +
      "AWS_SECRET_ACCESS_KEY, AWS_SESSION_TOKEN), e.g. from the IAM Identity Center portal's " +
      "'Access keys' or `aws configure export-credentials --format env`, then run it again.",
  );
}

// --- SigV4 -----------------------------------------------------------------------------------

const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const hmac = (key, data) => createHmac("sha256", key).update(data).digest();
/** RFC 3986 encoding, as SigV4 wants it. */
const rfc3986 = (s) =>
  encodeURIComponent(s).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );

/**
 * Signs a request; returns the headers to send (the given ones plus host, x-amz-date,
 * x-amz-content-sha256 unless `signPayloadHeader` is false, the session token and authorization).
 * The URL's path must already be encoded once (as sent); SigV4 for non-S3 encodes it again.
 */
export function signRequest({
  method,
  url,
  headers = {},
  body = "",
  service,
  region,
  credentials,
  now = new Date(),
  signPayloadHeader = true,
}) {
  const u = new URL(url);
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const day = amzDate.slice(0, 8);
  const payloadHash = sha256(body);
  const all = { ...lower(headers), host: u.host, "x-amz-date": amzDate };
  if (signPayloadHeader) all["x-amz-content-sha256"] = payloadHash;
  if (credentials.sessionToken) all["x-amz-security-token"] = credentials.sessionToken;
  const names = Object.keys(all).sort();
  const canonicalHeaders = names
    .map((n) => `${n}:${String(all[n]).trim().replace(/\s+/g, " ")}\n`)
    .join("");
  const signedHeaders = names.join(";");
  const path = canonicalPath(u.pathname);
  const query = [...u.searchParams.entries()]
    .map(([k, v]) => [rfc3986(k), rfc3986(v)])
    .sort(([a, x], [b, y]) => (a === b ? (x < y ? -1 : 1) : a < b ? -1 : 1))
    .map(([k, v]) => `${k}=${v}`)
    .join("&");
  const canonicalRequest = [method, path, query, canonicalHeaders, signedHeaders, payloadHash].join(
    "\n",
  );
  const scope = `${day}/${region}/${service}/aws4_request`;
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256(canonicalRequest)].join("\n");
  let key = hmac(`AWS4${credentials.secretAccessKey}`, day);
  key = hmac(key, region);
  key = hmac(key, service);
  key = hmac(key, "aws4_request");
  const signature = createHmac("sha256", key).update(stringToSign).digest("hex");
  return {
    ...all,
    authorization: `AWS4-HMAC-SHA256 Credential=${credentials.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
}

/** SigV4's canonical path for a non-S3 service: the already-encoded path encoded again. */
export const canonicalPath = (pathname) =>
  pathname === "/"
    ? "/"
    : pathname
        .split("/")
        .map((seg) => rfc3986(seg))
        .join("/");

const lower = (h) => Object.fromEntries(Object.entries(h).map(([k, v]) => [k.toLowerCase(), v]));

// --- Calling Bedrock -------------------------------------------------------------------------

export class BedrockError extends Error {
  constructor(status, body, what) {
    super(`${what}: HTTP ${status}: ${body.slice(0, 600)}`);
    this.status = status;
  }
}

/** One signed call. `plane` is "runtime" (bedrock-runtime) or "control" (bedrock). */
export async function bedrockCall({
  credentials,
  region,
  plane,
  method = "POST",
  path,
  body,
  fetchImpl = fetch,
}) {
  const host = `${plane === "runtime" ? "bedrock-runtime" : "bedrock"}.${region}.amazonaws.com`;
  const url = `https://${host}${path}`;
  const text = body === undefined ? "" : JSON.stringify(body);
  const base = body === undefined ? {} : { "content-type": "application/json" };
  const headers = credentials.bearer
    ? { ...base, authorization: `Bearer ${credentials.bearer}` }
    : signRequest({
        method,
        url,
        headers: base,
        body: text,
        service: "bedrock",
        region,
        credentials,
      });
  delete headers.host;
  const res = await fetchImpl(url, {
    method,
    headers,
    body: body === undefined ? undefined : text,
  });
  const out = await res.text();
  if (!res.ok) throw new BedrockError(res.status, out, `${method} ${host}${path.split("?")[0]}`);
  return out ? JSON.parse(out) : {};
}

const modelPath = (modelId, action) => `/model/${encodeURIComponent(modelId)}/${action}`;

export const converse = (credentials, modelId, body, region = regionForModelId(modelId)) =>
  bedrockCall({
    credentials,
    region,
    plane: "runtime",
    path: modelPath(modelId, "converse"),
    body,
  });

export const invokeModel = (credentials, modelId, body, region = regionForModelId(modelId)) =>
  bedrockCall({ credentials, region, plane: "runtime", path: modelPath(modelId, "invoke"), body });

/** System-defined inference profiles in a region (every page). */
export async function listInferenceProfiles(credentials, region) {
  const out = [];
  let next;
  do {
    const q = new URLSearchParams({ maxResults: "1000", typeEquals: "SYSTEM_DEFINED" });
    if (next) q.set("nextToken", next);
    const page = await bedrockCall({
      credentials,
      region,
      plane: "control",
      method: "GET",
      path: `/inference-profiles?${q}`,
    });
    out.push(...(page.inferenceProfileSummaries ?? []));
    next = page.nextToken;
  } while (next);
  return out;
}

export async function listFoundationModels(credentials, region) {
  const page = await bedrockCall({
    credentials,
    region,
    plane: "control",
    method: "GET",
    path: "/foundation-models",
  });
  return page.modelSummaries ?? [];
}

// --- Where a call goes (decision 23) ---------------------------------------------------------

/** The region a model id is called in: its profile's home, else the given default (Sydney). */
export function regionForModelId(modelId, fallback = SYDNEY) {
  if (modelId.startsWith("au.")) return SYDNEY;
  if (modelId.startsWith("us.") || modelId.startsWith("global.")) return US;
  if (modelId.startsWith("apac.")) return SYDNEY;
  return fallback;
}

/**
 * The route for a base model id: the Australian profile, else Sydney in region (on demand), else
 * the US profile. APAC and Global profiles are neither Australian nor US, so they never qualify.
 * `catalogue` is { sydney: { profiles, onDemand }, us: { profiles, onDemand } } of model ids.
 */
export function chooseRoute(baseModelId, catalogue) {
  if (catalogue.sydney.profiles.includes(`au.${baseModelId}`)) {
    return { modelId: `au.${baseModelId}`, region: SYDNEY, profile: "Australian" };
  }
  if (catalogue.sydney.onDemand.includes(baseModelId)) {
    return { modelId: baseModelId, region: SYDNEY, profile: "Sydney, in region" };
  }
  if (catalogue.us.profiles.includes(`us.${baseModelId}`)) {
    return { modelId: `us.${baseModelId}`, region: US, profile: "US" };
  }
  return null;
}

// --- OpenAI chat-completions <-> Converse ----------------------------------------------------

export const JSON_ONLY = "Reply with a single JSON object only: no prose, no code fence.";

function userBlocks(content) {
  if (typeof content === "string") return [{ text: content }];
  return content.map((part) => {
    if (part.type === "text") return { text: part.text };
    if (part.type === "image_url") {
      const m = /^data:image\/(\w+);base64,(.*)$/s.exec(part.image_url.url);
      if (!m) throw new Error("Only data: URLs are supported for images");
      return { image: { format: m[1] === "jpg" ? "jpeg" : m[1], source: { bytes: m[2] } } };
    }
    throw new Error(`Unsupported content part ${part.type}`);
  });
}

/** An OpenAI chat-completions request as a Converse body. */
export function toConverse(req) {
  const system = [];
  const messages = [];
  const push = (role, blocks) => {
    const last = messages.at(-1);
    if (last && last.role === role) last.content.push(...blocks);
    else messages.push({ role, content: [...blocks] });
  };
  for (const m of req.messages) {
    if (m.role === "system") system.push({ text: m.content });
    else if (m.role === "user") push("user", userBlocks(m.content));
    else if (m.role === "tool") {
      push("user", [
        { toolResult: { toolUseId: m.tool_call_id, content: [{ text: String(m.content) }] } },
      ]);
    } else if (m.role === "assistant") {
      const blocks = [];
      if (m.content) blocks.push({ text: m.content });
      for (const call of m.tool_calls ?? []) {
        blocks.push({
          toolUse: {
            toolUseId: call.id,
            name: call.function.name,
            input: JSON.parse(call.function.arguments || "{}"),
          },
        });
      }
      if (blocks.length) push("assistant", blocks);
    }
  }
  const body = { messages };
  const format = req.response_format?.type;
  if (format === "json_object") system.push({ text: JSON_ONLY });
  if (format === "json_schema") {
    const js = req.response_format.json_schema;
    body.outputConfig = {
      textFormat: {
        type: "json_schema",
        structure: { jsonSchema: { name: js.name ?? "answer", schema: JSON.stringify(js.schema) } },
      },
    };
  }
  if (system.length) body.system = system;
  const inference = {};
  if (req.max_tokens !== undefined) inference.maxTokens = req.max_tokens;
  if (req.temperature !== undefined) inference.temperature = req.temperature;
  if (Object.keys(inference).length) body.inferenceConfig = inference;
  if (req.tools?.length) {
    body.toolConfig = {
      tools: req.tools.map((t) => ({
        toolSpec: {
          name: t.function.name,
          description: t.function.description || t.function.name,
          inputSchema: { json: t.function.parameters ?? { type: "object", properties: {} } },
        },
      })),
    };
    // "auto" and unset leave Converse's default (auto); "none" is not in Converse, also left out.
    const choice = req.tool_choice;
    if (choice === "required") body.toolConfig.toolChoice = { any: {} };
    else if (choice && typeof choice === "object")
      body.toolConfig.toolChoice = { tool: { name: choice.function.name } };
  }
  return body;
}

const STOP = {
  end_turn: "stop",
  stop_sequence: "stop",
  tool_use: "tool_calls",
  max_tokens: "length",
  guardrail_intervened: "content_filter",
  content_filtered: "content_filter",
};

/** A Converse reply as an OpenAI chat-completions response. */
export function fromConverse(res, model) {
  const blocks = res.output?.message?.content ?? [];
  const text = blocks
    .filter((b) => typeof b.text === "string")
    .map((b) => b.text)
    .join("");
  const calls = blocks
    .filter((b) => b.toolUse)
    .map((b) => ({
      id: b.toolUse.toolUseId,
      type: "function",
      function: { name: b.toolUse.name, arguments: JSON.stringify(b.toolUse.input ?? {}) },
    }));
  const message = { role: "assistant", content: text || (calls.length ? null : "") };
  if (calls.length) message.tool_calls = calls;
  const out = {
    id: `bridge-${Date.now()}`,
    model,
    choices: [{ index: 0, message, finish_reason: STOP[res.stopReason] ?? res.stopReason ?? null }],
  };
  if (res.usage)
    out.usage = { prompt_tokens: res.usage.inputTokens, completion_tokens: res.usage.outputTokens };
  return out;
}

// --- Embeddings ------------------------------------------------------------------------------

/** The InvokeModel body for an embedding model's family. */
export function embedBody(modelId, text, dimensions) {
  const base = modelId.replace(/^(au|us|apac|global|eu)\./, "");
  if (base.startsWith("amazon.titan-embed")) {
    return { inputText: text, ...(dimensions ? { dimensions } : {}), normalize: true };
  }
  if (base.startsWith("amazon.nova") && base.includes("embed")) {
    return {
      taskType: "SINGLE_EMBEDDING",
      singleEmbeddingParams: {
        embeddingPurpose: "GENERIC_INDEX",
        embeddingDimension: dimensions ?? 1024,
        text: { truncationMode: "END", value: text },
      },
    };
  }
  if (base.startsWith("cohere.embed")) return { texts: [text], input_type: "search_document" };
  return { inputText: text };
}

const isVector = (v) => Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === "number");

/** The first vector in an embedding reply, whatever its family's shape. */
export function parseEmbedding(reply) {
  const seen = new Set();
  const walk = (v) => {
    if (isVector(v)) return v;
    if (v && typeof v === "object" && !seen.has(v)) {
      seen.add(v);
      for (const key of ["embedding", "embeddings", "float"]) {
        if (key in v) {
          const found = walk(v[key]);
          if (found) return found;
        }
      }
      if (Array.isArray(v))
        for (const item of v) {
          const found = walk(item);
          if (found) return found;
        }
    }
    return null;
  };
  const found = walk(reply);
  if (!found) throw new Error(`No embedding in the reply: ${JSON.stringify(reply).slice(0, 200)}`);
  return found;
}

/** The live client: the seam the bridge and the probe call (tests pass a fake). */
export function liveClient(credentials) {
  return {
    converse: (modelId, body, region) => converse(credentials, modelId, body, region),
    invoke: (modelId, body, region) => invokeModel(credentials, modelId, body, region),
    listFoundationModels: (region) => listFoundationModels(credentials, region),
    listInferenceProfiles: (region) => listInferenceProfiles(credentials, region),
  };
}
