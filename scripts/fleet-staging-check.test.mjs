// The staging check's logic (fleet-staging-check.mjs) against the fake Cloudflare API the CLI's
// tests use: the names, what teardown lists and deletes (and refuses to touch), a run that fails
// half-way, what each step demands before it passes, and that no secret reaches what is written.
// On Postgres (stage 67 step 13): the check's database claimed and dropped (`FakePostgres`, and
// once on a real Postgres when COS_STAGING_CHECK_POSTGRES_URL is set), the connection string kept
// out of what is logged, a Postgres export compared, and the automations step.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { mock, test } from "node:test";
import { fileURLToPath } from "node:url";
import { defineHost } from "../packages/product/src/index.ts";
import { CloudflareClient } from "../packages/release/src/cloudflare.ts";
import { FakeCloudflare } from "../packages/release/src/testing/fake-cloudflare.ts";
import { nodeSqliteEngine } from "../packages/release/src/testing/node-sqlite.ts";
import { databaseUrlSecrets, githubMask, sanitize as operateSanitize } from "./fleet-operate.mjs";
import {
  CLAIM_SCHEMA,
  CLIENTS,
  check,
  checkOptions,
  checkSteps,
  claimDatabase,
  clientSchemaOf,
  columnOf,
  compareExports,
  cosRunner,
  databaseContents,
  databaseReport,
  describeFetchError,
  dropRunDatabase,
  explainFailure,
  exportFacts,
  FIRST_OP_BOUND_MS,
  HOST_MAIL_BOUND_MS,
  HOST_MAIL_POLL_MS,
  hostMailUntil,
  hostnamesOf,
  inventory,
  markerRows,
  mask,
  owned,
  PACKS_BOUND_MS,
  PACKS_POLL_MS,
  PG_EXPORT_FORMAT,
  packsAnswer,
  parseClientList,
  pgPartStatements,
  prefixOf,
  productDefinition,
  READER_NAME,
  rowUnits,
  runSteps,
  STAGING_MIGRATION,
  sanitize,
  settled,
  signInServerFnProblems,
  summaryTable,
  takeDatabaseUrl,
  targetPrefix,
  teardown,
  teardownCommand,
  teardownReport,
  VERSIONS,
  verdict,
  WON_AUTOMATION,
  waitUntilStopped,
  workflowProblems,
} from "./fleet-staging-check.mjs";

const TOKEN = "fake-token-0123456789";
const ACCOUNT = "acc0000000000000000000000000stg";
const PREFIX = prefixOf("123");
const ZONE = "zone000000000000000000000000001";

function world() {
  const cf = new FakeCloudflare({
    token: TOKEN,
    accountId: ACCOUNT,
    sql: nodeSqliteEngine,
    subdomain: "secret-subdomain",
    zones: [{ id: ZONE, name: "fleet.example", status: "active" }],
  });
  const api = new CloudflareClient({
    token: TOKEN,
    apiBase: "https://api.fake/client/v4",
    fetch: (input, init) => cf.fetch(input, init),
  });
  return { cf, api };
}

/** A Worker in the fake, live with these bindings (a class of its own makes a namespace). */
const script = (name, bindings = []) => ({
  name,
  versions: [{ id: `v-${name}`, metadata: { bindings }, modules: [], sources: {} }],
  current: `v-${name}`,
  secrets: new Map(),
  schedules: [],
  workersDev: false,
  bindings: [],
  tags: [],
});
const ownClass = (className) => ({
  type: "durable_object_namespace",
  name: className,
  class_name: className,
});

/** What an install of the run's fleet makes, and things of another product's beside it. */
async function seed(cf, api, prefix = PREFIX) {
  // As the first real run left them: the app binds its fan-out queue to send to it, and consumes
  // it with a dead-letter queue; the runner consumes its own (run 45966813610).
  cf.scripts.set(
    `${prefix}-app-staging`,
    script(`${prefix}-app-staging`, [
      ownClass("ParkingLedger"),
      { type: "queue", name: "CLIENT_FANOUT", queue_name: `${prefix}-app-fanout-staging` },
    ]),
  );
  cf.scripts.set(
    `${prefix}-runner-staging`,
    script(`${prefix}-runner-staging`, [
      {
        type: "service",
        name: "GATEKEEPER_EMAIL_SEND",
        service: `${prefix}-gatekeeper-email-send-staging`,
      },
    ]),
  );
  cf.scripts.set(
    `${prefix}-client-db-staging`,
    script(`${prefix}-client-db-staging`, [ownClass("ClientDb")]),
  );
  cf.scripts.set(`${prefix}-operator-staging`, script(`${prefix}-operator-staging`));
  // The fleet's email-send gatekeeper (ADR 0618, "A fleet's gatekeepers"), with its own class.
  cf.scripts.set(
    `${prefix}-gatekeeper-email-send-staging`,
    script(`${prefix}-gatekeeper-email-send-staging`, [
      ownClass("EmailSendGatekeeper"),
      { type: "plain_text", name: "SENDER_DOMAINS_PER_CLIENT", text: "true" },
    ]),
  );
  cf.scripts.set("crm-app", script("crm-app", [ownClass("ParkingLedger")]));
  await api.createD1(ACCOUNT, `${prefix}-registry-staging`);
  await api.createD1(ACCOUNT, `${prefix}-staging`);
  await api.createD1(ACCOUNT, "crm");
  await api.createR2(ACCOUNT, `${prefix}-exports-staging`);
  await api.createR2(ACCOUNT, `${prefix}-blobs-staging`);
  await api.createR2(ACCOUNT, "crm-blobs");
  await api.createKv(ACCOUNT, `${prefix}-oauth-staging`);
  const queue = await api.createQueue(ACCOUNT, `${prefix}-app-fanout-staging`);
  await api.createQueue(ACCOUNT, `${prefix}-app-fanout-staging-dlq`);
  const runnerQueue = await api.createQueue(ACCOUNT, `${prefix}-routine-delivery-staging`);
  const crmQueue = await api.createQueue(ACCOUNT, "crm-events");
  await api.putQueueConsumer(
    ACCOUNT,
    queue.queue_id,
    `${prefix}-app-staging`,
    {},
    undefined,
    `${prefix}-app-fanout-staging-dlq`,
  );
  await api.putQueueConsumer(ACCOUNT, runnerQueue.queue_id, `${prefix}-runner-staging`, {});
  // Another product's consumer: never removed.
  await api.putQueueConsumer(ACCOUNT, crmQueue.queue_id, "crm-app", {});
  cf.workflows.set(`${prefix}-automation-staging`, {
    className: "AutomationWorkflow",
    script: `${prefix}-runner-staging`,
  });
  cf.workflows.set(`${prefix}-hello-staging`, {
    className: "HelloWorkflow",
    script: `${prefix}-runner-staging`,
  });
  cf.workflows.set("crm-automation", { className: "AutomationWorkflow", script: "crm-runner" });
  // cos-checks' container application (stage 87 step 4), and another product's: never touched.
  for (const [id, name] of [
    [`app-${prefix}`, `${prefix}-checks-staging-checkscontainer`],
    ["app-crm", "crm-checks-checkscontainer"],
  ]) {
    cf.containerApplications.set(id, {
      id,
      name,
      configuration: {
        image: `registry.cloudflare.com/${ACCOUNT}/x:1`,
        instance_type: "standard-1",
      },
      max_instances: 20,
      durable_objects: { namespace_id: `ns-${name}` },
      rollouts: [],
    });
  }
  await api.putDomain(
    ACCOUNT,
    `alpha-admin.${prefix}.fleet.example`,
    `${prefix}-app-staging`,
    ZONE,
  );
  await api.putDomain(ACCOUNT, "crm.fleet.example", "crm-app", ZONE);
  // Near misses of the run's hostname label: another run's, and a longer label.
  await api.putDomain(ACCOUNT, `alpha-admin.${prefix}4.fleet.example`, "crm-app", ZONE);
  await api.putDomain(ACCOUNT, `${prefix}x.fleet.example`, "crm-app", ZONE);
  // The exports bucket holds an export; the blobs bucket a picture.
  for (let i = 0; i < 3; i++)
    cf.r2Objects.set(`${prefix}-exports-staging/alpha/g/s/database/${i}.json`, new Uint8Array([i]));
  cf.r2Objects.set(`${prefix}-blobs-staging/clients/alpha/media/probe.png`, new Uint8Array([1]));
  cf.r2Objects.set("crm-blobs/media/keep.png", new Uint8Array([2]));
}

const others = (cf) => ({
  scripts: [...cf.scripts.keys()].filter((n) => !owned(n, PREFIX)),
  d1: [...cf.d1.values()].map((d) => d.name).filter((n) => !owned(n, PREFIX)),
  r2: [...cf.r2].filter((n) => !owned(n, PREFIX)),
  queues: [...cf.queues.values()].map((q) => q.name).filter((n) => !owned(n, PREFIX)),
  workflows: [...cf.workflows.keys()].filter((n) => !owned(n, PREFIX)),
  containers: [...cf.containerApplications.values()]
    .map((a) => a.name)
    .filter((n) => !owned(n, PREFIX)),
  domains: cf.domains.map((d) => d.hostname).filter((h) => !h.split(".").includes(PREFIX)),
  objects: [...cf.r2Objects.keys()].filter((k) => !owned(k.split("/")[0], PREFIX)),
});

const refuse = (code, message, status = 403) =>
  new Response(JSON.stringify({ success: false, errors: [{ code, message }], result: null }), {
    status,
  });

/**
 * The check's database as the script reads and writes it (stage 67 step 13): its schemas, the
 * claim, the reader roles (each owning a schema's query function, or orphaned), and the marker
 * migration's rows by schema. Each statement the script sends is answered by its shape; any other
 * fails the test. `failDrop` names a schema whose drop fails once (a teardown stopped half-way).
 */
class FakePostgres {
  constructor({ schemas = [], claim = null, roles = {}, markers = {} } = {}) {
    this.schemas = new Set(schemas);
    this.claim = claim;
    this.roles = new Map(Object.entries(roles));
    this.markers = { ...markers };
    this.failDrop = null;
    this.sent = [];
  }
  readerOf(schema) {
    return `cos_q_${schema}`;
  }
  async query(text, params = []) {
    const t = text.trim();
    this.sent.push(t);
    const name = (s) => s.replace(/^"|"$/g, "").replaceAll('""', '"');
    if (t.startsWith("SELECT nspname FROM pg_catalog.pg_namespace")) {
      const all = [...this.schemas, ...(this.claim !== null ? [CLAIM_SCHEMA] : [])];
      return all
        .filter((n) => params[0].includes(n) || /^[cd]_[a-z0-9_]+$/.test(n))
        .sort()
        .map((nspname) => ({ nspname }));
    }
    if (t.startsWith(`SELECT run FROM ${CLAIM_SCHEMA}.claim`)) return [{ run: this.claim }];
    if (t === "BEGIN") {
      this.begun = this.claim;
      return [];
    }
    if (t === "COMMIT") return [];
    if (t === "ROLLBACK") {
      this.claim = this.begun;
      return [];
    }
    if (t === `CREATE SCHEMA ${CLAIM_SCHEMA}`) {
      if (this.claim !== null) throw new Error(`schema "${CLAIM_SCHEMA}" already exists`);
      return [];
    }
    if (t.startsWith(`CREATE TABLE ${CLAIM_SCHEMA}.claim`)) return [];
    if (t.startsWith(`INSERT INTO ${CLAIM_SCHEMA}.claim`)) {
      this.claim = params[0];
      return [];
    }
    if (t.startsWith("SELECT r.rolname FROM pg_catalog.pg_proc")) {
      return [...this.roles]
        .filter(([, r]) => r.owns === params[0])
        .map(([rolname]) => ({ rolname }));
    }
    if (t === READER_NAME) return [{ rolname: this.readerOf(params[0]) }];
    if (t.startsWith("SELECT 1 FROM pg_catalog.pg_roles r WHERE r.rolname = $1")) {
      const role = this.roles.get(params[0]);
      return role && !role.login ? [{ "?column?": 1 }] : [];
    }
    if (t === "SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = $1")
      return this.roles.has(params[0]) ? [{ "?column?": 1 }] : [];
    const drop = /^DROP SCHEMA (\S+) CASCADE$/.exec(t);
    if (drop) {
      const schema = name(drop[1]);
      if (this.failDrop === schema) {
        this.failDrop = null;
        throw new Error(`could not drop ${schema}: canceling statement due to lock timeout`);
      }
      if (schema === CLAIM_SCHEMA) this.claim = null;
      this.schemas.delete(schema);
      delete this.markers[schema];
      for (const r of this.roles.values()) if (r.owns === schema) r.owns = null;
      return [];
    }
    if (/^DROP OWNED BY /.test(t)) return [];
    const role = /^DROP ROLE (\S+)$/.exec(t);
    if (role) {
      this.roles.delete(name(role[1]));
      return [];
    }
    if (t.startsWith("SELECT to_regclass($1)")) {
      const schema = name(params[0].split(".")[0]);
      return [{ made: this.markers[schema] !== undefined }];
    }
    const count = /^SELECT count\(\*\)::int AS n FROM (\S+)\.core_staging_check$/.exec(t);
    if (count) return [{ n: this.markers[name(count[1])] ?? 0 }];
    throw new Error(`the fake database does not know: ${t.slice(0, 80)}`);
  }
  async end() {}
}

/** A fleet's database as the install and two adds leave it, claimed for the run. */
const fleetDatabase = ({ without = [] } = {}) =>
  new FakePostgres({
    claim: PREFIX,
    schemas: ["cos_empty", "deployment", "extensions", "registry", "c_alpha", "c_bravo"].filter(
      (s) => !without.includes(s),
    ),
    roles: Object.fromEntries(
      ["c_alpha", "c_bravo"]
        .filter((s) => !without.includes(s))
        .map((s) => [`cos_q_${s}`, { owns: s }]),
    ),
  });

test("names: one throwaway prefix from the run id, exact, and a product cos and the build accept", () => {
  assert.equal(PREFIX, "cosstg-123");
  assert.throws(() => prefixOf("12; rm -rf"), /digits/);
  assert.equal(targetPrefix("123"), "cosstg-123");
  assert.equal(targetPrefix("cosstg-123"), "cosstg-123");
  for (const bad of ["", "cosstg-", "crm", "cosstg-12*", "cos", "cosstg-123-app"]) {
    assert.throws(() => targetPrefix(bad), /run id/, bad);
  }
  assert.ok(owned("cosstg-123-app-staging", PREFIX));
  assert.ok(owned("cosstg-123", PREFIX));
  // A longer run id is another run's.
  assert.ok(!owned("cosstg-1234-app", PREFIX));
  assert.ok(!owned("crm-app", PREFIX));
  const product = defineHost(productDefinition("123"));
  assert.equal(product.id, PREFIX);
  // cos takes a product from a file only when every name is its id's (review of #541, F4).
  for (const name of Object.values(product.names)) {
    assert.ok(name === PREFIX || name.startsWith(`${PREFIX}-`), name);
  }
  const hosts = hostnamesOf(PREFIX, "fleet.example");
  assert.equal(hosts.domain, "cosstg-123.fleet.example");
  assert.equal(hosts.callback, "callback.cosstg-123.fleet.example");
  assert.equal(hosts.staff.alpha, "alpha-admin.cosstg-123.fleet.example");
  // A client's web hostname is never under the fleet's domain.
  assert.ok(!hosts.web.endsWith("fleet.example"));
  assert.equal(hostnamesOf(PREFIX, "").domain, "cosstg-123.invalid");
});

test("the inputs are checked, and AI is never on (review of #541, F1)", () => {
  assert.deepEqual(checkOptions({ run: "9" }), {
    run: "9",
    prefix: "cosstg-9",
    location: "oc",
    ai: "off",
    zone: "",
    clientZone: "",
    sendingDomain: "",
  });
  assert.throws(
    () => checkOptions({ run: "9", zone: "z.example", "client-zone": "z.example" }),
    /apart/,
  );
  assert.throws(() => checkOptions({ run: "9", "client-zone": "x;y" }), /client-zone/);
  assert.equal(checkOptions({ run: "9", ai: "off" }).ai, "off");
  assert.throws(() => checkOptions({ run: "9", ai: "on" }), /without AI only/);
  assert.throws(() => checkOptions({ run: "9", location: "mars" }), /location/);
  assert.throws(() => checkOptions({ run: "9", zone: "not a zone" }), /zone/);
  assert.throws(() => checkOptions({ run: "9", "sending-domain": "x;y" }), /sending/);
  assert.throws(() => checkOptions({ run: "x" }), /digits/);
});

test("the inventory lists every kind the run made, its Durable Object namespaces too, and nothing of anyone else's", async () => {
  const { cf, api } = world();
  await seed(cf, api);
  const { items, unlisted } = await inventory(api, ACCOUNT, PREFIX);
  assert.deepEqual(unlisted, []);
  assert.deepEqual(items.map((i) => `${i.kind} ${i.name}`).sort(), [
    "container_application cosstg-123-checks-staging-checkscontainer",
    "d1 cosstg-123-registry-staging",
    "d1 cosstg-123-staging",
    "domain alpha-admin.cosstg-123.fleet.example",
    "durable_object cosstg-123-app-staging_ParkingLedger",
    "durable_object cosstg-123-client-db-staging_ClientDb",
    "durable_object cosstg-123-gatekeeper-email-send-staging_EmailSendGatekeeper",
    "kv cosstg-123-oauth-staging",
    "queue cosstg-123-app-fanout-staging",
    "queue cosstg-123-app-fanout-staging-dlq",
    "queue cosstg-123-routine-delivery-staging",
    "r2 cosstg-123-blobs-staging",
    "r2 cosstg-123-exports-staging",
    "worker cosstg-123-app-staging",
    "worker cosstg-123-client-db-staging",
    "worker cosstg-123-gatekeeper-email-send-staging",
    "worker cosstg-123-operator-staging",
    "worker cosstg-123-runner-staging",
    "workflow cosstg-123-automation-staging",
    "workflow cosstg-123-hello-staging",
  ]);
});

test("the install's Workflows: both of the run's must be listed, paged as the real API pages them", async () => {
  const { cf, api } = world();
  await seed(cf, api);
  assert.deepEqual(await workflowProblems(api, ACCOUNT, PREFIX), []);
  // More Workflows than one page holds, of another product: the run's are still found.
  for (let i = 0; i < 60; i++) cf.workflows.set(`aaa-other-${i}`, { className: "X", script: "x" });
  for (const name of [`${PREFIX}-automation-staging`, `${PREFIX}-hello-staging`]) {
    const flow = cf.workflows.get(name);
    cf.workflows.delete(name);
    cf.workflows.set(name, flow); // listed last, on the second page
  }
  assert.deepEqual(await workflowProblems(api, ACCOUNT, PREFIX), []);
  cf.workflows.delete(`${PREFIX}-hello-staging`);
  assert.deepEqual(await workflowProblems(api, ACCOUNT, PREFIX), [
    `no Workflow ${PREFIX}-hello-staging in the account: the runner's Workflows were not created`,
  ]);
});

test("teardown deletes all of it (buckets emptied first, namespaces with their Workers), lists nothing left, and touches nothing else", async () => {
  const { cf, api } = world();
  await seed(cf, api);
  const before = others(cf);
  const result = await teardown(api, ACCOUNT, PREFIX);
  assert.deepEqual(result.failed, []);
  assert.deepEqual(result.remaining, []);
  assert.deepEqual(result.unlisted, []);
  // The namespaces are not deleted on their own: they went with their Workers.
  assert.ok(!result.deleted.some((d) => d.kind === "durable_object"));
  // The run's queues' consumers first (with the dead-letter link), never another's.
  assert.deepEqual(
    result.deleted.filter((d) => d.kind === "consumer").map((d) => d.name),
    [
      `${PREFIX}-app-fanout-staging ← ${PREFIX}-app-staging`,
      `${PREFIX}-routine-delivery-staging ← ${PREFIX}-runner-staging`,
    ],
  );
  assert.equal(result.deleted.filter((d) => d.kind !== "consumer").length, 17);
  // In order: the consumers, the domain before its Worker, the container application before its
  // Worker, the Workers before what they bound.
  assert.equal(result.deleted[0].kind, "consumer");
  assert.equal(result.deleted[2].kind, "domain");
  assert.ok(
    result.deleted.findIndex((d) => d.kind === "container_application") <
      result.deleted.findIndex((d) => d.kind === "worker"),
  );
  assert.ok(
    result.deleted.findLastIndex((d) => d.kind === "worker") <
      result.deleted.findIndex((d) => d.kind === "queue"),
  );
  assert.equal([...cf.queues.values()].find((q) => q.name === "crm-events").consumers.length, 1);
  assert.equal(result.deleted.find((d) => d.name === `${PREFIX}-exports-staging`).objects, 3);
  assert.deepEqual(others(cf), before);
  assert.ok(![...cf.r2Objects.keys()].some((k) => k.startsWith(PREFIX)));
  assert.match(
    teardownReport(result, PREFIX),
    /Nothing with the prefix cosstg-123 is left in the account\./,
  );
  // A second teardown finds nothing and deletes nothing.
  const again = await teardown(api, ACCOUNT, PREFIX);
  assert.deepEqual(again.deleted, []);
  assert.deepEqual(again.remaining, []);
});

test("mode remove cleans up what run 45966813610 left, from the prefix listing alone (no ledger)", async () => {
  const { cf, api } = world();
  const prefix = prefixOf("45966813610");
  // What that run left: the app and the runner (each consuming queues, binding them to send,
  // with dead-letter queues), their Durable Object namespaces, twelve queues; beside another
  // product's queue and Worker.
  const queue = async (name) => (await api.createQueue(ACCOUNT, name)).queue_id;
  const bindings = { app: [], runner: [] };
  for (const [worker, names] of [
    ["app", ["app-fanout-staging", "app-parking-staging"]],
    ["runner", ["runner-fanout-staging", "runner-parking-staging"]],
  ]) {
    for (const name of names) {
      const id = await queue(`${prefix}-${name}`);
      await queue(`${prefix}-${name}-dlq`);
      await api.putQueueConsumer(
        ACCOUNT,
        id,
        `${prefix}-${worker}-staging`,
        {},
        undefined,
        `${prefix}-${name}-dlq`,
      );
      bindings[worker].push({
        type: "queue",
        name: name.toUpperCase(),
        queue_name: `${prefix}-${name}`,
      });
    }
  }
  for (const name of ["automation-events", "routine-delivery"]) {
    const id = await queue(`${prefix}-${name}-staging`);
    await queue(`${prefix}-${name}-dlq-staging`);
    await api.putQueueConsumer(
      ACCOUNT,
      id,
      `${prefix}-runner-staging`,
      {},
      undefined,
      `${prefix}-${name}-dlq-staging`,
    );
    bindings.app.push({
      type: "queue",
      name: name.toUpperCase(),
      queue_name: `${prefix}-${name}-staging`,
    });
  }
  cf.scripts.set(
    `${prefix}-app-staging`,
    script(`${prefix}-app-staging`, [
      ownClass("AgentJob"),
      ownClass("ParkingLedger"),
      ...bindings.app,
    ]),
  );
  cf.scripts.set(
    `${prefix}-runner-staging`,
    script(`${prefix}-runner-staging`, [ownClass("ParkingLedger"), ...bindings.runner]),
  );
  cf.scripts.set(
    "crm-app",
    script("crm-app", [{ type: "queue", name: "EVENTS", queue_name: "crm-events" }]),
  );
  await api.putQueueConsumer(ACCOUNT, await queue("crm-events"), "crm-app", {});
  const before = (await inventory(api, ACCOUNT, prefix)).items;
  assert.equal(before.filter((i) => i.kind === "queue").length, 12);
  assert.equal(before.filter((i) => i.kind === "worker").length, 2);
  let report = "";
  const code = await teardownCommand(prefix, {
    api,
    accountId: ACCOUNT,
    db: new FakePostgres(),
    dir: null,
    secrets: [TOKEN, ACCOUNT],
    log: () => {},
    writeSummary: (t) => {
      report += t;
    },
  });
  assert.equal(code, 0, report);
  assert.match(report, /Nothing with the prefix cosstg-45966813610 is left in the account\./);
  assert.deepEqual((await inventory(api, ACCOUNT, prefix)).items, []);
  // Another product's Worker, queue and consumer are as they were.
  assert.ok(cf.scripts.has("crm-app"));
  assert.equal([...cf.queues.values()].find((q) => q.name === "crm-events").consumers.length, 1);
});

test("a delete answered 404 is gone only if the listing after agrees", async () => {
  for (const reallyGone of [true, false]) {
    const { cf, api } = world();
    await seed(cf, api);
    const domain = cf.domains.find((d) => d.hostname.startsWith(`alpha-admin.${PREFIX}.`));
    cf.failOn = (method, path) => {
      if (method !== "DELETE" || !path.endsWith(`/workers/domains/${domain.id}`)) return undefined;
      // As the first real run's callback domain: "Origin … not found".
      if (reallyGone) cf.domains.splice(cf.domains.indexOf(domain), 1);
      return refuse(100114, `Origin '${domain.id}' not found.`, 404);
    };
    let report = "";
    const code = await teardownCommand(PREFIX, {
      api,
      accountId: ACCOUNT,
      db: new FakePostgres(),
      dir: null,
      secrets: [TOKEN, ACCOUNT],
      log: () => {},
      writeSummary: (t) => {
        report += t;
      },
    });
    if (reallyGone) {
      assert.equal(code, 0, report);
      assert.match(
        report,
        /Gone before its delete \(not found, and not listed after\): domain `alpha-admin\.cosstg-123\.fleet\.example`/,
      );
    } else {
      assert.equal(code, 1, report);
      // Not found, yet still listed: left, never counted as gone.
      assert.ok(!/Gone before its delete/.test(report), report);
      assert.match(
        report,
        /Still there with the prefix \(1\):\*\* domain `alpha-admin\.cosstg-123\.fleet\.example`/,
      );
    }
  }
});

test("a delete that failed, then answered not found, names its first answer too", async () => {
  const { cf, api } = world();
  await seed(cf, api);
  const domain = cf.domains.find((d) => d.hostname.startsWith(`alpha-admin.${PREFIX}.`));
  let calls = 0;
  cf.failOn = (method, path) => {
    if (method !== "DELETE" || !path.endsWith(`/workers/domains/${domain.id}`)) return undefined;
    calls += 1;
    // The first delete is done and answered with an error; the second finds nothing.
    if (calls === 1) {
      cf.domains.splice(cf.domains.indexOf(domain), 1);
      return refuse(10013, "An unknown error has occurred", 500);
    }
    return refuse(100114, `Origin '${domain.id}' not found.`, 404);
  };
  let report = "";
  const code = await teardownCommand(PREFIX, {
    api,
    accountId: ACCOUNT,
    db: new FakePostgres(),
    dir: null,
    secrets: [TOKEN, ACCOUNT],
    log: () => {},
    writeSummary: (t) => {
      report += t;
    },
  });
  assert.equal(code, 0, report);
  assert.match(report, /domain `alpha-admin[^`]*` \(first: .*An unknown error has occurred\)/);
});

test("a namespace that outlives its Worker's deletion is what is left, and the command fails", async () => {
  const { cf, api } = world();
  await seed(cf, api);
  cf.failOn = (method, path) =>
    method === "DELETE" && path.endsWith(`/scripts/${PREFIX}-client-db-staging`)
      ? refuse(10000, "internal error", 500)
      : undefined;
  let written = "";
  const code = await teardownCommand(PREFIX, {
    api,
    accountId: ACCOUNT,
    db: new FakePostgres(),
    dir: null,
    secrets: [TOKEN, ACCOUNT],
    log: () => {},
    writeSummary: (t) => {
      written += t;
    },
  });
  assert.equal(code, 1);
  assert.match(written, /durable_object `cosstg-123-client-db-staging_ClientDb`/);
});

test("teardown names what it could not delete and what is left, the account cut out, and the command fails (review of #541, F8)", async () => {
  const { cf, api } = world();
  await seed(cf, api);
  const registry = [...cf.d1].find(([, d]) => d.name === `${PREFIX}-registry-staging`)[0];
  cf.failOn = (method, path) =>
    method === "DELETE" && path.endsWith(`/d1/database/${registry}`)
      ? refuse(7500, "internal error", 500)
      : undefined;
  let written = "";
  const code = await teardownCommand(PREFIX, {
    api,
    accountId: ACCOUNT,
    db: new FakePostgres(),
    dir: null,
    secrets: [TOKEN, ACCOUNT],
    log: () => {},
    writeSummary: (t) => {
      written += t;
    },
  });
  assert.equal(code, 1);
  assert.match(written, /Could not delete \(1\):/);
  assert.match(written, /d1 `cosstg-123-registry-staging`: .*internal error/);
  assert.match(written, /Still there with the prefix \(1\):\*\* d1 `cosstg-123-registry-staging`/);
  // Cloudflare's error names the call's path, which names the account: never written.
  assert.match(written, /\/accounts\/\*\*\*\/d1/);
  assert.ok(!written.includes(ACCOUNT));
  assert.equal((await inventory(api, ACCOUNT, PREFIX)).items.length, 1);
});

test("a kind that cannot be listed fails the teardown, said first, never 'nothing left' (review of #541, F6)", async () => {
  const { cf, api } = world();
  await seed(cf, api);
  cf.failOn = (method, path) =>
    method === "GET" && path.endsWith("/workflows")
      ? refuse(10000, "Authentication error")
      : undefined;
  let written = "";
  const code = await teardownCommand(PREFIX, {
    api,
    accountId: ACCOUNT,
    db: new FakePostgres(),
    dir: null,
    secrets: [TOKEN, ACCOUNT],
    log: () => {},
    writeSummary: (t) => {
      written += t;
    },
  });
  assert.equal(code, 1);
  const lines = written.split("\n").filter((l) => l.trim());
  assert.match(lines[1], /^\*\*Not checked: 1 kind could not be listed/);
  assert.match(written, /workflow: /);
  assert.ok(!/is left in the account/.test(written));
  assert.match(written, /left among the kinds that could be listed/);
  // The kinds it could list are deleted all the same.
  assert.ok(!cf.scripts.has(`${PREFIX}-app-staging`));
});

test("where a kind cannot be listed, teardown deletes the run's recorded names of a kind deleted by name, never another's, and never by a recorded id (review of #541, F7)", async () => {
  const { cf, api } = world();
  await seed(cf, api);
  // The token cannot list Workers, Custom Domains or D1 (but could delete them).
  cf.failOn = (method, path) =>
    method === "GET" &&
    (path.endsWith("/workers/scripts") ||
      path.endsWith("/workers/domains") ||
      path.endsWith("/d1/database"))
      ? refuse(10000, "Authentication error")
      : undefined;
  const crm = [...cf.d1].find(([, d]) => d.name === "crm")[0];
  const runs = cf.domains.find((d) => d.hostname.startsWith(`alpha-admin.${PREFIX}.`));
  const recorded = [
    { kind: "worker", name: "crm-app", id: "crm-app" },
    { kind: "worker", name: `${PREFIX}-app-staging`, id: `${PREFIX}-app-staging` },
    // A run's name with another's id (a damaged ledger): deleting by that id would delete crm.
    { kind: "d1", name: `${PREFIX}-staging`, id: crm },
    { kind: "domain", name: runs.hostname, id: runs.id },
    { kind: "domain", name: `callback.${PREFIX}.fleet.example` },
  ];
  const result = await teardown(api, ACCOUNT, PREFIX, recorded);
  assert.ok(!cf.scripts.has(`${PREFIX}-app-staging`));
  assert.ok(cf.scripts.has("crm-app"));
  assert.ok([...cf.d1.values()].some((d) => d.name === "crm"));
  // Those deleted by id are not deleted from the ledger: named, and the teardown is not clean.
  assert.deepEqual(result.failed.map((f) => `${f.kind} ${f.name}`).sort(), [
    `d1 ${PREFIX}-staging`,
    `domain alpha-admin.${PREFIX}.fleet.example`,
    `domain callback.${PREFIX}.fleet.example`,
  ]);
  assert.match(result.failed[0].error, /cannot be checked against its name/);
  assert.ok(cf.domains.some((d) => d.hostname === "crm.fleet.example"));
  assert.equal(result.unlisted.length, 3);
});

test("on the zones the run used, teardown deletes the routes, DNS records and custom hostnames cos made, and nothing else (stage 66 step 8)", async () => {
  const { cf, api } = world();
  await seed(cf, api);
  const target = `clients.${PREFIX}.fleet.example`;
  cf.addScript(`${PREFIX}-front-staging`);
  await api.ensureProxiedPlaceholder(ZONE, target);
  // The run's install made its target the zone's fallback origin: reset at the teardown (S1).
  await api.putFallbackOrigin(ZONE, target);
  await api.putRoute(ZONE, `${target}/*`, `${PREFIX}-front-staging`);
  await api.createCustomHostnameForCname(ZONE, `www.${PREFIX}.client.example`);
  // Another site's on the same zone, and a near miss of the label.
  await api.ensureProxiedPlaceholder(ZONE, "www.fleet.example");
  await api.putRoute(ZONE, "www.fleet.example/*", "crm-app");
  await api.putRoute(ZONE, `x.${PREFIX}4.fleet.example/*`, "crm-app");
  await api.createCustomHostnameForCname(ZONE, "shop.someone.example");
  // A zone the run never recorded is not looked at.
  const recorded = [{ kind: "dns", name: `${target}#AAAA`, id: "x", zone: ZONE }];
  const result = await teardown(api, ACCOUNT, PREFIX, recorded);
  assert.equal(result.remaining.length, 0, JSON.stringify(result.remaining));
  assert.deepEqual(
    cf.routes.map((r) => r.pattern).sort(),
    [`x.${PREFIX}4.fleet.example/*`, "www.fleet.example/*"].sort(),
  );
  assert.deepEqual(
    cf.dnsRecords.filter((r) => !r.readOnly).map((r) => r.name),
    ["www.fleet.example"],
  );
  assert.deepEqual(
    cf.customHostnames.map((h) => h.hostname),
    ["shop.someone.example"],
  );
  assert.equal(cf.fallbackOrigins.has(ZONE), false);
  assert.ok(result.deleted.some((d) => d.kind === "fallback_origin" && d.name === target));
  // Another's fallback origin is left as it is.
  cf.fallbackOrigins.set(ZONE, "www.fleet.example");
  await teardown(api, ACCOUNT, PREFIX, recorded);
  assert.equal(cf.fallbackOrigins.get(ZONE), "www.fleet.example");
  // Without the zone recorded or named, its routes are never listed.
  cf.addScript(`${PREFIX}-front-staging`);
  await api.ensureProxiedPlaceholder(ZONE, target);
  await api.putRoute(ZONE, `${target}/*`, `${PREFIX}-front-staging`);
  await teardown(api, ACCOUNT, PREFIX, []);
  assert.ok(cf.routes.some((r) => r.pattern === `${target}/*`));
});

test("a Custom Domain goes before DNS records, so its own read-only record goes with it (F5); a zone without Cloudflare for SaaS lists none of its custom hostnames", async () => {
  const { cf, api } = world();
  await seed(cf, api);
  cf.saasOff.add(ZONE);
  const recorded = [{ kind: "domain", name: `alpha-admin.${PREFIX}.fleet.example`, zone: ZONE }];
  const result = await teardown(api, ACCOUNT, PREFIX, recorded);
  assert.deepEqual(result.failed, []);
  assert.deepEqual(result.unlisted, []);
  assert.equal(result.remaining.length, 0, JSON.stringify(result.remaining));
  assert.ok(!cf.dnsRecords.some((r) => r.name === `alpha-admin.${PREFIX}.fleet.example`));
  // Not deleted out of order first and found gone later: no delete was refused on the way.
  assert.deepEqual(
    result.gone.filter((g) => g.before),
    [],
  );
});

test("domains: only a hostname with a label exactly the prefix, or a run's Worker's", async () => {
  const { cf, api } = world();
  await seed(cf, api);
  await teardown(api, ACCOUNT, PREFIX);
  assert.deepEqual(cf.domains.map((d) => d.hostname).sort(), [
    "alpha-admin.cosstg-1234.fleet.example",
    "cosstg-123x.fleet.example",
    "crm.fleet.example",
  ]);
});

test("a run that fails half-way: the later steps are skipped, the summary says why, and teardown leaves nothing", async () => {
  const { cf, api } = world();
  const dir = mkdtempSync(join(tmpdir(), "s66s7-stg-"));
  const commands = [];
  // cos as it would behave on an account whose plan has no Queues: the install makes some of the
  // fleet, then the first client's add fails. On Postgres (stage 67 step 13) the install makes the
  // fleet's Hyperdrive configuration and its schemas in the check's database, claimed in step 0.
  const db = new FakePostgres();
  const cos = async (args) => {
    commands.push(args.join(" "));
    if (args[0] === "fleet" && args[1] === "keys") {
      writeFileSync(args[3], "{}", { mode: 0o600 });
      return { code: 0, out: "Wrote the staging deployment's keys", ms: 5 };
    }
    if (args[0] === "fleet" && args[1] === "install") {
      await seed(cf, api);
      for (const schema of ["cos_empty", "deployment", "extensions", "registry"])
        db.schemas.add(schema);
      await api.createHyperdrive(ACCOUNT, `${PREFIX}-staging`, {
        scheme: "postgres",
        host: "db.example",
        port: 5432,
        database: "check",
        user: "owner",
        password: "not-a-real-password",
      });
      cf.scripts.set(
        `${PREFIX}-app-staging`,
        script(`${PREFIX}-app-staging`, [
          ownClass("ParkingLedger"),
          { type: "plain_text", name: "COS_RELEASE_VERSION", text: VERSIONS.from },
        ]),
      );
      return { code: 0, out: "Done: the staging host is 0.1.0.", ms: 50 };
    }
    if (args[0] === "client" && args[1] === "add") {
      return {
        code: 1,
        out: `Error: POST /accounts/${ACCOUNT}/queues failed (HTTP 403): 11001: Queues are not entitled on this plan`,
        ms: 7,
      };
    }
    return { code: 0, out: "", ms: 1 };
  };
  let summary = "";
  const secrets = new Set([TOKEN, ACCOUNT]);
  const results = await check(checkOptions({ run: "123" }), {
    api,
    accountId: ACCOUNT,
    cos,
    db,
    fetchImpl: async () => new Response("Not found", { status: 404 }),
    dir,
    log: () => {},
    secrets,
    writeSummary: (t) => {
      summary += t;
    },
    sleep: async () => {},
    waitMs: 0,
  });
  const status = Object.fromEntries(results.map((r) => [r.id, r.status]));
  assert.deepEqual(status, {
    account: "pass",
    // No zone: the install ran, and the host's health was not checked.
    install: "partial",
    add: "fail",
    requests: "skipped",
    automations: "skipped",
    front: "skipped",
    sender: "skipped",
    // The install's gatekeeper is checked on the account, apart from the failed add.
    gatekeeper: "pass",
    send: "not checked",
    upgrade: "skipped",
    export: "skipped",
    concurrent: "skipped",
    remove: "skipped",
  });
  const add = results.find((r) => r.id === "add");
  assert.match(add.note, /Queues are not available on this account's plan/);
  assert.ok(!add.note.includes(ACCOUNT));
  assert.ok(!summary.includes(ACCOUNT));
  assert.ok(!summary.includes("secret-subdomain"));
  // The verdict and the zone's absence open the summary.
  assert.match(summary, /^## .*\n\n\*\*Not proved\.\*\* 1 partial, 2 fail, 3 skipped/);
  assert.match(summary, /\*\*No zone:\*\*/);
  assert.match(summary, /\| 2\. cos client add, two clients \| \*\*fail\*\* \|/);
  assert.match(summary, /\| 3\. Requests.* \| skipped \| {2}\| needs add \|/);
  const ledger = JSON.parse(readFileSync(join(dir, "ledger.json"), "utf8"));
  assert.ok(ledger.some((i) => i.kind === "d1" && i.name === `${PREFIX}-registry-staging`));
  assert.ok(!ledger.some((i) => i.name === "crm"));
  assert.equal(db.claim, PREFIX);
  const before = others(cf);
  let report = "";
  const code = await teardownCommand(PREFIX, {
    api,
    accountId: ACCOUNT,
    db,
    dir,
    secrets: [TOKEN, ACCOUNT],
    log: () => {},
    writeSummary: (t) => {
      report += t;
    },
  });
  assert.equal(code, 0, report);
  assert.match(report, /Nothing with the prefix cosstg-123 is left in the account\./);
  assert.match(report, /hyperdrive `cosstg-123-staging`/);
  assert.match(
    report,
    /Dropped \(4\): schema `cos_empty`, schema `deployment`, schema `extensions`, schema `registry`; then the claim\./,
  );
  assert.match(report, /Nothing of a fleet's is left in the database\./);
  assert.deepEqual(await databaseContents(db), { schemas: [], claim: null });
  assert.deepEqual(others(cf), before);
  assert.ok(commands.every((c) => !c.includes(TOKEN)));
});

test("a run that finds the prefix already in the account, or cannot list it, stops before installing", async () => {
  for (const setUp of [
    async (cf, api) => seed(cf, api),
    async (cf) => {
      cf.failOn = (method, path) =>
        method === "GET" && path.endsWith("/workflows")
          ? refuse(10000, "Authentication error")
          : undefined;
    },
  ]) {
    const { cf, api } = world();
    await setUp(cf, api);
    const ran = [];
    const results = await check(checkOptions({ run: "123" }), {
      api,
      accountId: ACCOUNT,
      cos: async (args) => {
        ran.push(args.join(" "));
        return { code: 0, out: "", ms: 1 };
      },
      fetchImpl: async () => new Response("", { status: 404 }),
      dir: mkdtempSync(join(tmpdir(), "s66s7-stg-")),
      log: () => {},
      writeSummary: () => {},
    });
    assert.equal(results[0].status, "fail");
    assert.match(results[0].note, /mode remove first|cannot be fully listed/);
    assert.deepEqual(ran, []);
  }
});

test("runSteps and the verdict: a partial step lets what needs it run, and fails the run (review of #541, F5)", async () => {
  const results = await runSteps(
    [
      { id: "a", name: "1. A", run: async () => ({ note: "ok" }) },
      {
        id: "b",
        name: "2. B",
        needs: ["a"],
        run: async () => {
          throw new Error("broke");
        },
      },
      { id: "c", name: "3. C", needs: ["b"], run: async () => ({}) },
      {
        id: "d",
        name: "4. D",
        needs: ["a"],
        run: async () => ({ status: "partial", note: "half" }),
      },
      { id: "e", name: "5. E", needs: ["d"], run: async () => ({}) },
      { id: "f", name: "6. F", run: async () => ({ status: "not checked", note: "cannot" }) },
    ],
    {},
  );
  assert.deepEqual(
    results.map((r) => `${r.id}:${r.status}`),
    ["a:pass", "b:fail", "c:skipped", "d:partial", "e:pass", "f:not checked"],
  );
  assert.equal(results[1].note, "broke");
  assert.equal(typeof results[1].ms, "number");
  assert.equal(results[2].ms, null);
  assert.match(summaryTable(results), /\| 2\. B \| \*\*fail\*\* \| 0\.0 s \| broke \|/);
  const v = verdict(results);
  assert.equal(v.proved, false);
  assert.match(v.line, /2 fail, 3 skipped, 4 partial/);
  assert.match(v.line, /Not checked here at all: 6\. F/);
  // Only a partial step short: still not proved.
  assert.equal(
    verdict([
      { name: "1. A", status: "pass" },
      { name: "2. B", status: "partial" },
    ]).proved,
    false,
  );
  assert.equal(
    verdict([
      { name: "1. A", status: "pass" },
      { name: "6. F", status: "not checked" },
    ]).proved,
    true,
  );
});

// --- the steps' own demands, with cos and the hostnames scripted ---------------------------------

const step = (id) => checkSteps().find((s) => s.id === id);
const listing = (rows) =>
  `${Object.keys(rows).length} clients (staging):\n${Object.entries(rows)
    .map(([id, [status, schema]]) => `  ${id}  ${status}  standard  schema ${schema}`)
    .join("\n")}`;

/** The fleet's email-send gatekeeper and runner as deployed, each changeable by a test. */
function gatekeeperBindings({ deployed = true, flag = "true", bound = true } = {}) {
  const gatekeeper = `${PREFIX}-gatekeeper-email-send-staging`;
  const scripts = {
    [`${PREFIX}-runner-staging`]: bound
      ? [{ type: "service", name: "GATEKEEPER_EMAIL_SEND", service: gatekeeper }]
      : [],
  };
  if (deployed) {
    scripts[gatekeeper] = [{ type: "plain_text", name: "SENDER_DOMAINS_PER_CLIENT", text: flag }];
  }
  return { scripts };
}

/** A context for one step: cos answering from `answer(args, env)`, the app Worker at `version`. */
function stepCtx({
  answer,
  version = () => VERSIONS.from,
  fetch,
  zone = true,
  gatekeeper = gatekeeperBindings(),
  saas = true,
  db = fleetDatabase(),
}) {
  const hosts = hostnamesOf(PREFIX, zone ? "fleet.example" : "");
  return {
    zone: zone ? "fleet.example" : "",
    prefix: PREFIX,
    run: "123",
    zoneId: zone ? ZONE : null,
    hosts,
    keysFile: "/nonexistent/keys.json",
    accountId: ACCOUNT,
    db,
    api: {
      listScripts: async () => Object.keys(gatekeeper.scripts).map((id) => ({ id })),
      saasEnabled: async () => saas,
      scriptBindings: async (_account, name) =>
        gatekeeper.scripts[name] ?? [
          { type: "plain_text", name: "COS_RELEASE_VERSION", text: version() },
        ],
    },
    cos: async (args, options = {}) => answer(args, options.env ?? {}),
    fetch: fetch ?? (async () => new Response("{}", { status: 200 })),
    waitMs: 0,
    sleep: async () => {},
    staff: {},
    secrets: () => [],
    addSecret: () => {},
    record: () => {},
  };
}

/**
 * The upgrade's runs on Postgres as cos answers them (stage 67 step 13), with what `cos client
 * list` says between and what the database holds: the run made to fail (bravo's migration and
 * the smoke check), then the real one, then bravo resumed. Each option makes one thing go wrong.
 */
function upgradeCos({
  alphaNotMigrated = false,
  bravoListedMigrated = false,
  bravoKeptInDatabase = false,
  uploadsAnyway = false,
  bravoNotBroughtAcross = false,
} = {}) {
  const { a, b } = CLIENTS;
  const db = fleetDatabase();
  const state = {
    schema: { [a]: "1870", [b]: "1870" },
    status: { [a]: "active", [b]: "active" },
    version: VERSIONS.from,
    commands: [],
  };
  const migrate = (id) => {
    state.schema[id] = String(STAGING_MIGRATION.schema);
    db.markers[clientSchemaOf(id)] = 1;
  };
  const answer = (args, env) => {
    state.commands.push([args.join(" "), env.COS_FLEET_FORCE_FAILURE ?? ""]);
    if (args[1] === "list") {
      return {
        code: 0,
        out: listing({
          [a]: [state.status[a], state.schema[a]],
          [b]: [state.status[b], state.schema[b]],
        }),
        ms: 1,
      };
    }
    if (args[0] === "client" && args[1] === "resume") {
      state.status[args[2]] = "active";
      return { code: 0, out: `Resumed ${args[2]}.`, ms: 1 };
    }
    if (env.COS_FLEET_FORCE_FAILURE === `migration:${b},smoke`) {
      if (!alphaNotMigrated) migrate(a);
      if (bravoListedMigrated) state.schema[b] = String(STAGING_MIGRATION.schema);
      if (bravoKeptInDatabase) db.markers[clientSchemaOf(b)] = 1;
      state.status[b] = "paused";
      if (uploadsAnyway) state.version = VERSIONS.to;
      return {
        code: 1,
        out: [
          `  COS_FLEET_FORCE_FAILURE: ${b}'s migration is made to fail (the staging check)`,
          "  paused 2 clients",
          `  ${a}: 1 migrations, schema 9000`,
          `  ${b}: migration 9999_staging_check_forced_failure.sql failed (relation "staging_check_forced_failure_no_such_table" does not exist); its schema is as it was and it stays paused`,
          `  left as they were, paused: ${b}`,
          "  smoke check failed: COS_FLEET_FORCE_FAILURE=smoke: made to fail (the staging check)",
          "  the clients' schemas stay migrated: restore the database from the backup taken before this update if the old release cannot run on them",
          "Rolled back: 0.1.0's Workers again, 0 clients restored to their bookmarks (none).",
        ].join("\n"),
        ms: 9,
      };
    }
    if (args[1] === "upgrade") {
      const lines = [];
      for (const id of [a, b]) {
        if (id === b && bravoNotBroughtAcross) {
          lines.push(`  ${id}: 0 migrations, schema 1870`);
          continue;
        }
        const was = state.schema[id];
        migrate(id);
        lines.push(`  ${id}: ${was === "9000" ? 0 : 1} migrations, schema 9000`);
      }
      state.version = VERSIONS.to;
      return {
        code: 0,
        out: `  paused 1 clients\n${lines.join("\n")}\n\nUpdated 0.1.0 → 0.1.1: 2 clients migrated, the Workers uploaded once.`,
        ms: 9,
      };
    }
    return { code: 0, out: "", ms: 1 };
  };
  return { answer, state, db };
}
const healthFetch = (state) => async (url) =>
  new Response(
    url.endsWith("/api/health") ? JSON.stringify({ host: true, version: state.version }) : "ok",
    { status: 200 },
  );

test("the upgrade step on Postgres: a client left as it was while the other is migrated, the release not taken, then brought across (stage 67 step 13)", async () => {
  const ctxOf = (fake, over = {}) =>
    stepCtx({
      answer: fake.answer,
      version: () => fake.state.version,
      fetch: healthFetch(fake.state),
      db: fake.db,
      ...over,
    });
  const good = upgradeCos();
  const ok = await step("upgrade").run(ctxOf(good));
  assert.equal(ok.status, undefined, ok.note);
  assert.match(
    ok.note,
    /bravo left as it was \(schema 1870, paused, no core_staging_check\), alpha migrated \(schema 9000, its row there\), the app Worker 0\.1\.0 again/,
  );
  assert.match(ok.note, /bravo brought across and resumed, both clients at schema 9000/);
  // Every upgrade says the backup was taken; the first is made to fail in both ways at once.
  const upgrades = good.state.commands.filter(([c]) => c.startsWith("fleet upgrade"));
  assert.equal(upgrades.length, 2);
  for (const [c] of upgrades) assert.match(c, /--backup-taken/);
  assert.deepEqual(
    upgrades.map(([, forced]) => forced),
    ["migration:bravo,smoke", ""],
  );
  assert.ok(good.state.commands.some(([c]) => c === "client resume bravo"));
  assert.equal(good.db.markers.c_bravo, 1);
  // What must not be: each fails the step, naming it.
  const wrong = [
    [{ alphaNotMigrated: true }, /alpha is .* after the rollback, not active at schema 9000/],
    [{ bravoListedMigrated: true }, /bravo is .* not paused at schema 1870 as it was/],
    [
      { bravoKeptInDatabase: true },
      /bravo's schema has core_staging_check: its failed migration was kept/,
    ],
    [{ uploadsAnyway: true }, /after the rollback the app Worker runs 0\.1\.1, not 0\.1\.0/],
    [{ bravoNotBroughtAcross: true }, /bravo was not brought across by the second upgrade/],
  ];
  for (const [option, why] of wrong) {
    const fake = upgradeCos(option);
    await assert.rejects(step("upgrade").run(ctxOf(fake)), why, JSON.stringify(option));
  }
  // With no zone, the success is not run: partial, and bravo served again as it is.
  const noZone = upgradeCos();
  const partial = await step("upgrade").run(ctxOf(noZone, { zone: false }));
  assert.equal(partial.status, "partial");
  assert.equal(noZone.state.status.bravo, "active");
  assert.equal(noZone.state.schema.bravo, "1870");
});

test("a new hostname is waited for until it answers steadily, the wait reported; one that never does fails its step naming it (the third real run)", async () => {
  // Answers once, then nothing (status 0, as bravo did), then steadily.
  const seq = [200, 0, 200, 200, 200];
  const flapping = await settled(
    {
      fetch: async () => {
        const status = seq.shift() ?? 200;
        if (status === 0) throw new TypeError("fetch failed");
        return new Response("ok", { status });
      },
      waitMs: 600000,
      sleep: async () => {},
    },
    "bravo-admin.cosstg-123.fleet.example",
  );
  assert.equal(flapping.ok, true);
  assert.equal(seq.length, 0);
  // The add step: cos told not to wait (the check measures), each hostname's wait in the note.
  const commands = [];
  const answer = (args) => {
    commands.push(args.join(" "));
    if (args[1] === "list") {
      return {
        code: 0,
        out: `2 clients (staging):\n  alpha  active  standard  schema 1450\n  bravo  active  standard  schema 1450`,
        ms: 1,
      };
    }
    return { code: 0, out: "Added x in 1.0 s", ms: 1 };
  };
  const ctx = stepCtx({ answer, fetch: async () => new Response("ok") });
  ctx.api.listDomains = async () =>
    [CLIENTS.a, CLIENTS.b].map((id) => ({
      id: `d-${id}`,
      hostname: ctx.hosts.staff[id],
      service: `${PREFIX}-app-staging`,
    }));
  const added = await step("add").run(ctx);
  assert.match(added.note, /each staff hostname answering steadily after: alpha 0 s, bravo 0 s/);
  assert.ok(
    commands.filter((c) => c.startsWith("client add")).every((c) => c.includes("--no-wait")),
  );
  // One that never answers: the step fails, naming it, not a status 0 on a later assertion.
  const dead = stepCtx({
    answer,
    fetch: async () => {
      throw new TypeError("fetch failed");
    },
  });
  dead.api.listDomains = ctx.api.listDomains;
  await assert.rejects(
    step("add").run(dead),
    /alpha-admin\.cosstg-123\.fleet\.example did not answer steadily within 0 s \(last: 0/,
  );
});

test("the cos-front step: an unknown hostname's 404, a sibling's change refused, and a client's own domain proved and served (stage 66 step 8)", async () => {
  const front = step("front");
  const ownPolicy = "default-src 'none'; frame-ancestors 'none'";
  const fetchFor =
    (over = {}) =>
    async (url, init = {}) => {
      if (url.startsWith("https://clients.")) {
        return new Response("Not found", {
          status: over.target ?? 404,
          headers: { "content-security-policy": ownPolicy },
        });
      }
      if (init.method === "POST") return new Response("{}", { status: over.sibling ?? 403 });
      return new Response("<h1>Coming soon</h1>", { status: 200 });
    };
  // No client zone: what it can check passes, and the step is partial.
  const partial = await front.run(
    stepCtx({ answer: () => ({ code: 0, out: "", ms: 1 }), fetch: fetchFor() }),
  );
  assert.equal(partial.status, "partial");
  assert.match(partial.note, /refused \(403\)/);
  // A zone without Cloudflare for SaaS: rule (b) still checked, cos-front partial, never failed.
  const noSaas = await front.run(
    stepCtx({ answer: () => ({ code: 0, out: "", ms: 1 }), fetch: fetchFor(), saas: false }),
  );
  assert.equal(noSaas.status, "partial");
  assert.match(
    noSaas.note,
    /refused \(403\).*Cloudflare for SaaS is not enabled on fleet\.example/,
  );
  // A sibling's change let through, or the target answering, fails it.
  await assert.rejects(
    front.run(
      stepCtx({ answer: () => ({ code: 0, out: "", ms: 1 }), fetch: fetchFor({ sibling: 200 }) }),
    ),
    /not 403/,
  );
  await assert.rejects(
    front.run(
      stepCtx({ answer: () => ({ code: 0, out: "", ms: 1 }), fetch: fetchFor({ target: 200 }) }),
    ),
    /did not answer 404/,
  );
  // With a client zone: the printed records written there, verified once proved, served, removed.
  const written = [];
  const commands = [];
  let verifies = 0;
  const own = `www.${PREFIX}.client.example`;
  const ctx = stepCtx({
    fetch: fetchFor(),
    answer: (args) => {
      commands.push(args.slice(0, 3).join(" "));
      if (args[2] === "add") {
        return {
          code: 0,
          // As cos prints it (clients.ts `dnsInstructions`).
          out: `Added ${own} to alpha:\n  ${own}: unverified, served nowhere yet. The client adds, at its DNS provider:\n    CNAME ${own}  clients.${PREFIX}.fleet.example    (sends its visitors to the host; DNS only (grey cloud), not proxied)\n    TXT   _cos-client.${own}  cos-client=staging:alpha    (says which client of the host, and which environment, the domain is for)\n  then: cos client hostname verify alpha ${own}\n`,
          ms: 1,
        };
      }
      if (args[2] === "verify")
        return { code: ++verifies >= 2 ? 0 : 1, out: "not proved yet", ms: 1 };
      return { code: 0, out: "", ms: 1 };
    },
  });
  ctx.clientZone = "client.example";
  ctx.clientZoneId = "zone-client";
  ctx.api.createDnsRecord = async (zone, record) => {
    written.push({ zone, ...record });
    return { id: `r${written.length}` };
  };
  const full = await front.run(ctx);
  assert.equal(full.status ?? "pass", "pass");
  assert.deepEqual(
    written.map((r) => [r.zone, r.type, r.name, r.content]),
    [
      ["zone-client", "CNAME", own, `clients.${PREFIX}.fleet.example`],
      ["zone-client", "TXT", `_cos-client.${own}`, "cos-client=staging:alpha"],
    ],
  );
  // The CNAME DNS only, never proxied (no Orange-to-Orange).
  assert.equal(written.find((r) => r.type === "CNAME")?.proxied, false);
  assert.equal(verifies, 2);
  assert.deepEqual(commands, [
    "client hostname add",
    "client hostname verify",
    "client hostname verify",
    "client hostname remove",
  ]);
});

test("the gatekeeper step: the fleet's email-send Worker deployed, sending per client and bound to the runner (ADR 0618)", async () => {
  const ctx = (over) => stepCtx({ answer: () => ({ code: 0, out: "", ms: 1 }), ...over });
  const ok = await step("gatekeeper").run(ctx({}));
  assert.equal(ok.status, undefined, ok.note);
  assert.match(
    ok.note,
    /gatekeeper-email-send-staging is deployed with SENDER_DOMAINS_PER_CLIENT=true/,
  );
  await assert.rejects(
    step("gatekeeper").run(ctx({ gatekeeper: gatekeeperBindings({ deployed: false }) })),
    /no cosstg-123-gatekeeper-email-send-staging Worker is deployed/,
  );
  await assert.rejects(
    step("gatekeeper").run(ctx({ gatekeeper: gatekeeperBindings({ flag: "" }) })),
    /SENDER_DOMAINS_PER_CLIENT="", not "true"/,
  );
  await assert.rejects(
    step("gatekeeper").run(ctx({ gatekeeper: gatekeeperBindings({ bound: false }) })),
    /does not bind GATEKEEPER_EMAIL_SEND/,
  );
  // The upgrade fails too when the gatekeeper is not bound after it.
  const good = upgradeCos();
  await assert.rejects(
    step("upgrade").run(
      stepCtx({
        answer: good.answer,
        version: () => good.state.version,
        fetch: healthFetch(good.state),
        gatekeeper: gatekeeperBindings({ bound: false }),
        db: good.db,
      }),
    ),
    /after the upgrade: .*does not bind GATEKEEPER_EMAIL_SEND/,
  );
});

test("teardown removes the email-send gatekeeper's Worker with its namespace, and fails if the namespace outlives it", async () => {
  const { cf, api } = world();
  await seed(cf, api);
  const result = await teardown(api, ACCOUNT, PREFIX);
  assert.ok(
    result.deleted.some(
      (d) => d.kind === "worker" && d.name === `${PREFIX}-gatekeeper-email-send-staging`,
    ),
  );
  assert.deepEqual(result.remaining, []);
  // Its Worker refuses deletion: the Worker and its namespace are left, and the command fails.
  const left = world();
  await seed(left.cf, left.api);
  left.cf.failOn = (method, path) =>
    method === "DELETE" && path.endsWith(`/scripts/${PREFIX}-gatekeeper-email-send-staging`)
      ? refuse(10000, "internal error", 500)
      : undefined;
  let written = "";
  const code = await teardownCommand(PREFIX, {
    api: left.api,
    accountId: ACCOUNT,
    dir: null,
    secrets: [TOKEN, ACCOUNT],
    log: () => {},
    writeSummary: (t) => {
      written += t;
    },
  });
  assert.equal(code, 1);
  assert.match(
    written,
    /durable_object `cosstg-123-gatekeeper-email-send-staging_EmailSendGatekeeper`/,
  );
});

const SESSION_FN = "d4e43849be776d24a0c680bb52fe5d4d0833bc851f591bab694b5ad64778aa27";
const METHODS_FN = "8b7ee9267f61402cd863706488095d38eb01127e71ca8f80c5f8fb927a6ce0bf";

/**
 * A staff hostname's sign-in page, its session.public script (minified as a release builds it)
 * and its two server functions, answering `fnStatus` to a call with no cookie; null for any other
 * address.
 */
function signInPage(url, init = {}, fnStatus = 200) {
  const { pathname } = new URL(url);
  if (pathname === "/sign-in") {
    return new Response(
      '<link rel="modulepreload" href="/assets/session.public-Ciy_xBiJ.js"><p>Sign in</p>',
    );
  }
  if (pathname === "/assets/session.public-Ciy_xBiJ.js") {
    return new Response(
      `var n=t({method:\`GET\`}).handler(e(\`${SESSION_FN}\`)),r=t({method:\`GET\`}).handler(e(\`${METHODS_FN}\`));`,
    );
  }
  if (pathname.startsWith("/_serverFn/")) {
    assert.equal(init.headers?.["x-tsr-serverFn"], "true");
    assert.equal(init.headers?.origin, new URL(url).origin);
    assert.equal(init.headers?.cookie, undefined);
    return fnStatus === 200
      ? new Response('{"t":10}', { status: 200 })
      : new Response('{"error":"unauthorized"}', { status: fnStatus });
  }
  return null;
}

test("the sign-in page's server functions must answer a signed-out caller 200 (beta.16's 401)", async () => {
  const host = "alpha-admin.fleet.example";
  const asked = [];
  const fetchWith = (fnStatus) => async (url, init) => {
    asked.push(new URL(url).pathname);
    return signInPage(url, init, fnStatus) ?? new Response("nope", { status: 404 });
  };
  assert.deepEqual(await signInServerFnProblems(fetchWith(200), host), []);
  assert.deepEqual(asked, [
    "/sign-in",
    "/assets/session.public-Ciy_xBiJ.js",
    `/_serverFn/${SESSION_FN}`,
    `/_serverFn/${METHODS_FN}`,
  ]);
  // Release v0.1.0-beta.16 on staging: both answered 401 to a browser with no session.
  assert.deepEqual(await signInServerFnProblems(fetchWith(401), host), [
    'server function d4e43849… answered 401 {"error":"unauthorized"}',
    'server function 8b7ee926… answered 401 {"error":"unauthorized"}',
  ]);
  // A page that names no such script, or a script with no ids, is a problem too, never a pass.
  const bare = async () => new Response("<p>Sign in</p>");
  assert.deepEqual(await signInServerFnProblems(bare, host), [
    "its sign-in page names no session.public script",
  ]);
  const empty = async (url) =>
    new URL(url).pathname === "/sign-in" ? signInPage(url) : new Response("");
  assert.deepEqual(await signInServerFnProblems(empty, host), [
    "/assets/session.public-Ciy_xBiJ.js names 0 server functions, not 2",
  ]);

  // In the requests step, for each client before its sign-up: a 401 fails the step.
  const requests = (fnStatus) =>
    step("requests").run({
      ...stepCtx({ answer: () => ({ code: 0, out: "", ms: 1 }) }),
      subdomain: "x",
      fetch: async (url, init = {}) => {
        if (url.endsWith("/api/auth/sign-up/email")) {
          return new Response("{}", {
            status: 200,
            headers: { "set-cookie": "__Host-cos.session_token=s; Path=/" },
          });
        }
        return (
          signInPage(url, init, fnStatus) ??
          new Response("ok", { status: url.includes("workers.dev") ? 404 : 200 })
        );
      },
    });
  await assert.rejects(
    requests(401),
    /alpha's sign-in page's server functions, signed out: server function d4e43849… answered 401/,
  );
});

test("the requests step: B's password at A must be the wrong-password answer, not any refusal (review of #541, F5)", async () => {
  // Each client's session cookie names its client; it is a session only at that client's address.
  const host = (url) => new URL(url).hostname.split("-admin.")[0];
  const answerWith =
    (crossed) =>
    async (url, init = {}) => {
      if (url.endsWith("/api/auth/sign-up/email")) {
        return new Response("{}", {
          status: 200,
          headers: { "set-cookie": `__Host-cos.session_token=${host(url)}; Path=/` },
        });
      }
      if (url.endsWith("/api/auth/sign-in/email")) return new Response("{}", { status: crossed });
      if (url.includes("/api/v1/op/")) {
        return init.headers?.cookie === `__Host-cos.session_token=${host(url)}`
          ? new Response("{}", { status: 200 })
          : new Response(
              JSON.stringify({ error: { code: "unauthenticated", id: crypto.randomUUID() } }),
              { status: 401 },
            );
      }
      if (url.endsWith("/api/health"))
        return new Response(JSON.stringify({ host: true, version: VERSIONS.from }));
      if (url.includes("/api/media")) return new Response("{}", { status: 201 });
      return (
        signInPage(url, init) ??
        new Response("ok", { status: url.includes("workers.dev") ? 404 : 200 })
      );
    };
  const run = (crossed) =>
    step("requests").run({
      ...stepCtx({ answer: () => ({ code: 0, out: "", ms: 1 }) }),
      subdomain: "x",
      fetch: answerWith(crossed),
    });
  // The op answers differ only in a request id: still the same refusal.
  await assert.doesNotReject(run(401));
  await assert.rejects(run(429), /answered 429, not 401/);
  await assert.rejects(run(500), /answered 500, not 401/);

  // Staging run 45994923824: the staff session's operation got no answer at all (status 0). The
  // result says what the fetch threw, and what a repeat 5 s later answered (and how long it
  // took); both clients' first operations are tried before the step fails, each answered one is
  // followed by one more, and each sign-up and operation says its time (review of #557).
  for (const [repeat, says, bravoFails] of [
    [200, /a repeat 5 s later answered 200 in \d+\.\d s/, false],
    [
      0,
      /a repeat 5 s later answered 0 \(no answer: TypeError: fetch failed \(cause ECONNRESET: socket hang up\)/,
      false,
    ],
    [200, /a repeat 5 s later answered 200 in \d+\.\d s/, true],
  ]) {
    const ops = { alpha: 0, bravo: 0 };
    const slept = [];
    let cancelled = 0;
    const base = answerWith(401);
    const throwing = async (url, init = {}) => {
      const id = new URL(url).hostname.split("-admin.")[0];
      if (url.includes("/api/v1/op/") && id in ops) {
        ops[id] += 1;
        if (id === "alpha" ? ops.alpha === 1 || repeat === 0 : bravoFails && ops.bravo === 1) {
          throw new TypeError("fetch failed", {
            cause: Object.assign(new Error("socket hang up"), { code: "ECONNRESET" }),
          });
        }
        if (id === "alpha" && ops.alpha === 2) {
          const answer = await base(url, init);
          const cancel = answer.body.cancel.bind(answer.body);
          answer.body.cancel = (reason) => {
            cancelled += 1;
            return cancel(reason);
          };
          return answer;
        }
      }
      return base(url, init);
    };
    await assert.rejects(
      step("requests").run({
        ...stepCtx({ answer: () => ({ code: 0, out: "", ms: 1 }) }),
        subdomain: "x",
        fetch: throwing,
        sleep: async (ms) => {
          slept.push(ms);
        },
      }),
      (error) => {
        assert.match(
          error.message,
          /alpha's staff session at alpha answered 0 \(no answer: TypeError: fetch failed \(cause ECONNRESET: socket hang up\), after \d+\.\d s\)/,
        );
        assert.match(error.message, says);
        assert.match(error.message, /alpha's staff sign-up answered 200 in \d+\.\d s/);
        assert.match(error.message, /bravo's staff sign-up answered 200 in \d+\.\d s/);
        if (repeat === 200) {
          assert.match(
            error.message,
            /alpha's first person\.list .*; the next answered 200 in \d+\.\d s/,
          );
        } else {
          assert.doesNotMatch(error.message, /alpha's first person\.list [^;]*;[^;]*; the next/);
        }
        if (bravoFails) {
          assert.match(error.message, /bravo's staff session at bravo answered 0 \(no answer: /);
        } else {
          assert.match(
            error.message,
            /bravo's first person\.list answered 200 in \d+\.\d s; the next answered 200 in \d+\.\d s/,
          );
          assert.doesNotMatch(error.message, /bravo's staff session at bravo answered/);
        }
        return true;
      },
    );
    assert.equal(ops.alpha, repeat === 200 ? 3 : 2);
    assert.equal(ops.bravo, bravoFails ? 3 : 2);
    assert.equal(cancelled, repeat === 200 ? 1 : 0);
    assert.ok(slept.includes(5000));
  }
});

test("the sender step: the host's built-in mail follows the verified domain within HOST_MAIL_BOUND_MS (ADR 0991)", async () => {
  /** A fetch whose customer.settings.get answers `answers[n]` (the last one after). */
  const ctxWith = (answers) => {
    let asked = 0;
    const slept = [];
    const ctx = {
      ...stepCtx({ answer: () => ({ code: 0, out: "", ms: 1 }) }),
      fetch: async (url) => {
        if (url.endsWith("/api/v1/op/customer.settings.get")) {
          const hostMail = answers[Math.min(asked, answers.length - 1)];
          asked += 1;
          return new Response(JSON.stringify({ data: { hostMail } }), { status: 200 });
        }
        return new Response("{}", { status: 200 });
      },
      sleep: async (ms) => {
        slept.push(ms);
      },
    };
    ctx.staff[CLIENTS.a] = { cookie: "c" };
    return { ctx, asked: () => asked, slept };
  };
  const address = "no-reply@cosstg-123-mail.example";
  const later = ctxWith([
    { address: null, problem: "not yet", inUse: false },
    { address, problem: null, inUse: true },
  ]);
  const on = await hostMailUntil(later.ctx, CLIENTS.a, (m) => m?.address === address);
  assert.deepEqual(on, { ok: true, said: "after 5 s" });
  assert.deepEqual(later.slept, [HOST_MAIL_POLL_MS]);

  const never = ctxWith([{ address: null, problem: "not yet", inUse: false }]);
  const off = await hostMailUntil(never.ctx, CLIENTS.a, (m) => m?.address === address);
  assert.equal(off.ok, false);
  assert.match(off.said, /still not after 60 s: customer\.settings\.get last answered 200/);
  assert.equal(never.asked(), HOST_MAIL_BOUND_MS / HOST_MAIL_POLL_MS + 1);
});

test("a client's packs must answer within PACKS_BOUND_MS: at once, after 503s still installing, or never (issue #558)", async () => {
  const installing = () =>
    new Response(
      JSON.stringify({
        error: { code: "timeout", message: "still installing", details: { installing: true } },
      }),
      { status: 503 },
    );
  /** A fetch whose pack read answers 503 "still installing" `busy` times, then `then`. */
  const ctxWith = (busy, then = () => new Response("{}", { status: 200 })) => {
    let asked = 0;
    const slept = [];
    const ctx = {
      ...stepCtx({ answer: () => ({ code: 0, out: "", ms: 1 }) }),
      fetch: async (url, init = {}) => {
        if (url.endsWith("/api/v1/op/record.list")) {
          assert.equal(JSON.parse(init.body).object, "deals.deal");
          asked += 1;
          return asked <= busy ? installing() : then();
        }
        return new Response("{}", { status: 200 });
      },
      sleep: async (ms) => {
        slept.push(ms);
      },
    };
    ctx.staff[CLIENTS.a] = { cookie: "c" };
    return { ctx, asked: () => asked, slept };
  };
  const now = ctxWith(0);
  assert.match(await packsAnswer(now.ctx, CLIENTS.a), /^alpha's packs answered after \d+\.\d s$/);
  assert.equal(now.asked(), 1);

  const later = ctxWith(2);
  assert.match(
    await packsAnswer(later.ctx, CLIENTS.a, " after the upgrade"),
    /^alpha's packs answered after the upgrade after \d+\.\d s$/,
  );
  assert.equal(later.asked(), 3);
  assert.deepEqual(later.slept, [PACKS_POLL_MS, PACKS_POLL_MS]);

  const never = ctxWith(Number.POSITIVE_INFINITY);
  await assert.rejects(
    packsAnswer(never.ctx, CLIENTS.a),
    /alpha's packs were still installing after 120 s/,
  );
  assert.equal(never.asked(), PACKS_BOUND_MS / PACKS_POLL_MS);

  // Any other refusal fails at once, without waiting.
  const refused = ctxWith(
    0,
    () => new Response(JSON.stringify({ error: { code: "unknown_operation" } }), { status: 404 }),
  );
  await assert.rejects(
    packsAnswer(refused.ctx, CLIENTS.a),
    /alpha's record\.list of deals\.deal answered 404/,
  );
  assert.equal(refused.asked(), 1);
});

test("a client's first operation must answer within FIRST_OP_BOUND_MS: a fresh client's (step 3) and the first after an upgrade (step 5), issue #558", async () => {
  assert.equal(FIRST_OP_BOUND_MS, 8000);
  const host = (url) => new URL(url).hostname.split("-admin.")[0];
  /** Every call answers as it should; `slow`'s first person.list takes `ms` (a clock moved on). */
  const fetchWith =
    ({ slow, ms, version = () => VERSIONS.from }) =>
    async (url, init = {}) => {
      if (url.endsWith("/api/auth/sign-up/email")) {
        return new Response("{}", {
          status: 200,
          headers: { "set-cookie": `__Host-cos.session_token=${host(url)}; Path=/` },
        });
      }
      if (url.endsWith("/api/auth/sign-in/email")) return new Response("{}", { status: 401 });
      if (url.includes("/api/v1/op/")) {
        if (init.headers?.cookie !== `__Host-cos.session_token=${host(url)}`)
          return new Response(JSON.stringify({ error: { code: "unauthenticated" } }), {
            status: 401,
          });
        if (host(url) === slow.id && !slow.done && (slow.when?.() ?? true)) {
          slow.done = true;
          mock.timers.tick(ms);
        }
        return new Response("{}", { status: 200 });
      }
      if (url.endsWith("/api/health"))
        return new Response(JSON.stringify({ host: true, version: version() }));
      if (url.includes("/api/media")) return new Response("{}", { status: 201 });
      return (
        signInPage(url, init) ??
        new Response("ok", { status: url.includes("workers.dev") ? 404 : 200 })
      );
    };
  mock.timers.enable({ apis: ["Date"], now: Date.now() });
  try {
    const requests = (ms) =>
      step("requests").run({
        ...stepCtx({ answer: () => ({ code: 0, out: "", ms: 1 }) }),
        subdomain: "x",
        fetch: fetchWith({ slow: { id: CLIENTS.b }, ms }),
      });
    // Staging run 46007691132: a fresh client's first person.list answered in 18.3 s.
    await assert.rejects(
      requests(18_300),
      /bravo's first person\.list took 200 in 18\.3 s: more than 8 s for a first operation/,
    );
    await assert.doesNotReject(requests(FIRST_OP_BOUND_MS - 1000));

    const upgrade = (ms) => {
      const good = upgradeCos();
      const ctx = stepCtx({
        answer: good.answer,
        version: () => good.state.version,
        // Slow once the new release runs: step 5 on Postgres also asks alpha after the rollback.
        fetch: fetchWith({
          slow: { id: CLIENTS.a, when: () => good.state.version === VERSIONS.to },
          ms,
          version: () => good.state.version,
        }),
        db: good.db,
      });
      for (const id of [CLIENTS.a, CLIENTS.b])
        ctx.staff[id] = { cookie: `__Host-cos.session_token=${id}` };
      return step("upgrade").run(ctx);
    };
    await assert.rejects(
      upgrade(19_300),
      /after the upgrade alpha's first person\.list took 200 in 19\.3 s: more than 8 s/,
    );
    const ok = await upgrade(1000);
    assert.match(ok.note, /alpha's first person\.list after the upgrade answered 200 in 1\.0 s/);
    assert.match(ok.note, /bravo's first person\.list after the upgrade answered 200 in 0\.0 s/);
  } finally {
    mock.timers.reset();
  }
});

test("a fetch that threw is described by its name, message, cause and time, never its headers", () => {
  const timeout = new DOMException("The operation was aborted due to timeout", "TimeoutError");
  assert.equal(
    describeFetchError(timeout, 20000),
    "TimeoutError: The operation was aborted due to timeout, after 20.0 s",
  );
  const dns = new TypeError("fetch failed", {
    cause: Object.assign(new Error("getaddrinfo ENOTFOUND x.example"), { code: "ENOTFOUND" }),
  });
  assert.equal(
    describeFetchError(dns, 1234),
    "TypeError: fetch failed (cause ENOTFOUND: getaddrinfo ENOTFOUND x.example), after 1.2 s",
  );
});

/** An export folder as cos writes one, with one file. */
function exportDir(counts, file = new Uint8Array([9, 9]), product = "crm") {
  const dir = mkdtempSync(join(tmpdir(), "s66s7-exp-"));
  mkdirSync(join(dir, "database"));
  mkdirSync(join(dir, "files", "media"), { recursive: true });
  const part = '{"statements":[]}';
  writeFileSync(join(dir, "database", "000000.json"), part);
  writeFileSync(join(dir, "files", "media", "probe.png"), file);
  const sha = (b) => createHash("sha256").update(b).digest("hex");
  writeFileSync(
    join(dir, "manifest.json"),
    JSON.stringify({
      database: { parts: [{ path: "database/000000.json", sha256: sha(part) }], counts },
      files: [{ key: "media/probe.png", sha256: sha(new Uint8Array([9, 9])) }],
      ...(product === null ? {} : { product, packs: "deals,leads,lifecycle" }),
    }),
  );
  return dir;
}

test("an export's hashes are recomputed from its bytes, and an empty one is no proof (review of #541, F5)", async () => {
  const good = exportDir({ core_settings: 3 });
  assert.deepEqual(exportFacts(good).problems, []);
  const damaged = exportDir({ core_settings: 3 }, new Uint8Array([1]));
  assert.deepEqual(exportFacts(damaged).problems, ["file media/probe.png differs"]);
  // The step: an export that counts no rows fails, however alike the two are.
  const ctx = (first, again) => ({
    ...stepCtx({ answer: () => ({ code: 0, out: "", ms: 1 }), zone: false }),
    exportDir: first,
    reexportDir: again,
  });
  await assert.rejects(step("export").run(ctx(exportDir({}), exportDir({}))), /counts no rows/);
  await assert.rejects(step("export").run(ctx(good, damaged)), /differs/);
  // The product: the one the client runs, and the same after the import (stage 81 step 3).
  const other = exportDir({ core_settings: 3 }, undefined, "gym");
  await assert.rejects(step("export").run(ctx(good, other)), /product: crm, then gym/);
  const older = exportDir({ core_settings: 3 }, undefined, null);
  await assert.rejects(step("export").run(ctx(older, older)), /carries the product undefined/);
  const partial = await step("export").run(ctx(good, exportDir({ core_settings: 3 })));
  assert.equal(partial.status, "partial");
});

test("two commands at once: no overlap is partial, never a pass or a false failure (review of #541, F5)", async () => {
  const quick = stepCtx({
    answer: (args) => ({
      code: 0,
      out: args[1] === "add" ? "registry: delta added" : "Exported bravo",
      ms: 1,
    }),
  });
  const result = await step("concurrent").run(quick);
  assert.equal(result.status, "partial");
  const refused = stepCtx({
    answer: (args) =>
      args[1] === "add"
        ? new Promise((done) =>
            setTimeout(() => done({ code: 0, out: "registry: delta added", ms: 1 }), 20),
          )
        : {
            code: 1,
            out: "Error: Another operator's command (client add) holds the operator's Worker",
            ms: 1,
          },
  });
  assert.equal((await step("concurrent").run(refused)).status, undefined);
});

test("what a failure needed, said plainly; secrets cut out; cos's list and exports read", () => {
  assert.match(explainFailure("Error: no workers.dev subdomain"), /workers\.dev subdomain/);
  assert.match(
    explainFailure("POST /accounts/x/workers/dispatch/namespaces failed: Workers for Platforms"),
    /Workers for Platforms/,
  );
  assert.match(
    explainFailure(
      "PUT /accounts/x/workers/domains failed (HTTP 403): 10000: Authentication error",
    ),
    /zone/,
  );
  assert.match(
    explainFailure("GET /accounts/x/d1/database failed (HTTP 403): 10000: Authentication error"),
    /permission/,
  );
  assert.equal(explainFailure("Error: something else"), null);
  // The second real run: queues made and plans named in ordinary lines, then a missing service
  // binding. It is not explained as Queues missing from the plan.
  const install = [
    "  Queue cosstg-1-app-fanout-staging: created",
    "  note: an upgrade of the plan is not needed",
    "    Error: PUT /accounts/***/workers/scripts/cosstg-1-runner-staging failed (HTTP 400): 10143: Service binding 'GATEKEEPER_EMAIL_SEND' references Worker 'cosstg-1-gatekeeper-email-send-staging' which was not found.",
  ].join("\n");
  assert.equal(explainFailure(install), null);
  assert.match(
    explainFailure(
      "Error: POST /accounts/x/queues failed (HTTP 403): 11001: Queues are not entitled on this plan",
    ),
    /Queues are not available/,
  );
  assert.equal(
    sanitize(`token ${TOKEN} account ${ACCOUNT}`, [TOKEN, ACCOUNT]),
    "token *** account ***",
  );
  assert.deepEqual(
    parseClientList(
      "2 clients (staging):\n  alpha  active  standard  schema 795\n  bravo  paused  standard  imported  schema none (schema behind)",
    ),
    { alpha: { status: "active", schema: "795" }, bravo: { status: "paused", schema: "none" } },
  );
  const a = { counts: { core_settings: 3, core_user: 1 }, files: ["media/x abc"] };
  assert.deepEqual(compareExports(a, a), []);
  assert.deepEqual(compareExports(a, { counts: { core_settings: 2, core_user: 1 }, files: [] }), [
    "core_settings: 3 rows, then 2",
    "file media/x not imported as it was",
  ]);
  // The product goes with an export and must come in with the import (stage 81 step 3).
  const given = { ...a, product: "crm" };
  assert.deepEqual(compareExports(given, given), []);
  assert.deepEqual(compareExports(given, { ...a, product: "gym" }), ["product: crm, then gym"]);
});

test("each client's first admin is named at add with only its token's hash: no line the run logs holds the token (stage 66 step 9, S1)", async () => {
  // cos run as the check runs it (`cosRunner`: a child process, every line it prints logged), by a
  // stand-in that prints every argument and every variable it was given: a token handed to cos in
  // any way would be in the log.
  const dir = mkdtempSync(join(tmpdir(), "s66-staging-cli-"));
  const cli = join(dir, "cos.mjs");
  writeFileSync(
    cli,
    [
      "const args = process.argv.slice(2);",
      "console.log(args.join(' '));",
      "console.log(JSON.stringify(process.env));",
      "if (args[0] === 'client' && args[1] === 'list') console.log('  alpha  active  live  schema 3\\n  bravo  active  live  schema 3');",
    ].join("\n"),
  );
  const logged = [];
  const secrets = new Set();
  const base = stepCtx({ answer: () => ({ code: 0, out: "", ms: 1 }) });
  const ctx = {
    ...base,
    api: {
      ...base.api,
      putDomain: async () => {},
      // cos attached both staff hostnames to the app Worker (stage 66 step 8).
      listDomains: async () =>
        [CLIENTS.a, CLIENTS.b].map((id) => ({
          id: `d-${id}`,
          hostname: base.hosts.staff[id],
          service: `${PREFIX}-app-staging`,
        })),
    },
    cos: cosRunner({
      cli,
      productFile: "/p.json",
      bundleDir: "/b",
      env: {},
      secrets: () => [],
      log: (line) => logged.push(line),
    }),
    addSecret: (value) => secrets.add(value),
  };
  const result = await step("add").run(ctx);
  const tokens = Object.values(ctx.setupTokens);
  assert.equal(tokens.length, 2);
  const text = logged.join("\n");
  for (const token of tokens) {
    // Made by the check, masked before cos ran, and nowhere in what was logged.
    assert.match(token, /^[A-Za-z0-9_-]{43}$/);
    assert.ok(secrets.has(token));
    assert.equal(text.includes(token), false);
    assert.equal(JSON.stringify(result).includes(token), false);
    // What cos was given is its hash.
    assert.ok(text.includes(createHash("sha256").update(token).digest("hex")));
  }
  for (const id of ["alpha", "bravo"]) {
    assert.match(
      text,
      new RegExp(
        `--admin staff-${id}-123@staging-check\\.invalid --admin-token-sha256 [0-9a-f]{64}`,
      ),
    );
  }
  // Step 3 signs up with the token itself.
  const signedUp = {};
  const host = (url) => new URL(url).hostname.split("-admin.")[0];
  await step("requests").run({
    ...ctx,
    cos: async () => ({ code: 0, out: "", ms: 1 }),
    subdomain: "x",
    fetch: async (url, init = {}) => {
      if (url.endsWith("/api/auth/sign-up/email")) {
        signedUp[host(url)] = init.headers?.["cos-first-admin-token"];
        return new Response("{}", {
          status: 200,
          headers: { "set-cookie": `__Host-cos.session_token=${host(url)}; Path=/` },
        });
      }
      if (url.endsWith("/api/auth/sign-in/email")) return new Response("{}", { status: 401 });
      if (url.includes("/api/v1/op/")) {
        return init.headers?.cookie === `__Host-cos.session_token=${host(url)}`
          ? new Response("{}", { status: 200 })
          : new Response(JSON.stringify({ error: { code: "unauthenticated" } }), { status: 401 });
      }
      if (url.endsWith("/api/health"))
        return new Response(JSON.stringify({ host: true, version: VERSIONS.from }));
      if (url.includes("/api/media")) return new Response("{}", { status: 201 });
      return (
        signInPage(url, init) ??
        new Response("ok", { status: url.includes("workers.dev") ? 404 : 200 })
      );
    },
  });
  assert.deepEqual(signedUp, ctx.setupTokens);
});

// --- staging run 46034389470: steps 6 and 8 ----------------------------------------------------

/** An export folder whose one part holds these statements (counts by table, as cos writes them). */
function exportWithRows(statements, packs = "deals,leads,lifecycle", product = "crm") {
  const dir = mkdtempSync(join(tmpdir(), "s66-rows-"));
  mkdirSync(join(dir, "database"));
  const part = JSON.stringify({ statements });
  writeFileSync(join(dir, "database", "000000.json"), part);
  const counts = {};
  for (const [table] of rowUnits(statements)) {
    if (table !== "(schema)" && table !== "sqlite_sequence")
      counts[table] = (counts[table] ?? 0) + 1;
  }
  const sha = (b) => createHash("sha256").update(b).digest("hex");
  writeFileSync(
    join(dir, "manifest.json"),
    JSON.stringify({
      database: { parts: [{ path: "database/000000.json", sha256: sha(part) }], counts },
      files: [],
      packs,
      product,
    }),
  );
  return dir;
}

const setting = (key, value) =>
  `INSERT INTO "core_settings" ("key", "value", "updated_at") VALUES ('${key}', '${value}', '2026-11-27')`;
const audit = (id, operation, input = "{}") =>
  `INSERT INTO "core_audit" ("id", "at", "operation", "input") VALUES ('${id}', '2026-11-27', '${operation}', '${input}')`;
const install = (id, pack) => audit(id, "extension.install", `{"id":"${pack}","shipped":true}`);
const counter = (id, hour) =>
  `INSERT INTO "core_automation_counters" ("automation_id", "hour", "runs") VALUES ('${id}', '${hour}', 1)`;
const person = (id, name) => `INSERT INTO "core_person" ("id", "name") VALUES ('${id}', '${name}')`;
const embedding = (table, id) =>
  `INSERT INTO "${table}" ("object_type", "record_id", "queued_at") VALUES ('person', '${id}', '2026-11-27')`;
const extension = (id, commit, at, version = "1.0.0") =>
  `INSERT INTO "core_extensions" ("id", "source", "status", "version", "commit_oid", "manifest", "installed_at", "updated_at") VALUES ('${id}', 'shipped', 'active', '${version}', '${commit}', '{}', '2026-11-27T16:30', '${at}')`;
const extensionVersion = (id, commit) =>
  `INSERT INTO "core_extension_versions" ("extension_id", "commit_oid", "version", "installed_at") VALUES ('${id}', '${commit}', '1.0.0', '2026-11-27')`;
const automation = (id, pack, commit, at, label = "Follow up") =>
  `INSERT INTO "core_automations" ("id", "extension_id", "label", "commit_oid", "updated_at") VALUES ('${id}', '${pack}', '${label}', '${commit}', '${at}')`;
const ALPHA = [
  'CREATE TABLE "core_settings" (key TEXT PRIMARY KEY, value TEXT)',
  'CREATE TABLE "core_person" ("id" TEXT NOT NULL, "name" TEXT, PRIMARY KEY ("id"))',
  setting("org_name", "Staging check"),
  setting("embedding_backfill", '{"after":"10"}'),
  audit("1", "person.create"),
  counter("~dateRelative", "2026-11-26"),
  person("p1", "Ada"),
  extension("deals", "aaa", "2026-11-27T16:30"),
  extensionVersion("deals", "aaa"),
  automation("deals.followUp", "deals", "aaa", "2026-11-27T16:30"),
  "INSERT INTO sqlite_sequence (name, seq) VALUES ('core_audit', 3)",
];
/** Charlie's first operation on this host: deals installed again, as installExtension writes it. */
const REINSTALLED = [
  ...ALPHA.filter(
    (s) =>
      s !== extension("deals", "aaa", "2026-11-27T16:30") &&
      s !== automation("deals.followUp", "deals", "aaa", "2026-11-27T16:30"),
  ),
  extension("deals", "bbb", "2026-11-27T16:50"),
  extensionVersion("deals", "bbb"),
  automation("deals.followUp", "deals", "bbb", "2026-11-27T16:50"),
  install("9", "deals"),
];
const facts = (statements) => exportFacts(exportWithRows(statements));
const first = facts(ALPHA);
const problemsOf = (statements) => [...compareExports(first, facts(statements))];

test("an import keeps every table exactly, the host's own writes only as named (staging run 46034389470, step 6; review of #562, S1)", async () => {
  // A large row: its scratch statements are one unit with its INSERT.
  assert.deepEqual(
    rowUnits([
      `INSERT INTO "_cos_import_scratch" (k, v) VALUES (1, 'ab')`,
      `UPDATE "_cos_import_scratch" SET v = v || 'cd' WHERE k = 1`,
      `INSERT INTO "core_note" (id, body) VALUES ('n', (SELECT v FROM "_cos_import_scratch" WHERE k = 1))`,
      `DELETE FROM "_cos_import_scratch"`,
      `UPDATE "core_person" SET merged_into = 'p1' WHERE id = 'p2'`,
    ]).map(([t]) => t),
    ["core_note", "core_person"],
  );
  assert.equal(columnOf(audit("9", "extension.install"), "operation"), "extension.install");
  assert.equal(columnOf(setting("a", "it''s, (x)"), "value"), "it's, (x)");
  assert.deepEqual([...compareExports(first, first)], []);

  // What the host writes to a live client: markers, a cron setting changing, its stamp. Allowed,
  // and named by key and marker, never by value.
  const live = compareExports(
    first,
    facts([
      ...ALPHA.filter((s) => !s.includes("embedding_backfill") && !s.includes("~dateRelative")),
      setting("embedding_backfill", '{"after":"11"}'),
      counter("~dateRelativeZoned", "2026-11-27T16"),
      `INSERT INTO "core_meta" ("key", "value") VALUES ('shipped_install', 'x')`,
      "INSERT INTO sqlite_sequence (name, seq) VALUES ('core_audit', 5)",
    ]),
  );
  assert.deepEqual([...live], []);
  assert.deepEqual(live.allowed, [
    "core_settings: 1 changed (key embedding_backfill)",
    "core_automation_counters: +1 (automation_id ~dateRelativeZoned), −1 (automation_id ~dateRelative)",
    "core_meta: +1 (key shipped_install)",
  ]);

  // Not the host's: an extra person, an audit row of any other operation, another setting added
  // or changed, a counter that is no marker.
  for (const [extra, why] of [
    [
      [person("p2", "Mallory")],
      "core_person: 1 rows in the import that were not in the export (id p2)",
    ],
    [
      [audit("4", "person.create")],
      "core_audit: 1 rows in the import that were not in the export (operation person.create)",
    ],
    [
      [setting("approval_floor", "autonomous")],
      "core_settings: 1 rows in the import that were not in the export (key approval_floor)",
    ],
    [
      [counter("automation-1", "2026-11-27T16")],
      "core_automation_counters: 1 rows in the import that were not in the export (automation_id automation-1)",
    ],
  ]) {
    assert.deepEqual(problemsOf([...ALPHA, ...extra]), [why]);
  }
  // A changed row is named by its key and the columns that differ, never their values.
  const swap = (from, to) => ALPHA.map((s) => (s === from ? to : s));
  assert.deepEqual(
    problemsOf(swap(setting("org_name", "Staging check"), setting("org_name", "Other"))),
    ["core_settings: 1 rows changed by key: org_name (columns value)"],
  );
  assert.deepEqual(problemsOf(swap(person("p1", "Ada"), person("p1", "Eve"))), [
    "core_person: 1 rows changed by id: p1 (columns name)",
  ]);
  assert.deepEqual(problemsOf(ALPHA.filter((s) => !s.includes("Ada"))), [
    "core_person: 1 of the export's 1 rows not in the import (id p1)",
  ]);
  // A cron key may change, never go.
  assert.deepEqual(problemsOf(ALPHA.filter((s) => !s.includes("embedding_backfill"))), [
    "core_settings: 1 of the export's 2 rows not in the import (key embedding_backfill)",
  ]);
  assert.deepEqual(
    problemsOf(
      swap(
        "INSERT INTO sqlite_sequence (name, seq) VALUES ('core_audit', 3)",
        "INSERT INTO sqlite_sequence (name, seq) VALUES ('core_audit', 2)",
      ),
    ),
    ["core_audit's next id went back: 3, then 2"],
  );
  assert.deepEqual(problemsOf(ALPHA.slice(1)), [
    "1 of the export's schema statements are not in the import as they were",
  ]);

  // The search index: each record of the export's core_embedding queued again, or embedded
  // again since; one in neither fails.
  const indexed = facts([...ALPHA, embedding("core_embedding", "p1")]);
  const queued = compareExports(
    indexed,
    facts([...ALPHA, embedding("core_embedding_queue", "p1")]),
  );
  assert.deepEqual([...queued], []);
  assert.match(queued.allowed.join("; "), /core_embedding: 0 added, 1 gone/);
  assert.deepEqual(
    [...compareExports(indexed, facts(ALPHA))],
    ["core_embedding: 1 of the export's 1 rows not in the import"],
  );
  assert.deepEqual(
    [...compareExports(indexed, facts([...ALPHA, embedding("core_embedding_queue", "p9")]))],
    [
      "core_embedding: 1 of the export's 1 rows not in the import",
      "core_embedding_queue: 1 rows in the import that were not in the export",
    ],
  );
});

test("a shipped pack installed again on this host passes with exactly its writes, and is noted (review of #562)", async () => {
  const reinstalled = compareExports(first, facts(REINSTALLED));
  assert.deepEqual([...reinstalled], []);
  assert.match(reinstalled.allowed.join("; "), /shipped packs installed again on this host: deals/);
  // Another column of its row changed: fails, naming the row and the column.
  const versioned = REINSTALLED.map((s) =>
    s.startsWith(`INSERT INTO "core_extensions"`)
      ? extension("deals", "bbb", "2026-11-27T16:50", "2.0.0")
      : s,
  );
  assert.deepEqual(problemsOf(versioned).sort(), [
    "core_audit: 1 rows in the import that were not in the export (operation extension.install)",
    "core_automations: 1 rows changed by id: deals.followUp (columns commit_oid, updated_at)",
    "core_extension_versions: 1 rows in the import that were not in the export",
    "core_extensions: 1 rows changed by id: deals (columns commit_oid, updated_at, version)",
  ]);
  // Without its audit row: fails.
  const silent = REINSTALLED.filter((s) => !s.includes("extension.install"));
  assert.ok(
    problemsOf(silent).some((p) =>
      p.startsWith("core_extensions: 1 rows changed by id: deals (columns commit_oid, updated_at)"),
    ),
  );
  // Without its new version's row: fails too.
  const unversioned = REINSTALLED.filter((s) => s !== extensionVersion("deals", "bbb"));
  assert.ok(
    problemsOf(unversioned).some((p) =>
      p.startsWith("core_extensions: 1 rows changed by id: deals (columns commit_oid, updated_at)"),
    ),
  );
  // An install audit row with no pack changed: fails, named.
  assert.deepEqual(problemsOf([...ALPHA, install("9", "deals")]), [
    "core_audit: 1 rows in the import that were not in the export (operation extension.install)",
  ]);
  // A pack the client was not given: fails.
  assert.ok(
    [...compareExports(facts(ALPHA), exportFacts(exportWithRows(REINSTALLED, "deals,leads")))]
      .length === 0,
  );
  const notGiven = compareExports(
    exportFacts(exportWithRows(ALPHA, "leads")),
    exportFacts(exportWithRows(REINSTALLED, "leads")),
  );
  assert.ok(
    [...notGiven].some((p) => p.startsWith("core_extensions: 1 rows changed by id: deals")),
  );
  // An automation of the pack changed otherwise: fails.
  const relabelled = REINSTALLED.map((s) =>
    s.startsWith(`INSERT INTO "core_automations"`)
      ? automation("deals.followUp", "deals", "bbb", "2026-11-27T16:50", "Other")
      : s,
  );
  assert.ok(
    problemsOf(relabelled).some((p) =>
      p.includes("deals.followUp (columns commit_oid, label, updated_at)"),
    ),
  );

  // The step: passes, naming the reinstall; fails on an extra person.
  const ctx = (one, two) => ({
    ...stepCtx({ answer: () => ({ code: 0, out: "", ms: 1 }), zone: false }),
    exportDir: one,
    reexportDir: two,
  });
  const passed = await step("export").run(ctx(exportWithRows(ALPHA), exportWithRows(REINSTALLED)));
  assert.match(passed.note, /every row of the export in it as it was/);
  assert.match(
    passed.note,
    /what the host wrote to charlie since: shipped packs installed again on this host: deals/,
  );
  await assert.rejects(
    step("export").run(ctx(exportWithRows(ALPHA), exportWithRows([...ALPHA, person("p2", "M")]))),
    /core_person: 1 rows in the import that were not in the export \(id p2\)/,
  );
});
const unresolved = () => {
  throw new TypeError("fetch failed", {
    cause: Object.assign(new Error("getaddrinfo ENOTFOUND x"), { code: "ENOTFOUND" }),
  });
};

test("a removed client's address has stopped answering when it answers 404 or no longer resolves (staging run 46034389470, step 8)", async () => {
  const sleep = async () => {};
  const seq = (answers) => {
    let n = 0;
    return async () => {
      const next = answers[Math.min(n++, answers.length - 1)];
      return typeof next === "function" ? next() : new Response("", { status: next });
    };
  };
  const notFound = await waitUntilStopped(seq([200, 404]), "https://x/", { sleep, intervalMs: 0 });
  assert.equal(notFound.how, "404");
  const gone = await waitUntilStopped(seq([200, unresolved, unresolved]), "https://x/", {
    sleep,
    intervalMs: 0,
  });
  assert.equal(gone.how, "ENOTFOUND");
  // One ENOTFOUND between answers is not enough; a page that keeps answering fails.
  const flaky = await waitUntilStopped(seq([unresolved, 200, unresolved, 200]), "https://x/", {
    sleep,
    intervalMs: 0,
    timeoutMs: 0,
  });
  assert.equal(flaky.ok, false);
  for (const status of [200, 204, 302, 530]) {
    const still = await waitUntilStopped(seq([status]), "https://x/", { sleep, timeoutMs: 0 });
    assert.equal(still.ok, false, String(status));
  }

  // The step, as run 46034389470 saw it: alpha's name no longer resolves.
  const { a, b } = CLIENTS;
  const run = (alphaAnswers, stoppedWaitMs) => {
    const alpha = seq(alphaAnswers);
    const ctx = stepCtx({
      answer: (args) =>
        args[1] === "list"
          ? { code: 0, out: listing({ [b]: ["active", "9000"] }), ms: 1 }
          : { code: 0, out: "Removed alpha.", ms: 1 },
      fetch: async (url, init) =>
        url.includes(`${a}-admin.`) ? alpha(url, init) : new Response("{}", { status: 200 }),
      db: fleetDatabase({ without: ["c_alpha"] }),
    });
    ctx.staff[b] = { cookie: "__Host-cos.session_token=b" };
    if (stoppedWaitMs !== undefined) ctx.stoppedWaitMs = stoppedWaitMs;
    return step("remove").run(ctx);
  };
  assert.match((await run([unresolved])).note, /alpha's address no longer resolves \(ENOTFOUND/);
  assert.match((await run([200, 404])).note, /alpha's address answers the unknown hostname's 404/);
  // Its sign-in page still served, or a name that comes and goes: fails.
  await assert.rejects(run([200], 0), /alpha's address still answers 200/);
  // A window, not 0: with none, a clock tick between the first answer and the deadline ends the
  // wait on the ENOTFOUND (CI, PR #591); the 200s after it are what the step must refuse.
  await assert.rejects(run([unresolved, 200], 200), /alpha's address still answers 200/);
});

test("the duplicate scan's writes on a live client are allowed, each as narrowly as it writes (staging run 46047280283)", async () => {
  const pair = (a, b, status, at = "2026-11-27T16:30") =>
    `INSERT INTO "core_duplicate_pair" ("object", "a_id", "b_id", "rules", "status", "updated_at") VALUES ('person', '${a}', '${b}', '[]', '${status}', '${at}')`;
  const keyed = (id, name, key) =>
    `INSERT INTO "core_person" ("id", "name", "name_key") VALUES ('${id}', '${name}', ${key === null ? "NULL" : `'${key}'`})`;
  const base = [
    ...ALPHA.filter((s) => s !== person("p1", "Ada")),
    keyed("p1", "Ada", null),
    setting("duplicate_scan", '{"needsFull":true}'),
    pair("p1", "p2", "dismissed"),
    pair("p1", "p3", "open"),
  ];
  const one = facts(base);
  const swapped = (from, to) => base.map((s) => (s === from ? to : s));
  // The run's own difference: the scan's state saved, one audit row per call.
  const scanned = compareExports(
    one,
    facts([
      ...swapped(
        setting("duplicate_scan", '{"needsFull":true}'),
        setting("duplicate_scan", '{"needsFull":false}'),
      ),
      audit("7", "duplicate.scan"),
      audit("8", "duplicate.scan"),
    ]),
  );
  assert.deepEqual([...scanned], []);
  assert.deepEqual(scanned.allowed, [
    "core_settings: 1 changed (key duplicate_scan)",
    "core_audit: +2 (operation duplicate.scan ×2)",
  ]);
  // Open pairs found, refreshed or dropped; a name key filled from NULL.
  const pairs = compareExports(
    one,
    facts([
      ...swapped(pair("p1", "p3", "open"), pair("p1", "p3", "open", "2026-11-27T16:50")).map((s) =>
        s === keyed("p1", "Ada", null) ? keyed("p1", "Ada", "ada") : s,
      ),
      pair("p4", "p5", "open"),
    ]),
  );
  assert.deepEqual([...pairs], []);
  assert.deepEqual(pairs.allowed.sort(), [
    "core_duplicate_pair: +1 (object/a_id/b_id person/p4/p5), 1 changed (object/a_id/b_id person/p1/p3)",
    "core_person: 1 filled by the duplicate scan's backfill: p1 (columns name_key)",
  ]);
  assert.deepEqual(
    [...compareExports(one, facts(base.filter((s) => s !== pair("p1", "p3", "open"))))],
    [],
  );
  // What the scan never does: a dismissed pair changed or gone, a pair added as dismissed, a name
  // key replaced, another column of a person, an audit row of another operation.
  for (const [statements, why] of [
    [
      swapped(pair("p1", "p2", "dismissed"), pair("p1", "p2", "open")),
      /core_duplicate_pair: 1 of the export's 2 rows not in the import \(object\/a_id\/b_id person\/p1\/p2\)|core_duplicate_pair: 1 rows changed/,
    ],
    [
      base.filter((s) => s !== pair("p1", "p2", "dismissed")),
      /core_duplicate_pair: 1 of the export's 2 rows not in the import/,
    ],
    [
      [...base, pair("p6", "p7", "dismissed")],
      /core_duplicate_pair: 1 rows in the import that were not in the export/,
    ],
    [
      swapped(keyed("p1", "Ada", null), keyed("p1", "Eve", "eve")),
      /core_person: 1 rows changed by id: p1 \(columns name, name_key\)/,
    ],
    [
      [...base, audit("9", "duplicate.merge")],
      /core_audit: 1 rows in the import that were not in the export \(operation duplicate\.merge\)/,
    ],
  ]) {
    const problems = [...compareExports(one, facts(statements))];
    assert.ok(
      problems.some((p) => why.test(p)),
      `${why}: ${problems.join(" | ")}`,
    );
  }
  const filledBefore = facts(
    base.map((s) => (s === keyed("p1", "Ada", null) ? keyed("p1", "Ada", "ada") : s)),
  );
  assert.deepEqual(
    [
      ...compareExports(
        filledBefore,
        facts(base.map((s) => (s === keyed("p1", "Ada", null) ? keyed("p1", "Ada", "other") : s))),
      ),
    ],
    ["core_person: 1 rows changed by id: p1 (columns name_key)"],
  );

  // A failure says what was allowed too, so one run shows the whole difference.
  const ctx = (a, b) => ({
    ...stepCtx({ answer: () => ({ code: 0, out: "", ms: 1 }), zone: false }),
    exportDir: a,
    reexportDir: b,
  });
  await assert.rejects(
    step("export").run(
      ctx(
        exportWithRows(base),
        exportWithRows([...base, audit("7", "duplicate.scan"), person("p9", "M")]),
      ),
    ),
    /core_person: 1 rows in the import that were not in the export \(id p9\); allowed, the host's own since: core_audit: \+1 \(operation duplicate\.scan\)/,
  );
});

// --- masking a multi-line secret (GitHub masks only the first line of an `::add-mask::` value) ----

const MULTI = "first-line-AAAAAAAAAAAA\nsecond-line-BBBBBBBBBBB\r\n  third-line-CCCCCCCCCC  ";
const MULTI_LINES = ["first-line-AAAAAAAAAAAA", "second-line-BBBBBBBBBBB", "third-line-CCCCCCCCCC"];

/** What the staging check's `mask` writes to stdout for `value`, with GITHUB_ACTIONS as given. */
function masked(value, actions) {
  // The variable by name: the check reads it from process.env when it masks.
  const env = process.env;
  const key = "GITHUB_ACTIONS";
  const before = env[key];
  const set = (v) => {
    if (v === undefined) delete env[key];
    else env[key] = v;
  };
  set(actions);
  let out = "";
  const write = process.stdout.write;
  process.stdout.write = (chunk) => {
    out += String(chunk);
    return true;
  };
  try {
    mask(value);
  } finally {
    process.stdout.write = write;
    set(before);
  }
  return out;
}

test("a multi-line secret is masked line by line, and masking prints only ::add-mask:: lines", () => {
  const out = masked(MULTI, "true");
  assert.ok(out.endsWith("\n"), out);
  const lines = out.slice(0, -1).split("\n");
  assert.deepEqual(
    lines,
    MULTI_LINES.map((l) => `::add-mask::${l}`),
  );
  for (const l of lines) assert.ok(!/[\r\n]/.test(l), l);
  // Nothing of the secret outside an ::add-mask:: line, and no whole multi-line value anywhere.
  assert.ok(!out.includes(MULTI));
});

test("a single-line secret is masked as before, and nothing is written outside Actions", () => {
  assert.equal(masked(TOKEN, "true"), `::add-mask::${TOKEN}\n`);
  assert.equal(masked("", "true"), "");
  assert.equal(masked(undefined, "true"), "");
  for (const env of [undefined, "false", ""]) {
    assert.equal(masked(TOKEN, env), "");
    assert.equal(masked(MULTI, env), "");
  }
});

test("each line of a multi-line secret is cut out of what the staging check writes", async () => {
  assert.equal(
    sanitize(`a ${MULTI_LINES[1]} b ${MULTI_LINES[2]} c ${TOKEN}`, [MULTI, TOKEN]),
    "a *** b *** c ***",
  );
  assert.equal(sanitize(`whole ${MULTI} end`, [MULTI]), "whole *** end");

  // The teardown's report, in the log and the job summary: a Cloudflare error holding one line.
  const { cf, api } = world();
  await seed(cf, api);
  cf.failOn = (method, path) =>
    method === "DELETE" && path.includes("/workers/scripts/")
      ? refuse(10000, `refused for ${MULTI_LINES[1]}`, 403)
      : undefined;
  let logged = "";
  let summarised = "";
  await teardownCommand(PREFIX, {
    api,
    accountId: ACCOUNT,
    db: new FakePostgres(),
    dir: null,
    secrets: [TOKEN, ACCOUNT, MULTI],
    log: (t) => {
      logged += t;
    },
    writeSummary: (t) => {
      summarised += t;
    },
  });
  assert.match(logged, /refused for \*\*\*/, logged);
  for (const text of [logged, summarised]) {
    for (const line of MULTI_LINES) assert.ok(!text.includes(line), text);
  }
});

test("the staging check masks and sanitises through fleet-operate's one helper", () => {
  const source = readFileSync(new URL("./fleet-staging-check.mjs", import.meta.url), "utf8");
  // No `::add-mask::` writer of its own: the command is written only by fleet-operate's helper.
  assert.ok(!source.includes("::add-mask::"), "the staging check writes ::add-mask:: itself");
  assert.match(source, /import \{[^}]*\bgithubMask\b[^}]*\} from "\.\/fleet-operate\.mjs"/);
  assert.match(source, /export const mask = githubMask\(/);
  assert.equal(sanitize, operateSanitize);
  assert.equal(typeof githubMask, "function");
});

// --- on Postgres (stage 67 step 13) ---------------------------------------------------------------

test("the check's database: claimed before anything is made, dropped only under the run's own claim and the claim last, a teardown stopped half-way finished by remove", async () => {
  // Claimed when empty.
  const empty = new FakePostgres();
  await claimDatabase(empty, PREFIX);
  assert.equal(empty.claim, PREFIX);
  // Refused while another run's claim, or any fleet's schema, is there; nothing is written.
  const other = new FakePostgres({ claim: "cosstg-99", schemas: ["registry"] });
  await assert.rejects(
    claimDatabase(other, PREFIX),
    /holds the claim of cosstg-99, .*mode remove and target cosstg-99 first/,
  );
  assert.equal(other.claim, "cosstg-99");
  const unclaimed = new FakePostgres({ schemas: ["registry", "c_gym"] });
  await assert.rejects(
    claimDatabase(unclaimed, PREFIX),
    /already holds c_gym, registry and no run's claim/,
  );
  assert.ok(!unclaimed.sent.some((s) => /^(CREATE|INSERT|DROP)/.test(s)));
  // The run's own: every schema, each reader (a removed client's left behind too), then the claim.
  const db = fleetDatabase();
  db.schemas.add("d_draft1");
  db.roles.set("cos_q_c_charlie", { owns: null });
  // A reader of no client the check adds is never touched; one that can log in is never dropped.
  db.roles.set("cos_q_c_gym", { owns: null });
  db.roles.set("cos_q_c_delta", { owns: null, login: true });
  const dropped = await dropRunDatabase(db, PREFIX);
  assert.deepEqual(dropped.dropped, [
    "c_alpha",
    "c_bravo",
    "cos_empty",
    "d_draft1",
    "deployment",
    "extensions",
    "registry",
  ]);
  assert.deepEqual(dropped.roles, ["cos_q_c_alpha", "cos_q_c_bravo", "cos_q_c_charlie"]);
  assert.deepEqual(dropped.left, ["role cos_q_c_delta"]);
  assert.ok(db.roles.has("cos_q_c_gym"));
  assert.equal(db.claim, null);
  // Another run's claim: nothing touched, and nothing of this run's left.
  const theirs = fleetDatabase();
  theirs.claim = "cosstg-99";
  assert.deepEqual(await dropRunDatabase(theirs, PREFIX), {
    claim: "cosstg-99",
    dropped: [],
    roles: [],
    failed: [],
    left: [],
  });
  assert.equal(theirs.schemas.size, 6);
  assert.ok(!theirs.sent.some((s) => s.startsWith("DROP")));
  // No claim: nothing dropped, and what is there is left (the teardown fails on it).
  const none = new FakePostgres({ schemas: ["registry"] });
  assert.deepEqual((await dropRunDatabase(none, PREFIX)).left, ["registry"]);
  assert.ok(!none.sent.some((s) => s.startsWith("DROP")));
  // Half-way: a drop that fails keeps the claim, so the next run refuses to start, naming the
  // run, and remove with that run's id finishes the job.
  const half = fleetDatabase();
  half.failDrop = "registry";
  const first = await dropRunDatabase(half, PREFIX);
  assert.deepEqual(
    first.failed.map((f) => f.name),
    ["registry"],
  );
  assert.equal(half.claim, PREFIX);
  const said = databaseReport(first, PREFIX);
  assert.match(said, /Could not drop \(1\):\n- schema `registry`: could not drop registry/);
  assert.match(said, /Still in the database \(2\):\*\* registry, cos_staging_check \(the claim\)/);
  let report = "";
  const { api } = world();
  const code = await teardownCommand(PREFIX, {
    api,
    accountId: ACCOUNT,
    db: half,
    dir: null,
    secrets: [TOKEN, ACCOUNT],
    log: () => {},
    writeSummary: (t) => {
      report += t;
    },
  });
  // The account was clean; the database still is not, until the second drop (remove's) below.
  assert.equal(code, 0, report);
  assert.deepEqual(await databaseContents(half), { schemas: [], claim: null });
  // And one stopped before it reached the database at all: the next run refuses, remove finishes.
  const stopped = fleetDatabase();
  await assert.rejects(
    claimDatabase(stopped, prefixOf("124")),
    /claim of cosstg-123, .*target cosstg-123 first/,
  );
  assert.deepEqual((await dropRunDatabase(stopped, targetPrefix("123"))).left, []);
  await claimDatabase(stopped, prefixOf("124"));
  assert.equal(stopped.claim, "cosstg-124");
  // A database that could not be reached is not checked, and fails the teardown.
  assert.match(databaseReport(null, PREFIX), /\*\*Not checked:\*\* FLEET_DATABASE_URL/);
  const unreached = await teardownCommand(PREFIX, {
    api,
    accountId: ACCOUNT,
    db: null,
    dir: null,
    secrets: [TOKEN, ACCOUNT],
    log: () => {},
    writeSummary: () => {},
  });
  assert.equal(unreached, 1);
});

test("the database's connection string: out of the environment first, given to cos alone in its own environment, and nothing logged holds any part of it", async () => {
  const url =
    "postgresql://owner:p%40ss%2Fw0rd@ep-made-up-123456.db-region.example/check?sslmode=require";
  const env = { FLEET_DATABASE_URL: ` ${url}\n`, KEEP: "x" };
  assert.equal(takeDatabaseUrl(env), url);
  assert.deepEqual(env, { KEEP: "x" });
  assert.equal(takeDatabaseUrl({}), "");
  // A stand-in cos that prints every argument and every variable it was given.
  const dir = mkdtempSync(join(tmpdir(), "s67-staging-cli-"));
  const cli = join(dir, "cos.mjs");
  writeFileSync(
    cli,
    [
      "const given = process.env.COS_FLEET_DATABASE_URL ?? '';",
      "console.log(given.startsWith('postgresql://owner:') ? 'given in its environment' : 'not given');",
      "console.log(process.argv.slice(2).join(' '));",
      "console.log(JSON.stringify(process.env));",
    ].join("\n"),
  );
  const logged = [];
  const secrets = databaseUrlSecrets(url);
  const run = await cosRunner({
    cli,
    productFile: "/p.json",
    bundleDir: "/b",
    env: { COS_FLEET_DATABASE_URL: url },
    secrets: () => secrets,
    log: (line) => logged.push(line),
  })(["fleet", "install", "--yes"]);
  const text = `${logged.join("\n")}\n${run.out}`;
  assert.match(text, /given in its environment/);
  for (const part of [
    url,
    "p%40ss%2Fw0rd",
    "p@ss/w0rd",
    "ep-made-up-123456.db-region.example",
  ]) {
    assert.equal(text.includes(part), false, part);
  }
  assert.ok(!/postgres(ql)?:\/\//.test(logged.find((l) => l.startsWith("$ cos")) ?? ""));
});

test("a Postgres export reads as a D1 one: each row by its table, the client's own schema name taken out, an import compared row for row", () => {
  const part = (client, notes = "line one\nline two") => ({
    format: PG_EXPORT_FORMAT,
    id: "x",
    index: 0,
    last: true,
    tables: [
      {
        table: "core_settings",
        rows: JSON.stringify([
          { key: "org_name", value: "It's ours", updated_at: "2026-12-09T00:00:00+00:00" },
        ]),
      },
      {
        table: "x_deals_deal",
        rows: JSON.stringify([
          {
            id: "rec_1",
            name: "Won",
            data: { a: 1 },
            notes,
            closed: true,
            value: 1000,
            owner: null,
          },
        ]),
      },
      { table: STAGING_MIGRATION.table, rows: JSON.stringify([{ id: 1, release: "0.1.1" }]) },
    ],
    counts: { core_settings: 1, x_deals_deal: 1, [STAGING_MIGRATION.table]: 1 },
    source: {
      format: PG_EXPORT_FORMAT,
      schemaVersion: 9000,
      migrations: ["1870_baseline.sql", STAGING_MIGRATION.file],
      extensionTables: [
        {
          name: "x_deals_deal",
          columns: [
            { name: "id", type: "text", notNull: true, default: null },
            { name: "value", type: "numeric(12,2)", notNull: false, default: "0" },
          ],
          primaryKey: ["id"],
          indexes: [
            `CREATE INDEX x_deals_deal_name ON ${clientSchemaOf(client)}.x_deals_deal USING btree (name)`,
          ],
          foreignKeys: [],
        },
      ],
      exportedAt: "2026-12-09T00:00:00Z",
    },
  });
  const statements = pgPartStatements(part("alpha"), "alpha");
  assert.ok(statements.includes(`-- migration ${STAGING_MIGRATION.file}`));
  assert.ok(
    statements.includes("CREATE INDEX x_deals_deal_name ON x_deals_deal USING btree (name)"),
  );
  assert.ok(
    statements.includes(
      `INSERT INTO "core_settings" ("key", "updated_at", "value") VALUES ('org_name', '2026-12-09T00:00:00+00:00', 'It''s ours')`,
    ),
  );
  const units = rowUnits(statements);
  const deal = units.find(([t]) => t === "x_deals_deal")[1];
  assert.equal(columnOf(deal, "notes"), "line one\nline two");
  assert.equal(columnOf(deal, "data"), '{"a":1}');
  const exported = (client, notes) => {
    const dir = mkdtempSync(join(tmpdir(), `s67-pg-export-${client}-`));
    mkdirSync(join(dir, "database"));
    const bytes = JSON.stringify(part(client, notes));
    writeFileSync(join(dir, "database/000000.json"), bytes);
    writeFileSync(
      join(dir, "manifest.json"),
      JSON.stringify({
        client,
        product: "crm",
        packs: "deals,leads,lifecycle",
        database: {
          parts: [
            {
              path: "database/000000.json",
              sha256: createHash("sha256").update(bytes).digest("hex"),
              statements: 3,
            },
          ],
          counts: part(client).counts,
        },
        files: [],
      }),
    );
    return exportFacts(dir);
  };
  const alpha = exported("alpha");
  assert.deepEqual(alpha.problems, []);
  assert.equal(alpha.rows[STAGING_MIGRATION.table].length, 1);
  // charlie, imported from alpha's export: the same rows, its own schema's name in its indexes.
  assert.deepEqual([...compareExports(alpha, exported("charlie"))], []);
  // A row changed by the import is named, with the column, never its value.
  const changed = compareExports(alpha, exported("charlie", "something else"));
  assert.deepEqual([...changed], ["x_deals_deal: 1 rows changed by id: rec_1 (columns notes)"]);
});

test("the automations step: a deal won at alpha runs alpha's automation, and nothing of it reaches bravo (criterion 12)", async () => {
  const { a, b } = CLIENTS;
  const make = ({ tasksAt = a, runAtBravo = false, dealAtBravo = false, waitMs = 1000 } = {}) => {
    const deals = { [a]: [], [b]: [] };
    const tasks = { [a]: [], [b]: [] };
    const sent = [];
    const fetch = async (url, init) => {
      const host = new URL(url).hostname.split("-admin.")[0];
      const op = new URL(url).pathname.split("/").pop();
      const input = JSON.parse(init.body ?? "{}");
      sent.push(`${host} ${op}`);
      const data = (() => {
        switch (op) {
          case "automation.list":
            return {
              items: [{ id: "aut_won", label: WON_AUTOMATION.label, status: "active" }],
              killSwitch: false,
            };
          case "record.list":
            if (input.object === "deals.stage")
              return {
                items: [
                  { id: "rec_lead", values: { name: "Lead", type: "open" } },
                  { id: "rec_won", values: { name: "Won", type: "won" } },
                ],
                nextCursor: null,
              };
            return { items: deals[host].map((id) => ({ id })), nextCursor: null };
          case "record.create":
            deals[host].push("deal_1");
            if (dealAtBravo) deals[b].push("deal_1");
            return { id: "deal_1" };
          case "record.update":
            if (input.values.stage === "rec_won" && input.values.value)
              tasks[tasksAt].push(...WON_AUTOMATION.tasks);
            return { id: input.id };
          case "task.list":
            if (input.linkedRecordId) return { items: tasks[host].map((title) => ({ title })) };
            return {
              items: tasks[host]
                .filter((t) => t === input.filter.value)
                .map((title) => ({ title })),
            };
          case "automation.runs":
            if (input.record)
              return {
                items: tasks[host].length ? [{ automationId: "aut_won", status: "waiting" }] : [],
              };
            return {
              items:
                host === b && runAtBravo ? [{ automationId: "aut_won", status: "succeeded" }] : [],
            };
          default:
            throw new Error(`no ${op}`);
        }
      })();
      return new Response(JSON.stringify({ data }), { status: 200 });
    };
    const ctx = stepCtx({ answer: () => ({ code: 0, out: "", ms: 1 }), fetch });
    for (const id of [a, b]) ctx.staff[id] = { cookie: `__Host-cos.session_token=${id}` };
    ctx.automationWaitMs = waitMs;
    return { ctx, sent };
  };
  const good = make();
  const ok = await step("automations").run(good.ctx);
  assert.match(
    ok.note,
    /a deal won at alpha ran its "Won deal → onboarding" \(run waiting\) and made its 3 tasks within \d+ s; bravo has no run of it, no such task and not the deal/,
  );
  // The deal is written at alpha only.
  assert.ok(
    good.sent.includes("alpha record.create") && !good.sent.includes("bravo record.create"),
  );
  await assert.rejects(
    step("automations").run(make({ runAtBravo: true }).ctx),
    /bravo has 1 runs of "Won deal → onboarding"; it won no deal/,
  );
  await assert.rejects(
    step("automations").run(make({ tasksAt: b, waitMs: 0 }).ctx),
    /alpha's won deal has no task after 0 s: its automation did not run/,
  );
  await assert.rejects(
    step("automations").run(make({ dealAtBravo: true }).ctx),
    /alpha's deal is listed at bravo/,
  );
  const noZone = stepCtx({ answer: () => ({ code: 0, out: "", ms: 1 }), zone: false });
  assert.equal((await step("automations").run(noZone)).status, "partial");
});

// The check's database pieces on a real Postgres: the local container (node scripts/postgres.mjs),
// run with COS_STAGING_CHECK_POSTGRES_URL set to its connection string. A fresh database of its
// own, made from the repository's own files in the order cos makes a fleet's (packages/db
// postgres-files.ts `baselineFrom`, postgres-fleet.ts), then claimed, refused to another run, and
// dropped whole by the run's teardown: schemas, the query readers (a removed client's too) and the
// claim. Not run without it (CI's lint job has no Postgres).
const LOCAL_POSTGRES = process.env.COS_STAGING_CHECK_POSTGRES_URL;
test("on a real Postgres: a fleet's database claimed, made as cos makes it, refused to another run, and dropped whole by the run's teardown", {
  skip: LOCAL_POSTGRES
    ? false
    : "COS_STAGING_CHECK_POSTGRES_URL is not set (the local container's, node scripts/postgres.mjs --url)",
  timeout: 600_000,
}, async () => {
  const { openDatabase } = await import("./fleet-staging-check.mjs");
  const { queryReaderStatements } = await import("../packages/db/src/query-reader.ts");
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const read = (name) => readFileSync(join(root, "packages/db/postgres", name), "utf8");
  const server = await openDatabase(LOCAL_POSTGRES);
  const name = `cos_stg_check_${process.pid}_${Date.now()}`;
  await server.query(`CREATE DATABASE ${name}`);
  const url = new URL(LOCAL_POSTGRES);
  url.pathname = `/${name}`;
  const db = await openDatabase(url.toString());
  const inSchema = async (schema, statements) => {
    await db.query("BEGIN");
    await db.query(
      "SELECT set_config('search_path', $1, true), set_config('TimeZone', 'UTC', true), set_config('DateStyle', 'ISO, YMD', true)",
      [`"${schema}", extensions`],
    );
    await db.query(`CREATE SCHEMA "${schema}"`);
    for (const statement of statements) await db.query(statement);
    await db.query("COMMIT");
  };
  try {
    await claimDatabase(db, PREFIX);
    // prepareDatabase's schemas, the registry, the deployment's state, three clients.
    await db.query("CREATE SCHEMA IF NOT EXISTS extensions");
    await db.query("CREATE SCHEMA IF NOT EXISTS cos_empty");
    await inSchema("registry", [read("registry.sql")]);
    await inSchema("deployment", [
      "CREATE TABLE core_install (key text PRIMARY KEY, value jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())",
    ]);
    const triggers = readdirSync(join(root, "packages/db/postgres/triggers"))
      .filter((f) => f.endsWith(".sql"))
      .sort()
      .map((f) => read(`triggers/${f}`));
    const baseline = [
      read("baseline.sql"),
      read("seeds.sql"),
      read("search.sql"),
      read("views.sql"),
      ...triggers,
    ];
    for (const id of [CLIENTS.a, CLIENTS.b, CLIENTS.imported]) {
      const schema = clientSchemaOf(id);
      await inSchema(schema, [...baseline, ...queryReaderStatements(schema)]);
    }
    // alpha migrated to the marker; charlie removed some other way, its reader left behind.
    await db.query(
      `CREATE TABLE c_alpha.${STAGING_MIGRATION.table} (id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, release text NOT NULL)`,
    );
    await db.query(`INSERT INTO c_alpha.${STAGING_MIGRATION.table} (release) VALUES ('0.1.1')`);
    assert.equal(await markerRows(db, CLIENTS.a), 1);
    assert.equal(await markerRows(db, CLIENTS.b), null);
    await db.query("DROP SCHEMA c_charlie CASCADE");
    const readers = [];
    for (const id of [CLIENTS.a, CLIENTS.b, CLIENTS.imported]) {
      const [r] = await db.query(READER_NAME, [clientSchemaOf(id)]);
      readers.push(r.rolname);
      assert.equal(
        (await db.query("SELECT 1 FROM pg_roles WHERE rolname = $1", [r.rolname])).length,
        1,
      );
    }
    // Another run can neither claim it nor drop it.
    await assert.rejects(claimDatabase(db, prefixOf("124")), /claim of cosstg-123/);
    assert.deepEqual((await dropRunDatabase(db, prefixOf("124"))).dropped, []);
    assert.equal((await databaseContents(db)).schemas.length, 6);
    // The run's teardown: everything, the readers, then the claim.
    const result = await dropRunDatabase(db, PREFIX);
    assert.deepEqual(result.failed, []);
    assert.deepEqual(result.left, []);
    assert.deepEqual([...result.dropped].sort(), [
      "c_alpha",
      "c_bravo",
      "cos_empty",
      "deployment",
      "extensions",
      "registry",
    ]);
    assert.deepEqual([...result.roles].sort(), [...readers].sort());
    assert.deepEqual(await databaseContents(db), { schemas: [], claim: null });
    for (const role of readers) {
      assert.equal((await db.query("SELECT 1 FROM pg_roles WHERE rolname = $1", [role])).length, 0);
    }
    const [{ n }] = await db.query(
      "SELECT count(*)::int AS n FROM pg_namespace WHERE nspname NOT LIKE 'pg\\_%' AND nspname NOT IN ('public', 'information_schema')",
    );
    assert.equal(n, 0);
    // And the next run claims it.
    await claimDatabase(db, prefixOf("124"));
  } finally {
    await db.end();
    await server.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    await server.end();
  }
});
