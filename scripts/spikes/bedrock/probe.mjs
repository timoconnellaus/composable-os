#!/usr/bin/env node
// Stage 71 step 1 (COS-120): what Bedrock offers for each role, and how the chosen models do.
//
//   node scripts/spikes/bedrock/probe.mjs [--text-model amazon.ergo-1.0] [--no-context]
//
// 1. Lists the foundation models and system inference profiles in Sydney and us-east-1.
// 2. Routes each candidate by decision 23: the Australian profile, Sydney in region, else the US
//    profile (bedrock.mjs, chooseRoute).
// 3. Text roles: Ergo (Tim, 2026-12-14). Checks each role's needs: chat, JSON, native structured
//    output, tool use and a tool round trip, a 70k-token context, and small scored sets for
//    classify, extract and dictation cleanup (the repo has no eval for those).
// 4. vision: every Amazon model with image input that has a route; a red and a blue square.
// 5. embed: every Amazon embedding model with a route (Cohere's too, for comparison); the vector
//    size and recall@1 on a small set of CRM texts.
// Writes reports/<time>.md and .json. Costs well under US$1. Spike code: aws/COS-120-spike only.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import {
  chooseRoute,
  credentialsFromEnv,
  embedBody,
  fromConverse,
  liveClient,
  parseEmbedding,
  SYDNEY,
  toConverse,
  US,
} from "./bedrock.mjs";
import {
  checkClassify,
  checkDictation,
  checkExtract,
  checkRetrieval,
  firstJsonObject,
} from "./checks.mjs";
import { pngSquare } from "./png.mjs";
import { renderReport } from "./report.mjs";

const CLASSIFY = {
  labels: ["billing", "support", "sales", "spam"],
  cases: [
    ["My invoice for March charged us twice, please refund one.", "billing"],
    ["The app logs me out every time I open the calendar.", "support"],
    ["We'd like a quote for 40 seats starting in April.", "sales"],
    ["CONGRATULATIONS you have won a free cruise, click here!!!", "spam"],
    ["Can you resend last month's receipt? Our accountant needs it.", "billing"],
  ],
};

const EXTRACT = [
  [
    "Hi, it's Priya Shah from Acme Pty Ltd, call me on 0412 555 018.",
    { name: "Priya Shah", company: "Acme Pty Ltd", phone: "0412 555 018" },
  ],
  [
    "Message from Tom Nguyen (Harbour Plumbing). Best number: 02 5550 1234.",
    { name: "Tom Nguyen", company: "Harbour Plumbing", phone: "02 5550 1234" },
  ],
  [
    "Dana Lee, no company, mobile 0400 111 222, wants a callback Friday.",
    { name: "Dana Lee", phone: "0400 111 222" },
  ],
];

const DICTATION = [
  ["um so send the uh the quote to Acme on Friday", "Send the quote to Acme on Friday."],
  ["book the van for Tuesday no wait Wednesday", "Book the van for Wednesday."],
  ["remind me to call Sam like tomorrow morning", "Remind me to call Sam tomorrow morning."],
];

const RETRIEVAL = [
  ["Which customers owe us money?", "Invoice 1042 for Acme is 30 days overdue."],
  [
    "Who wants to start yoga classes?",
    "New lead: Mia wants to join the beginner yoga class on Mondays.",
  ],
  [
    "Problems with the hot water system",
    "Job note: replaced the thermostat on a leaking water heater in Bondi.",
  ],
  [
    "Deals we lost to a competitor",
    "Lost: Harbour Co went with a cheaper supplier after the trial.",
  ],
  ["Staff leave next month", "Sam is on annual leave from 3 to 14 February."],
  [
    "Customer complained about rudeness",
    "Complaint: the caller said our receptionist was short with her.",
  ],
];

const TOOL = {
  type: "function",
  function: {
    name: "find_organisation",
    description: "Finds an organisation in the CRM by name and returns its record.",
    parameters: { type: "object", properties: { name: { type: "string" } }, required: ["name"] },
  },
};

const errText = (e) => String(e?.message ?? e).slice(0, 200);

/** Runs a check; never throws. */
async function check(name, fn) {
  try {
    const { ok, detail } = await fn();
    return { name, ok, detail };
  } catch (error) {
    return { name, ok: false, detail: `error: ${errText(error)}` };
  }
}

export async function runProbe({ client, now = new Date(), context = true, textModel }) {
  // 1. The catalogue.
  const [syModels, usModels, syProfiles, usProfiles] = await Promise.all([
    client.listFoundationModels(SYDNEY),
    client.listFoundationModels(US),
    client.listInferenceProfiles(SYDNEY),
    client.listInferenceProfiles(US),
  ]);
  const onDemand = (models) =>
    models.filter((m) => m.inferenceTypesSupported?.includes("ON_DEMAND")).map((m) => m.modelId);
  const catalogueIds = {
    sydney: { profiles: syProfiles.map((p) => p.inferenceProfileId), onDemand: onDemand(syModels) },
    us: { profiles: usProfiles.map((p) => p.inferenceProfileId), onDemand: onDemand(usModels) },
  };
  const allModels = new Map();
  for (const m of [...syModels, ...usModels]) allModels.set(m.modelId, m);
  const allProfileIds = [
    ...catalogueIds.sydney.profiles.map((id) => [id, SYDNEY]),
    ...catalogueIds.us.profiles.map((id) => [id, US]),
  ];

  const ergoBase =
    textModel ??
    [...allModels.keys()].find((id) => /ergo/i.test(id)) ??
    allProfileIds
      .map(([id]) => id)
      .find((id) => /ergo/i.test(id))
      ?.replace(/^\w+\./, "") ??
    "amazon.ergo-1.0";
  const amazon = (m) => /amazon/i.test(m.providerName ?? "") || m.modelId.startsWith("amazon.");
  const visionModels = [...allModels.values()].filter(
    (m) =>
      amazon(m) && m.inputModalities?.includes("IMAGE") && m.outputModalities?.includes("TEXT"),
  );
  const embedModels = [...allModels.values()].filter(
    (m) =>
      m.outputModalities?.includes("EMBEDDING") &&
      m.inputModalities?.includes("TEXT") &&
      (amazon(m) || /cohere/i.test(m.modelId)),
  );

  const routed = (m) => ({ id: m.modelId, route: chooseRoute(m.modelId, catalogueIds) });
  const catalogue = {
    "Ergo (every profile)": allProfileIds
      .filter(([id]) => /ergo/i.test(id))
      .map(([id, region]) => ({ id, region })),
    "Amazon, image in": visionModels.map(routed).map(({ id, route }) => ({
      id,
      region: route?.region ?? "-",
      note: route ? route.profile : "no AU/US route",
    })),
    Embeddings: embedModels.map(routed).map(({ id, route }) => ({
      id,
      region: route?.region ?? "-",
      note: route ? route.profile : "no AU/US route",
    })),
    "Australian (au.) profiles": catalogueIds.sydney.profiles
      .filter((id) => id.startsWith("au."))
      .map((id) => ({ id, region: SYDNEY })),
  };

  const ask = async (route, request) =>
    fromConverse(
      await client.converse(
        route.modelId,
        toConverse({ model: route.modelId, ...request }),
        route.region,
      ),
      route.modelId,
    ).choices[0];
  const text = async (route, prompt, extra = {}) =>
    (
      await ask(route, {
        messages: [{ role: "user", content: prompt }],
        temperature: 0,
        max_tokens: 400,
        ...extra,
      })
    ).message.content ?? "";

  // 3. Text roles on Ergo.
  const ergo = chooseRoute(ergoBase, catalogueIds);
  const t = {};
  if (ergo) {
    t.chat = await check("summary", async () => {
      const out = await text(
        ergo,
        "Summarise in one sentence: Call with Priya at Acme on 3 March. They want 40 seats, the budget is approved, and they start in April.",
      );
      return { ok: /40/.test(out) && /april/i.test(out), detail: out.slice(0, 80) };
    });
    t.json = await check("JSON", async () => {
      const out = await text(
        ergo,
        'Give the number of seats and the start month from: "40 seats, starting April". Fields: seats (number), month (string).',
        { response_format: { type: "json_object" } },
      );
      const obj = firstJsonObject(out);
      return { ok: obj?.seats === 40 && /april/i.test(obj?.month ?? ""), detail: out.slice(0, 80) };
    });
    t.structured = await check("native structured output", async () => {
      const out = await text(ergo, 'Seats and start month from: "40 seats, starting April".', {
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "order",
            schema: {
              type: "object",
              properties: { seats: { type: "integer" }, month: { type: "string" } },
              required: ["seats", "month"],
              additionalProperties: false,
            },
          },
        },
      });
      const obj = JSON.parse(out);
      return { ok: obj.seats === 40, detail: out.slice(0, 80) };
    });
    const toolMessages = [
      {
        role: "system",
        content: "You are a CRM assistant. Use the tools to look things up; never guess.",
      },
      { role: "user", content: "What is Acme's phone number?" },
    ];
    let firstCall;
    t.tool = await check("tool use", async () => {
      const choice = await ask(ergo, {
        messages: toolMessages,
        tools: [TOOL],
        temperature: 0,
        max_tokens: 400,
      });
      firstCall = choice.message.tool_calls?.[0];
      const args = firstCall ? JSON.parse(firstCall.function.arguments) : {};
      return {
        ok: firstCall?.function.name === "find_organisation" && /acme/i.test(args.name ?? ""),
        detail: firstCall
          ? firstCall.function.arguments
          : `no tool call: ${choice.message.content?.slice(0, 60)}`,
      };
    });
    t.roundTrip = await check("tool round trip", async () => {
      if (!firstCall) return { ok: false, detail: "no first tool call" };
      const choice = await ask(ergo, {
        messages: [
          ...toolMessages,
          { role: "assistant", content: null, tool_calls: [firstCall] },
          {
            role: "tool",
            tool_call_id: firstCall.id,
            content: JSON.stringify({ name: "Acme Pty Ltd", phone: "02 5550 1234" }),
          },
        ],
        tools: [TOOL],
        temperature: 0,
        max_tokens: 400,
      });
      return {
        ok: /5550 ?1234/.test(choice.message.content ?? ""),
        detail: (choice.message.content ?? "").slice(0, 80),
      };
    });
    t.context = context
      ? await check("70k-token context", async () => {
          const filler = Array.from(
            { length: 7000 },
            (_, i) => `Note ${i}: the weekly stand-up moved rooms again.`,
          ).join("\n");
          const out = await text(
            ergo,
            `${filler.slice(0, 140_000)}\nThe gate code for the depot is 4817.\n${filler.slice(140_000, 280_000)}\n\nWhat is the gate code for the depot? Answer with the number only.`,
          );
          return { ok: /4817/.test(out), detail: out.slice(0, 40) };
        })
      : { name: "70k-token context", ok: false, detail: "skipped (--no-context)" };
    t.classify = await check("classify", async () => {
      const got = [];
      for (const [input] of CLASSIFY.cases)
        got.push(
          await text(
            ergo,
            `Pick one label from ${CLASSIFY.labels.join(", ")} for this message. Answer with the label only.\n\n${input}`,
            { max_tokens: 20 },
          ),
        );
      const s = checkClassify(
        got,
        CLASSIFY.cases.map(([, l]) => l),
      );
      return {
        ok: s.passed === s.total,
        detail: `${s.passed}/${s.total}${s.failures.length ? `; ${s.failures.join("; ")}` : ""}`,
      };
    });
    t.extract = await check("extract", async () => {
      const got = [];
      for (const [input] of EXTRACT)
        got.push(
          await text(
            ergo,
            `Extract name, company and phone (as written) from the message as JSON. Leave out a field that is not there.\n\n${input}`,
            { response_format: { type: "json_object" } },
          ),
        );
      const s = checkExtract(
        got,
        EXTRACT.map(([, w]) => w),
      );
      return {
        ok: s.passed === s.total,
        detail: `${s.passed}/${s.total}${s.failures.length ? `; ${s.failures.join("; ")}` : ""}`,
      };
    });
    t.dictation = await check("dictation cleanup", async () => {
      const got = [];
      for (const [input] of DICTATION)
        got.push(
          await text(
            ergo,
            `Tidy this dictated text: remove fillers, fix punctuation, apply self-corrections. Reply with the tidied text only.\n\n${input}`,
          ),
        );
      const s = checkDictation(
        got,
        DICTATION.map(([, w]) => w),
      );
      return {
        ok: s.passed === s.total,
        detail: `${s.passed}/${s.total}${s.failures.length ? `; ${s.failures.join("; ")}` : ""}`,
      };
    });
  }
  const pick = (...keys) =>
    ergo
      ? keys.map((k) => t[k])
      : [{ name: "route", ok: false, detail: `no Australian or US route for ${ergoBase}` }];
  const textRole = (role, ...keys) => ({
    role,
    model: ergoBase,
    route: ergo,
    checks: pick(...keys),
  });
  const roles = [
    textRole("build", "chat", "json", "structured"),
    textRole("assistant.core", "tool", "roundTrip", "context"),
    textRole("assistant.subagent", "tool", "roundTrip", "context"),
    textRole("summarise", "chat"),
    textRole("extract", "extract", "json"),
    textRole("classify", "classify"),
    textRole("review", "json", "structured"),
    textRole("dictation.cleanup", "dictation"),
  ];

  // 4. vision.
  for (const m of visionModels) {
    const route = chooseRoute(m.modelId, catalogueIds);
    if (!route) continue;
    const colour = async (rgb, want) => {
      const png = pngSquare(32, rgb).toString("base64");
      const out = await text(route, "", {
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: "What colour is this square? Answer with one word." },
              { type: "image_url", image_url: { url: `data:image/png;base64,${png}` } },
            ],
          },
        ],
        max_tokens: 20,
      });
      return { ok: new RegExp(want, "i").test(out), detail: out.slice(0, 30) };
    };
    roles.push({
      role: "vision",
      model: m.modelId,
      route,
      checks: [
        await check("red square", () => colour([220, 20, 20], "red")),
        await check("blue square", () => colour([20, 40, 220], "blue")),
      ],
    });
  }

  // 5. embed.
  // Sizes to try: a 1024-dimension vector is 4 kB, and the box has 2 GB (stage 70), so smaller
  // sizes count if they retrieve as well.
  const sizes = (id) =>
    id.includes("titan-embed-text-v2")
      ? [1024, 512, 256]
      : id.includes("nova")
        ? [1024, 384, 256]
        : [undefined];
  for (const m of embedModels)
    for (const size of sizes(m.modelId)) {
      const route = chooseRoute(m.modelId, catalogueIds);
      if (!route) continue;
      let dims;
      const embedCheck = await check("recall@1 on 6 CRM texts", async () => {
        const vec = async (s) =>
          parseEmbedding(
            await client.invoke(route.modelId, embedBody(route.modelId, s, size), route.region),
          );
        const queries = [];
        const docs = [];
        for (const [q, d] of RETRIEVAL) {
          queries.push(await vec(q));
          docs.push(await vec(d));
        }
        dims = docs[0].length;
        const s = checkRetrieval(queries, docs);
        return {
          ok: s.passed === s.total,
          detail: `${s.passed}/${s.total}, ${dims} dimensions${s.failures.length ? `; ${s.failures.join("; ")}` : ""}`,
        };
      });
      roles.push({
        role: "embed",
        model: size ? `${m.modelId} @ ${size}` : m.modelId,
        route,
        checks: [embedCheck],
        dimensions: dims,
      });
    }

  const at = now.toISOString();
  const record = { at, catalogue, roles };
  return { ...record, markdown: renderReport(record) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({
    options: {
      "text-model": { type: "string" },
      "no-context": { type: "boolean", default: false },
    },
  });
  const client = liveClient(credentialsFromEnv(process.env));
  const result = await runProbe({
    client,
    context: !values["no-context"],
    textModel: values["text-model"],
  });
  const dir = join(dirname(fileURLToPath(import.meta.url)), "reports");
  mkdirSync(dir, { recursive: true });
  const stamp = result.at.replace(/[:.]/g, "-");
  writeFileSync(join(dir, `${stamp}.md`), result.markdown);
  writeFileSync(
    join(dir, `${stamp}.json`),
    `${JSON.stringify({ at: result.at, catalogue: result.catalogue, roles: result.roles }, null, 2)}\n`,
  );
  console.log(result.markdown);
  console.log(`Written: scripts/spikes/bedrock/reports/${stamp}.md and .json`);
}
