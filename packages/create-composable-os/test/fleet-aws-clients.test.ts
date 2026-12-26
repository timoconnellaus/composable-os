// The client commands on AWS (stage 70 steps 5 and 7, stage 71 step 5), against a fake AWS whose
// box runs each registry statement on a real registry (the test Postgres), as the operator process
// does: `cos client add` with its sandbox function and its sender on the fleet's mail domain, a
// client's own sending domain on SES, a client's own domain as a CloudFront tenant, and `remove`.

import { fileURLToPath } from "node:url";
import type { MigrationLevel } from "@composable-os/db";
import { fromWire, type RegistryRequest, toWire } from "@composable-os/db/operator-wire";
import type { RegistryStatements } from "@composable-os/db/postgres-operator";
import type { ClientId } from "@composable-os/db/registry";
import { newHostKeys } from "@composable-os/db/registry-sealing";
import { listSenderDomains } from "@composable-os/db/registry-senders";
import {
  listHostnames,
  readClient,
  readProductDomains,
  removeClientRows,
} from "@composable-os/db/registry-writes";
import { repositoryPackIds } from "@composable-os/product/packs";
import { releasedProducts } from "@composable-os/products/built";
import {
  boxOperatorActions,
  boxRegistry,
  type Deployment,
  openFleet,
  type ReleaseBundle,
} from "@composable-os/release";
import {
  type FakeAws,
  fakeAws,
  operatorCallOf,
  packedAnswer,
} from "@composable-os/release/testing";
import { beforeEach, describe, expect, it } from "vitest";
import {
  type AwsFleet,
  afterAwsAdd,
  afterAwsRemove,
  awsSenderCommand,
  ownSenderDomains,
} from "../src/fleet/aws-clients.ts";
import { awsEdge } from "../src/fleet/aws-edge.ts";
import {
  addClient,
  type FleetContext,
  hostnameCommand,
  removeClient,
} from "../src/fleet/clients.ts";
import { productDomainCommand } from "../src/fleet/product-domains.ts";
import { clientArgs, clientCommand } from "../src/fleet/run.ts";
import { lazyOperator } from "../src/fleet/session.ts";
import { productCommand, settingCommand } from "../src/fleet/settings.ts";
import type { Io } from "../src/io.ts";
import type { Deps } from "../src/main.ts";
import { testRegistry } from "./registry.ts";

const name = "composable-staging";
const REPO_ROOT = fileURLToPath(new URL("../../..", import.meta.url));
// Every id here is made up: no account's.
const deployment = (mail: Deployment["mail"]): Deployment => ({
  contract: mail === undefined ? 2 : 3,
  region: "ap-southeast-2",
  box: { instanceId: "i-0123456789abcdef0", privateAddress: "10.40.1.23" },
  ports: { web: 8081, doors: { web: 9081, worker: 9082 }, postgres: 5433 },
  buckets: { files: "composable-staging-files", backups: "composable-staging-backups" },
  sandbox: {
    functionPrefix: "composable-staging-sandbox",
    securityGroupId: "sg-0abc1234def567890",
    subnetIds: ["subnet-0abc1234def567890"],
    roleArn: "arn:aws:iam::111122223333:role/composable-staging-sandbox",
  },
  checks: { functionName: "composable-staging-checks", repository: "composable-staging/checks" },
  cloudfront: {
    fleet: { distributionId: "E2EXAMPLE1ABCD", domain: "d1example.cloudfront.net" },
    clients: { distributionId: "E3EXAMPLE2ABCD", connectionGroupId: "cg_2exampleabcd" },
  },
  secrets: { path: "/composable-staging/secret/" },
  image: { repository: "composable-staging/host" },
  logGroup: "/composable-staging/host",
  ...(mail === undefined ? {} : { mail }),
});

function testIo() {
  const lines: string[] = [];
  const io: Io = {
    interactive: false,
    out: (l) => lines.push(l),
    err: (l) => lines.push(l),
    ask: async () => "",
  };
  return { io, lines };
}

/** The box: the operator process's `registry` and `op`, over the test's registry. */
function box(registry: () => RegistryStatements, ops: string[]) {
  const databases = new Set<string>();
  return async (_step: string, script: string) => {
    const call = operatorCallOf(script);
    if (!call) return { stdout: 'COS-RESULT {"ok":true,"health":{"version":"1.0.0"}}\n' };
    if (call.command === "registry") {
      const request = fromWire(JSON.parse(call.input)) as RegistryRequest;
      const prepared = request.statements.map((s) =>
        registry()
          .prepare(s.sql)
          .bind(...s.values),
      );
      if (request.batch) {
        await registry().batch(prepared);
        return packedAnswer({
          ok: true,
          result: { answers: prepared.map(() => ({ results: [], changes: 0 })) },
        });
      }
      const ran = await prepared[0]?.all();
      return packedAnswer({
        ok: true,
        result: {
          answers: [{ results: toWire(ran?.results ?? []), changes: ran?.meta.changes ?? 0 }],
        },
      });
    }
    const body = JSON.parse(call.input) as { action: string; client: string; migrations?: unknown };
    ops.push(
      `${body.action} ${body.client}${body.migrations ? ` ${String(body.migrations)}` : ""}`,
    );
    const level: MigrationLevel = {
      latest: "0002_b.sql",
      applied: 2,
      schemaVersion: 2,
      expectedSchemaVersion: 2,
      upToDate: true,
    };
    const result =
      body.action === "migrate"
        ? (databases.add(body.client),
          { applied: ["0001_a.sql", "0002_b.sql"], failed: null, level })
        : body.action === "level"
          ? level
          : body.action === "export-db-part"
            ? {
                index: 0,
                last: true,
                statements: 1,
                sha256: "0",
                path: `${body.client}/p0`,
                next: null,
              }
            : body.action === "export-files-page"
              ? { files: [], next: null }
              : body.action === "files-delete-page"
                ? { deleted: 0, more: false }
                : body.action === "erase-db"
                  ? { ok: true }
                  : body.action === "remove-client"
                    ? (await removeClientRows(registry(), body.client as ClientId), { ok: true })
                    : {};
    return packedAnswer({ ok: true, result });
  };
}

let registry: RegistryStatements;
let keys: Awaited<ReturnType<typeof newHostKeys>>;

async function world(
  { mail }: { mail: Deployment["mail"] } = { mail: { domain: "staging.example.dev" } },
) {
  const ops: string[] = [];
  const aws: FakeAws = fakeAws({ box: box(() => registry, ops) });
  aws.parameters.set(`/${name}/deployment`, {
    value: JSON.stringify(deployment(mail)),
    secure: false,
  });
  aws.parameters.set(`/${name}/settings`, {
    value: JSON.stringify({
      environment: "staging",
      domain: "staging.example.app",
      callbackHostname: "callback.staging.example.app",
      secretsPublicKey: keys.secretsPublicKey,
    }),
    secure: false,
  });
  aws.parameters.set(`/${name}/release`, {
    value: JSON.stringify({
      version: "1.0.0",
      image: "registry/host@sha256:aaa",
      sandbox: {},
      checksVersion: null,
      at: "2026-12-15T00:00:00.000Z",
      previous: null,
      history: [],
    }),
    secure: false,
  });
  aws.connectionGroups.set("cg_2exampleabcd", "d2routing.cloudfront.net");
  const context = {
    api: {
      region: "ap-southeast-2",
      credentials: async () => ({ accessKeyId: "AKIDEXAMPLE", secretAccessKey: "secret" }),
      fetch: aws.fetch,
      endpoint: aws.endpoint,
    },
    log: () => {},
    pollMs: 0,
  };
  const fleet = await openFleet(context, name);
  const statements = boxRegistry(fleet.operator);
  const migrations = [
    { name: "0001_a.sql", queries: [] },
    { name: "0002_b.sql", queries: [] },
  ];
  const actions = boxOperatorActions(
    fleet.operator,
    migrations.map((m) => m.name),
  );
  const operator = lazyOperator(
    statements,
    async () => ({
      op: (a, b) => actions.op(a, b),
      putFile: async () => {},
      getExport: async () => new Uint8Array(),
      close: async () => {},
    }),
    { command: "client test" },
  );
  const out = testIo();
  const edge = awsEdge({
    api: context.api,
    name,
    deployment: fleet.deployment,
    target: "d2routing.cloudfront.net",
  });
  const txt: Record<string, string[]> = {};
  const ctx: FleetContext = {
    registry: statements,
    operator,
    fleet: {
      environment: "staging",
      domain: "staging.example.app",
      callbackHostname: "callback.staging.example.app",
      secretsPublicKey: keys.secretsPublicKey,
      clientDomains: true,
    },
    edge,
    txt: async (n) => txt[n] ?? [],
    migrations,
    packs: { carried: repositoryPackIds(REPO_ROOT), requires: {}, products: releasedProducts() },
    io: out.io,
    yes: true,
    dryRun: false,
  };
  const sandbox = new TextEncoder().encode("PK sandbox");
  const awsFleet: AwsFleet = {
    context,
    fleet,
    bundle: { sandboxPackage: sandbox } as unknown as ReleaseBundle,
    mailDomain: mail === undefined ? undefined : (mail?.domain ?? null),
  };
  return { aws, ops, ctx, awsFleet, out, txt };
}

beforeEach(async () => {
  registry = await testRegistry();
  keys ??= await newHostKeys();
});

const gym = "gym" as ClientId;

describe("cos client add on AWS", () => {
  it("adds a client through the operator on the box, with its sandbox function and its sender", async () => {
    const { aws, ops, ctx, awsFleet, out } = await world();
    expect(await addClient(ctx, { id: "gym", settings: { COS_PRODUCT: "fixture-b" } })).toBe(0);
    await afterAwsAdd(ctx, awsFleet, "gym");
    expect(await readClient(registry, gym)).toMatchObject({ status: "active", schemaVersion: 2 });
    // The migrations are the box's own release's, named, never sent.
    expect(ops).toEqual(["migrate gym release"]);
    // Its sandbox function, in the fleet's subnets, and the box given its version.
    expect(aws.functions.get("composable-staging-sandbox-gym")?.vpc.subnetIds).toEqual([
      "subnet-0abc1234def567890",
    ]);
    expect(aws.commands.map((c) => c.step)).toContain("sandbox versions");
    // Its sender on the fleet's mail domain, verified, with no identity of its own.
    expect(await listSenderDomains(registry, gym)).toEqual([
      expect.objectContaining({ domain: "gym.staging.example.dev", verified: true }),
    ]);
    expect(aws.identities.size).toBe(0);
    expect(out.lines.join("\n")).toContain("sender: gym.staging.example.dev, verified");
  });

  it("says there is no sender when the parameter names no mail domain (contract 2)", async () => {
    const { ctx, awsFleet, out } = await world({ mail: undefined });
    await addClient(ctx, { id: "gym", settings: { COS_PRODUCT: "fixture-b" } });
    await afterAwsAdd(ctx, awsFleet, "gym");
    expect(await listSenderDomains(registry, gym)).toEqual([]);
    expect(out.lines.join("\n")).toMatch(/sender: none .*contract 2/);
  });
});

describe("a client's own sending domain on SES (stage 71 step 5)", () => {
  it("makes its identity, prints its records, verifies only once SES has seen them, and removes it", async () => {
    const { aws, ctx, awsFleet, out } = await world();
    await addClient(ctx, { id: "gym", settings: { COS_PRODUCT: "fixture-b" } });
    expect(await awsSenderCommand(ctx, awsFleet, "add", "gym", "gym.example.com")).toBe(0);
    const identity = aws.identities.get("gym.example.com");
    expect(identity?.tags).toEqual({ "cos-fleet": name });
    expect(identity?.mailFrom).toBe("mail.gym.example.com");
    expect(out.lines.join("\n")).toMatch(/CNAME .*\._domainkey\.gym\.example\.com/);
    // Not yet seen by SES: refused, still unverified.
    expect(await awsSenderCommand(ctx, awsFleet, "verify", "gym", "gym.example.com")).toBe(1);
    const unverified = await listSenderDomains(registry, gym);
    expect(unverified.find((d) => d.domain === "gym.example.com")?.verified).toBe(false);
    if (identity) identity.verified = true;
    expect(await awsSenderCommand(ctx, awsFleet, "verify", "gym", "gym.example.com")).toBe(0);
    const verified = await listSenderDomains(registry, gym);
    expect(verified.find((d) => d.domain === "gym.example.com")?.verified).toBe(true);
    expect(await awsSenderCommand(ctx, awsFleet, "remove", "gym", "gym.example.com")).toBe(0);
    expect(aws.identities.has("gym.example.com")).toBe(false);
  });

  it("refuses another fleet's identity, and another name on the fleet's mail domain", async () => {
    const { aws, ctx, awsFleet } = await world();
    await addClient(ctx, { id: "gym", settings: { COS_PRODUCT: "fixture-b" } });
    aws.identities.set("taken.example.com", {
      tags: { "cos-fleet": "composable-live" },
      verified: true,
      tokens: [],
      mailFrom: null,
    });
    await expect(
      awsSenderCommand(ctx, awsFleet, "add", "gym", "taken.example.com"),
    ).rejects.toThrow(/composable-live/);
    expect((await listSenderDomains(registry, gym)).map((d) => d.domain)).not.toContain(
      "taken.example.com",
    );
    await expect(
      awsSenderCommand(ctx, awsFleet, "add", "gym", "other.staging.example.dev"),
    ).rejects.toThrow(/fleet's mail domain/);
  });
});

describe("a client's own domain on CloudFront (stage 70 step 7)", () => {
  it("is a tenant of the fleet, verified once its certificate is issued and its TXT names the client", async () => {
    const { aws, ctx, out, txt } = await world();
    await addClient(ctx, { id: "gym", settings: { COS_PRODUCT: "fixture-b" } });
    expect(await hostnameCommand(ctx, "add", "gym", "www.gym.example.com")).toBe(0);
    const [id, tenant] = [...aws.tenants.entries()][0] ?? [];
    expect(tenant).toMatchObject({
      domain: "www.gym.example.com",
      fleet: name,
      distributionId: "E3EXAMPLE2ABCD",
      connectionGroupId: "cg_2exampleabcd",
    });
    const row = (await listHostnames(registry, gym)).find(
      (h) => h.hostname === "www.gym.example.com",
    );
    expect(row).toMatchObject({ surface: "web", verified: false, customHostnameId: id });
    expect(out.lines.join("\n")).toMatch(
      /CNAME www\.gym\.example\.com\s+d2routing\.cloudfront\.net/,
    );
    // Its certificate not issued: refused.
    expect(await hostnameCommand(ctx, "verify", "gym", "www.gym.example.com")).toBe(1);
    if (tenant) tenant.certificate = "issued";
    txt["_cos-client.www.gym.example.com"] = ["cos-client=staging:gym"];
    expect(await hostnameCommand(ctx, "verify", "gym", "www.gym.example.com")).toBe(0);
    // The issued certificate is put on the tenant, or CloudFront serves the domain without one.
    expect(tenant?.attached).toMatch(/^arn:aws:acm:us-east-1:.*:certificate\//);
    const verified = (await listHostnames(registry, gym)).find(
      (h) => h.hostname === "www.gym.example.com",
    );
    expect(verified?.verified).toBe(true);
    // Removed: disabled, then deleted.
    expect(await hostnameCommand(ctx, "remove", "gym", "www.gym.example.com")).toBe(0);
    expect(aws.tenants.size).toBe(0);
  });

  it("makes the tenant at verify when the domain did not point at the fleet at add", async () => {
    const { aws, ctx, out, txt } = await world();
    await addClient(ctx, { id: "gym", settings: { COS_PRODUCT: "fixture-b" } });
    aws.notPointing.add("admin.gym.example.com");
    expect(
      await hostnameCommand(ctx, "add", "gym", "admin.gym.example.com", { surface: "staff" }),
    ).toBe(0);
    expect(aws.tenants.size).toBe(0);
    expect(out.lines.join("\n")).toMatch(
      /CNAME admin\.gym\.example\.com\s+d2routing\.cloudfront\.net/,
    );
    const row = () =>
      listHostnames(registry, gym).then((all) =>
        all.find((h) => h.hostname === "admin.gym.example.com"),
      );
    expect(await row()).toMatchObject({ verified: false, customHostnameId: null });
    // Still not pointing: nothing made, refused.
    expect(await hostnameCommand(ctx, "verify", "gym", "admin.gym.example.com")).toBe(1);
    expect(aws.tenants.size).toBe(0);
    // The CNAME in place: verify makes the tenant; its certificate is not issued yet.
    aws.notPointing.delete("admin.gym.example.com");
    txt["_cos-client.admin.gym.example.com"] = ["cos-client=staging:gym"];
    expect(await hostnameCommand(ctx, "verify", "gym", "admin.gym.example.com")).toBe(1);
    const [id, tenant] = [...aws.tenants.entries()][0] ?? [];
    expect((await row())?.customHostnameId).toBe(id);
    if (tenant) tenant.certificate = "issued";
    expect(await hostnameCommand(ctx, "verify", "gym", "admin.gym.example.com")).toBe(0);
    expect((await row())?.verified).toBe(true);
  });

  it("keeps the rules of a client's own domain: no bare domain, none under the fleet's, one client each, the TXT naming it", async () => {
    const { aws, ctx, txt } = await world();
    for (const c of ["gym", "yoga"]) {
      await addClient(ctx, { id: c, settings: { COS_PRODUCT: "fixture-b" } });
    }
    await expect(hostnameCommand(ctx, "add", "gym", "gymexample.com")).rejects.toThrow(
      /bare|apex|subdomain/,
    );
    await expect(hostnameCommand(ctx, "add", "gym", "www.staging.example.app")).rejects.toThrow(
      /fleet's domain/,
    );
    expect(await hostnameCommand(ctx, "add", "gym", "www.gym.example.com")).toBe(0);
    await expect(hostnameCommand(ctx, "add", "yoga", "www.gym.example.com")).rejects.toThrow(
      /Taken/,
    );
    const tenant = [...aws.tenants.values()][0];
    if (tenant) tenant.certificate = "issued";
    // Its TXT names another client: refused, nothing changed.
    txt["_cos-client.www.gym.example.com"] = ["cos-client=staging:yoga"];
    await expect(hostnameCommand(ctx, "verify", "gym", "www.gym.example.com")).rejects.toThrow(
      /names another client/,
    );
    expect(
      (await listHostnames(registry, gym)).find((h) => h.hostname === "www.gym.example.com")
        ?.verified,
    ).toBe(false);
  });

  it("makes a staff hostname on the client's own domain its address once verified, the fleet's one gone", async () => {
    const { aws, ctx, txt } = await world();
    await addClient(ctx, { id: "gym", settings: { COS_PRODUCT: "fixture-b" } });
    expect(
      await hostnameCommand(ctx, "add", "gym", "admin.gym.example.com", { surface: "staff" }),
    ).toBe(0);
    const tenant = [...aws.tenants.values()][0];
    if (tenant) tenant.certificate = "issued";
    txt["_cos-client.admin.gym.example.com"] = ["cos-client=staging:gym"];
    expect(await hostnameCommand(ctx, "verify", "gym", "admin.gym.example.com")).toBe(0);
    const staff = (await listHostnames(registry, gym)).filter((h) => h.surface === "staff");
    expect(staff).toEqual([
      expect.objectContaining({ hostname: "admin.gym.example.com", verified: true, primary: true }),
    ]);
  });

  it("refuses a domain another fleet's tenant serves", async () => {
    const { aws, ctx } = await world();
    await addClient(ctx, { id: "gym", settings: { COS_PRODUCT: "fixture-b" } });
    aws.tenants.set("DTX", {
      name: "composable-live-www.gym.example.com",
      domain: "www.gym.example.com",
      enabled: true,
      fleet: "composable-live",
      certificate: "issued",
      etag: 1,
      distributionId: "E9",
      connectionGroupId: "cg_9",
    });
    await expect(hostnameCommand(ctx, "add", "gym", "www.gym.example.com")).rejects.toThrow(
      /composable-live/,
    );
    expect((await listHostnames(registry, gym)).map((h) => h.hostname)).not.toContain(
      "www.gym.example.com",
    );
  });
});

describe("a product's domain, shared by its customers (stage 133, ADR 1820)", () => {
  const GYMS = "gymproduct.example";
  const TRADES = "tradesproduct.example";
  type World = Awaited<ReturnType<typeof world>>;
  const add = (w: World, id: string, product: string, more = {}) =>
    addClient(w.ctx, { id, settings: { COS_PRODUCT: product }, ...more });
  const set = (w: World, product: string, domain: string) =>
    productDomainCommand(w.ctx, "set", product, domain);
  /** Its DNS in place and its certificate issued, `hostname` is verified for `id`. */
  async function verify(w: World, id: string, hostname: string) {
    for (const tenant of w.aws.tenants.values()) {
      if (tenant.domain === hostname) tenant.certificate = "issued";
    }
    w.txt[`_cos-client.${hostname}`] = [`cos-client=staging:${id}`];
    return hostnameCommand(w.ctx, "verify", id, hostname);
  }
  /** Its staff and desk names; previews stay on the fleet's own domain. */
  const names = async (id: string) =>
    (await listHostnames(registry, id as ClientId))
      .filter((h) => h.surface !== "preview")
      .map((h) => `${h.surface} ${h.hostname}${h.verified ? "" : " unverified"}`)
      .sort();

  it("adds and verifies two customers of each of two products, each on its own address below it", async () => {
    const w = await world();
    await set(w, "fixture", GYMS);
    await set(w, "fixture-b", TRADES);
    for (const [id, product, domain] of [
      ["north-gym", "fixture", GYMS],
      ["south-gym", "fixture", GYMS],
      ["east-build", "fixture-b", TRADES],
      ["west-build", "fixture-b", TRADES],
    ] as const) {
      expect(await add(w, id, product, { desk: true })).toBe(0);
      expect(await names(id)).toEqual([
        `desk ${id}-desk.${domain} unverified`,
        `staff ${id}-admin.staging.example.app`,
        `staff ${id}.${domain} unverified`,
      ]);
      expect(await verify(w, id, `${id}.${domain}`)).toBe(0);
      expect(await verify(w, id, `${id}-desk.${domain}`)).toBe(0);
      expect(await names(id)).toEqual([`desk ${id}-desk.${domain}`, `staff ${id}.${domain}`]);
    }
    expect(w.out.lines.join("\n")).toContain(`in our own DNS for ${GYMS}`);
    await productDomainCommand(w.ctx, "list", undefined, undefined);
    expect(w.out.lines.join("\n")).toMatch(
      /fixture {2}gymproduct\.example {2}current, north-gym, south-gym/,
    );
  });

  it("refuses an address there that is not the customer's own, another product's customer, and a web hostname", async () => {
    const w = await world();
    await set(w, "fixture", GYMS);
    await add(w, "north-gym", "fixture");
    await add(w, "south-gym", "fixture");
    await add(w, "east-build", "fixture-b");
    expect(await names("east-build")).toEqual(["staff east-build-admin.staging.example.app"]);
    const staff = { surface: "staff" };
    for (const [id, hostname, options] of [
      ["south-gym", `north-gym.${GYMS}`, staff],
      ["south-gym", `admin.${GYMS}`, staff],
      ["south-gym", `x.south-gym.${GYMS}`, staff],
      ["south-gym", `www.${GYMS}`, {}],
      ["south-gym", `south-gym.${GYMS}`, { surface: "desk" }],
      ["east-build", `east-build.${GYMS}`, staff],
    ] as const) {
      const before = await names(id);
      await expect(
        hostnameCommand(w.ctx, "add", id, hostname, options as never),
        `${id} ${hostname}`,
      ).rejects.toThrow();
      expect(await names(id)).toEqual(before);
    }
    await expect(
      add(w, "far-build", "fixture-b", { staffHostname: `far-build.${GYMS}` }),
    ).rejects.toThrow(/fixture product's domain/);
    await expect(add(w, "far-gym", "fixture", { webHostname: `far-gym.${GYMS}` })).rejects.toThrow(
      /no web hostname/,
    );
    expect(await readClient(registry, "far-build" as ClientId)).toBeNull();
    expect(await readClient(registry, "far-gym" as ClientId)).toBeNull();
    // Nor is a neighbour's address, or its own, one that may write to it.
    for (const origin of [`https://north-gym.${GYMS}`, `https://${GYMS}`]) {
      await expect(
        settingCommand(w.ctx, null, "set", "south-gym", "API_ALLOWED_ORIGINS", origin),
      ).rejects.toThrow(/customers share/);
    }
    // A domain no product has is still one customer's.
    await hostnameCommand(w.ctx, "add", "north-gym", "www.north.example.com");
    await expect(
      hostnameCommand(w.ctx, "add", "south-gym", "www2.north.example.com"),
    ).rejects.toThrow();
  });

  it("takes only a domain of its own that fits what is there, for a product of the release", async () => {
    const w = await world();
    await add(w, "north-gym", "fixture");
    await hostnameCommand(w.ctx, "add", "north-gym", "www.northgym.example");
    await set(w, "fixture", GYMS);
    for (const [product, domain, why] of [
      ["fixture", "staging.example.app", /./],
      ["fixture", "example.app", /fleet's own/],
      ["fixture", "app.gymproduct.example", /domain of its own/],
      ["fixture", "co.uk", /domain of its own/],
      ["fixture", "not a domain", /not a domain/],
      ["fixture-b", GYMS, /fixture product's/],
      ["no-such-product", TRADES, /not a product/],
      ["fixture", "northgym.example", /no web hostname/],
    ] as const) {
      await expect(set(w, product, domain), `${product} ${domain}`).rejects.toThrow(why);
    }
    await expect(
      productDomainCommand(w.ctx, "set", "fixture-b", TRADES, { mailDomain: `mail.${TRADES}` }),
    ).rejects.toThrow(/mail domain/);
    w.ctx.dryRun = true;
    expect(await set(w, "fixture-b", TRADES)).toBe(0);
    expect((await readProductDomains(registry)).map((d) => d.domain)).toEqual([GYMS]);
  });

  it("changes a product's domain: the customers move one at a time, then the old one goes", async () => {
    const w = await world();
    const NEXT = "newgymname.example";
    await add(w, "north-gym", "fixture", { desk: true });
    await set(w, "fixture", GYMS);
    // From the fleet's domain to the product's.
    for (const surface of ["staff", "desk"] as const) {
      const hostname = surface === "staff" ? `north-gym.${GYMS}` : `north-gym-desk.${GYMS}`;
      expect(w.out.lines).toContain(
        `  cos client hostname add north-gym ${hostname} --surface ${surface}`,
      );
      expect(await hostnameCommand(w.ctx, "add", "north-gym", hostname, { surface })).toBe(0);
      expect(await verify(w, "north-gym", hostname)).toBe(0);
    }
    expect(await names("north-gym")).toEqual([
      `desk north-gym-desk.${GYMS}`,
      `staff north-gym.${GYMS}`,
    ]);
    // The new domain: both serve until the new address is verified.
    await set(w, "fixture", NEXT);
    await hostnameCommand(w.ctx, "add", "north-gym", `north-gym.${NEXT}`, { surface: "staff" });
    await hostnameCommand(w.ctx, "add", "north-gym", `north-gym-desk.${NEXT}`, { surface: "desk" });
    expect(await names("north-gym")).toContain(`staff north-gym.${GYMS}`);
    await expect(productDomainCommand(w.ctx, "remove", GYMS, undefined)).rejects.toThrow(
      /north-gym still has/,
    );
    expect(await verify(w, "north-gym", `north-gym.${NEXT}`)).toBe(0);
    expect(await verify(w, "north-gym", `north-gym-desk.${NEXT}`)).toBe(0);
    expect(await names("north-gym")).toEqual([
      `desk north-gym-desk.${NEXT}`,
      `staff north-gym.${NEXT}`,
    ]);
    // What is left for a person to do is said: the old records, and the address its emails link to.
    const said = w.out.lines.join("\n");
    expect(said).toContain(`the CNAME north-gym.${GYMS} and the TXT _cos-client.north-gym.${GYMS}`);
    expect(said).toMatch(new RegExp(`Settings, Messages.*https://north-gym\\.${NEXT}`));
    // Nothing of the old address is left at CloudFront either.
    expect([...w.aws.tenants.values()].map((t) => t.domain).sort()).toEqual([
      `north-gym-desk.${NEXT}`,
      `north-gym.${NEXT}`,
    ]);
    expect(await productDomainCommand(w.ctx, "remove", GYMS, undefined)).toBe(0);
    expect(await readProductDomains(registry)).toEqual([
      { domain: NEXT, product: "fixture", current: true },
    ]);
  });

  it("carries on an add under the names it was recorded with, after the domain changed", async () => {
    const w = await world();
    await set(w, "fixture", GYMS);
    const migrate = w.ctx.operator.op;
    w.ctx.operator.op = (async () => {
      throw new Error("stopped here");
    }) as never;
    await expect(add(w, "north-gym", "fixture")).rejects.toThrow(/stopped here/);
    w.ctx.operator.op = migrate;
    await set(w, "fixture", "newgymname.example");
    w.out.lines.length = 0;
    expect(await add(w, "north-gym", "fixture")).toBe(0);
    expect(await names("north-gym")).toContain(`staff north-gym.${GYMS} unverified`);
    const said = w.out.lines.join("\n");
    expect(said).toContain(`north-gym.${GYMS}`);
    expect(said).not.toContain("newgymname.example");
    expect([...w.aws.tenants.values()].map((t) => t.domain)).not.toContain(
      "north-gym.newgymname.example",
    );
  });

  it("says so when a customer on a domain of its own is asked to move to the product's", async () => {
    const w = await world();
    await add(w, "north-gym", "fixture", { staffHostname: "admin.northgym.example" });
    expect(await verify(w, "north-gym", "admin.northgym.example")).toBe(0);
    await set(w, "fixture", GYMS);
    await expect(
      hostnameCommand(w.ctx, "add", "north-gym", `north-gym.${GYMS}`, { surface: "staff" }),
    ).rejects.toThrow(/on its own domain .*stays there/);
  });

  it("does not give a customer on a product's domain another product", async () => {
    const w = await world();
    await set(w, "fixture", GYMS);
    await add(w, "north-gym", "fixture");
    await expect(productCommand(w.ctx, "set", "north-gym", "fixture-b")).rejects.toThrow(
      /fixture product's domain/,
    );
  });
});

describe("cos client remove on AWS", () => {
  it("removes the client, its sandbox function and its own domain's identity", async () => {
    const { aws, ctx, awsFleet } = await world();
    await addClient(ctx, { id: "gym", settings: { COS_PRODUCT: "fixture-b" } });
    await afterAwsAdd(ctx, awsFleet, "gym");
    await awsSenderCommand(ctx, awsFleet, "add", "gym", "gym.example.com");
    const senders = await ownSenderDomains(ctx, awsFleet, "gym");
    expect(senders).toEqual(["gym.example.com"]);
    expect(await removeClient(ctx, "gym")).toBe(0);
    await afterAwsRemove(ctx, awsFleet, "gym", senders);
    expect(await readClient(registry, gym)).toBeNull();
    expect(aws.functions.has("composable-staging-sandbox-gym")).toBe(false);
    expect(aws.identities.size).toBe(0);
  });
});

describe("cos client's checks on AWS (stage 66 step 9, moved from the Cloudflare fleet's test)", () => {
  it("checks add's name, admin and settings before anything is written, and routes setting and first-admin", async () => {
    const { ctx, awsFleet, aws } = await world();
    const deps = {
      io: ctx.io,
      env: {},
      redactor: { add: () => {} },
    } as unknown as Deps;
    const client = async (...argv: string[]) => {
      const { command, positional, flags } = clientArgs(argv);
      try {
        return { code: await clientCommand(ctx, command, positional, flags, deps, awsFleet) };
      } catch (error) {
        return { code: 1, output: (error as Error).message };
      }
    };
    const hash = "b".repeat(64);
    for (const [args, said] of [
      [["add", "gym-a", "--product", "crm", "--name", " Gym A"], /--name: no space/],
      [["add", "gym-a", "--product", "fixture-b", "--admin", "not an address"], /--admin/],
      [
        ["add", "gym-a", "--product", "crm", "--setting", "COS_PACKS=*"],
        /COS_PACKS is not set this way/,
      ],
      [["add", "gym-a"], /--product <id> is required/],
      [["add", "gym-a", "--product", "crm", "--setting", "COS_FIRST_ADMIN={}"], /--admin <email>/],
      [
        ["add", "gym-a", "--product", "crm", "--setting", "AUTH_ALLOW_SIGNUP=true"],
        /never on a fleet/,
      ],
      [["add", "gym-a", "--product", "salon"], /COS_PRODUCT: one of the release's/],
      [["add", "gym-a", "--product", "fixture-b", "--add", "ofers"], /does not carry/],
      [["setting", "set", "gym-a", "COS_PRESET", "gym"], /COS_PRESET is not set this way/],
      [
        ["add", "gym-a", "--product", "fixture-b", "--admin", "owner@gym-a.example"],
        /--admin-token-sha256 <sha256>/,
      ],
      [
        [
          "add",
          "gym-a",
          "--product",
          "fixture-b",
          "--admin",
          "owner@gym-a.example",
          "--admin-token-sha256",
          "abc",
        ],
        /not a SHA-256/,
      ],
      [["setting", "set", "gym-a", "COS_CLIENT_NAME", "Gym A"], /No client gym-a/],
      [["setting", "set", "gym-a", "AUTH_ALLOW_SIGNUP", "true"], /never on a fleet/],
      [["first-admin", "gym-a", "--email", "owner@gym-a.example"], /--token-sha256 <sha256>/],
      [
        ["first-admin", "gym-a", "--email", "owner@gym-a.example", "--token-sha256", hash],
        /No client gym-a/,
      ],
    ] as const) {
      const { code, output } = await client(...args);
      expect(code, args.join(" ")).toBe(1);
      expect(output, args.join(" ")).toMatch(said);
    }
    // Refused before anything: no client written, no sandbox function made.
    expect(await readClient(registry, "gym-a" as ClientId)).toBeNull();
    expect(aws.functions.size).toBe(0);
  });
});
