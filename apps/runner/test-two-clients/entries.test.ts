// Two clients on one runner (stage 66 step 4, criteria 3, 6 and 7): every RPC is called as a
// client and runs on that client's environment; the methods on the runner itself refuse; its
// background work (jobs, stage 68 step 8) is each client's own and runs only for clients served;
// the extension workspace, and the Worker Loader's tool isolates, are each client's own.
import { createExecutionContext, env, runInDurableObject } from "cloudflare:test";
import {
  type ActingUser,
  AUTOMATION_EVENT_KIND,
  invokeByName,
  newId,
  vendorBinding,
} from "@composable-os/core";
import { enqueue, runDue } from "@composable-os/core/queue";
import {
  clientObjectName,
  keepLoaderApart,
  RUNNER_METHODS,
} from "@composable-os/db/client-bindings";
import {
  gatekeeperOffered,
  isRunnerCaller,
  perClientMissing,
  propsClientEnvironment,
  RUNNER_CALLER,
  runnerCallerProps,
} from "@composable-os/db/client-entries";
import { clientOf, environmentFor } from "@composable-os/db/client-environment";
import {
  CLIENT_OBJECT,
  ClientDurableObject,
  type ClientObject,
  refreshOnEachCall,
} from "@composable-os/db/client-objects";
import { bindingProof, PROOF } from "@composable-os/db/client-proofs";
import { jobScopeOf, scopeEnvironment, servedScopes } from "@composable-os/db/job-scopes";
import type { ClientId } from "@composable-os/db/registry";
import { setUpTwoClients, TWO_CLIENTS } from "@composable-os/db/testing/two-clients";
import { asD1, twoClientRegistryDb } from "@composable-os/db/testing/two-clients-db";
import { sql } from "kysely";
import { beforeAll, describe, expect, it } from "vitest";
import { runnerJobKinds } from "../src/automations/engine.ts";
import { inClientScope } from "../src/client-scope.ts";
import { availableVendors, hostFor, integrationRuntime } from "../src/integrations/runtime.ts";
import Runner, { ClientRunner, extensionHost } from "../src/runner.ts";

const { a, b, paused, behind } = TWO_CLIENTS;
/** The suite's object-naming key (vitest.two-client.config.ts). */
const KEY = "two-client-suite-binding-key-0123456789abcdef";
/** The suite's props key (packages/db/testing/vitest.ts, `TEST_PROPS_KEY`). */
const TEST_PROPS_KEY = (env as unknown as { COS_PROPS_KEY: string }).COS_PROPS_KEY;

interface CallAs {
  callAs(client: string, method: string, args: unknown[]): Promise<unknown>;
  ping(): Promise<unknown>;
}
// The runner's real entry class, as the host's Workers reach it (SELF's test proxy cannot carry
// this Worker's own loopback bindings across).
/** An execution context with the props the deploy fixes on cos-app's binding (S4). */
const fromApp = () =>
  Object.assign(createExecutionContext(), {
    props: runnerCallerProps(TEST_PROPS_KEY, "live"),
  }) as ExecutionContext;
const entry = new Runner(fromApp(), env as unknown as Env) as unknown as CallAs;
/** The runner's methods as `client`, as cos-app's RUNNER wrapper calls them. */
const as = (client: string) =>
  new Proxy(
    {},
    {
      get:
        (_t, method) =>
        (...args: unknown[]) =>
          entry.callAs(client, String(method), args),
    },
  ) as Record<string, (...args: unknown[]) => Promise<unknown>>;

async function clientEnv(id: string): Promise<Env> {
  const found = await environmentFor(env as unknown as Env, id);
  if (!found.served) throw new Error(`no environment for ${id}`);
  return found.env;
}

async function adminIn(clientEnvironment: Env): Promise<ActingUser> {
  const id = newId("user");
  const email = `admin-${id}@example.com`;
  const now = new Date().toISOString();
  await asD1(clientEnvironment.DB)
    .prepare(
      "INSERT INTO core_user (id, name, email, email_verified, created_at, updated_at, role) VALUES (?, 'Admin', ?, TRUE, ?, ?, 'admin')",
    )
    .bind(id, email, now, now)
    .run();
  return { id, email, name: "Admin", role: "admin" };
}

beforeAll(async () => {
  await setUpTwoClients(env);
});

describe("the runner's RPC on a many-client host", () => {
  it("runs each call as the client named, and refuses the methods on the runner itself", async () => {
    expect(await as(a.id).ping?.()).toMatchObject({ ok: true });
    expect(await as(b.id).ping?.()).toMatchObject({ ok: true });
    await expect((async () => entry.ping())()).rejects.toThrow(/callAs/);
    await expect(entry.callAs(a.id, "fetch", [])).rejects.toThrow(/not one of/);
    await expect(entry.callAs(a.id, "constructor", [])).rejects.toThrow(/not one of/);
  });

  it("runs a client's draft scope only for the app, a client's copy, and a runner method (stage 87)", async () => {
    const drafts = entry as unknown as {
      callAsDraft(client: string, method: string, args: unknown[]): Promise<unknown>;
      callDraft(method: string, args: unknown[]): Promise<unknown>;
    };
    const call = async (run: () => Promise<unknown>) => run();
    await expect(call(() => drafts.callAsDraft(a.id, "ping", []))).resolves.toMatchObject({
      ok: true,
    });
    await expect(call(() => drafts.callAsDraft(a.id, "fetch", []))).rejects.toThrow(/not one of/);
    await expect(call(() => drafts.callAsDraft("gym-nobody", "ping", []))).rejects.toThrow();
    // A host of many clients has no draft of its own: always a client's.
    await expect(call(() => drafts.callDraft("ping", []))).rejects.toThrow(/callAsDraft/);
    const stranger = new Runner(createExecutionContext(), env as unknown as Env) as unknown as {
      callAsDraft(client: string, method: string, args: unknown[]): Promise<unknown>;
    };
    await expect(call(() => stranger.callAsDraft(a.id, "ping", []))).rejects.toThrow(
      /only to the host's own app/,
    );
  });

  it("refuses every entry while the fake gatekeeper is on or bound, as the directory does", () => {
    for (const flags of [{ INTEGRATIONS_FAKE_PROVIDER: "true" }, { GATEKEEPER_FAKE: {} }]) {
      const host = { ...(env as unknown as Env), ...flags } as unknown as Env;
      expect(() => new Runner(fromApp(), host)).toThrow(/fake gatekeeper/);
    }
  });

  it("refuses callAs from any binding but the app's, whatever client it names (S4)", async () => {
    const stranger = new Runner(
      createExecutionContext(),
      env as unknown as Env,
    ) as unknown as CallAs;
    await expect(stranger.callAs(a.id, "ping", [])).rejects.toThrow(/only to the host's own app/);
    // Another caller, and the app's caller name copied without the proof (what code minting
    // `exports.default` could do), or with another key's: all refused.
    for (const props of [
      { caller: "cos-front" },
      { ...RUNNER_CALLER },
      runnerCallerProps(`${TEST_PROPS_KEY}x`, "live"),
      // The object-naming key's proof is no props proof (#515, S4: two keys).
      runnerCallerProps(KEY, "live"),
    ]) {
      const forged = new Runner(
        Object.assign(createExecutionContext(), { props }) as ExecutionContext,
        env as unknown as Env,
      ) as unknown as CallAs;
      await expect(forged.callAs(b.id, "ping", [])).rejects.toThrow(/only to the host's own app/);
    }
  });

  it("refuses a client it does not know or does not serve now", async () => {
    for (const id of ["gym-nobody", paused.id, behind.id, "Not A Client", ""]) {
      await expect(as(id).ping?.(), id).rejects.toThrow();
    }
  });

  it("offers through callAs every method the RUNNER wrapper lists, and the wrapper lists them all", () => {
    const methods = Object.getOwnPropertyNames(ClientRunner.prototype).filter(
      (name) => name !== "constructor",
    );
    expect([...methods].sort()).toEqual([...RUNNER_METHODS].sort());
    const own = Object.getOwnPropertyNames(Runner.prototype).filter(
      (name) =>
        ![
          "constructor",
          "callAs",
          // A client's draft scope (stage 87 step 2), the same methods on its copy.
          "callAsDraft",
          "callDraft",
          "gatekeeperCallback",
          "queue",
          "scheduled",
          "fetch",
        ].includes(name),
    );
    expect(own.sort()).toEqual([...RUNNER_METHODS].sort());
  });
});

describe("background work (stage 68 step 8)", () => {
  // A record event with no change: it matches no automation, and is consumed as it is.
  const event = () => ({
    v: 1,
    kind: "record",
    id: `audit-${crypto.randomUUID()}:0`,
    at: new Date().toISOString(),
    origin: { surface: "ui" },
    changes: [],
  });
  const jobsAbout = (clientEnvironment: Env, id: string) =>
    clientEnvironment.DB.query
      .selectFrom("core_jobs")
      .select(["state"])
      .where(sql<string>`CAST(payload AS text)`, "like", `%${id}%`)
      .execute();

  it("is each client's own: a job in gym-a's schema is run by gym-a's kinds, in its scope, never seen from gym-b", async () => {
    const aEnv = await clientEnv(a.id);
    const bEnv = await clientEnv(b.id);
    expect(jobScopeOf(aEnv)).toBe(a.id);
    expect(jobScopeOf(bEnv)).toBe(b.id);
    const sent = event();
    await enqueue(aEnv.DB, [{ kind: AUTOMATION_EVENT_KIND, payload: sent }], { clientId: a.id });
    expect(await jobsAbout(bEnv, sent.id)).toEqual([]);
    const ran = await inClientScope(aEnv, () =>
      runDue({ db: aEnv.DB, kinds: runnerJobKinds(aEnv) }),
    );
    expect(ran.ran).toBeGreaterThanOrEqual(1);
    expect(await jobsAbout(aEnv, sent.id)).toEqual([{ state: "done" }]);
  });

  it("is run only for the clients served now: a paused or behind client's jobs wait in its schema", async () => {
    const served = (await servedScopes(env as unknown as Env)).map((s) => s.scope);
    expect(served).toEqual(expect.arrayContaining([a.id, b.id]));
    for (const waiting of [paused.id, behind.id]) {
      expect(served).not.toContain(waiting);
      expect(await scopeEnvironment(env as unknown as Env, waiting)).toBeNull();
    }
  });
});

describe("the extension workspace and the tool isolates", () => {
  const files = (id: string) => ({
    "index.ts": `import { defineExtension, defineTool, z } from "@composable-os/sdk";
let runs = 0;
export default defineExtension({
  id: "${id}",
  version: "1.0.0",
  contractVersion: 1,
  tools: {
    count: defineTool({
      description: "Counts the runs this isolate has seen: module-level state.",
      input: z.object({}),
      output: z.number(),
      handler: async () => { runs += 1; return runs; },
    }),
  },
  permissions: { read: [], modules: [] },
});
`,
  });

  it("a worker id named through one client's SANDBOX is never another client's warm worker (review of #520, M3)", async () => {
    const code = () => ({
      compatibilityDate: "2026-10-01",
      mainModule: "m.js",
      modules: {
        "m.js":
          "let n = 0; export default { fetch() { n += 1; return new Response(String(n)); } };",
      },
    });
    const count = async (loader: WorkerLoader, id: string) =>
      Number(await (await loader.get(id, code).getEntrypoint().fetch("https://w/")).text());
    const aLoader = (await clientEnv(a.id)).SANDBOX;
    const bLoader = (await clientEnv(b.id)).SANDBOX;
    expect(await count(bLoader, "probe-m3")).toBe(1);
    expect(await count(bLoader, "probe-m3")).toBe(2);
    // gym-b's worker as the real Worker Loader knows it, asked for through gym-a's: a new one.
    expect(await count(aLoader, "client:gym-b:probe-m3")).toBe(1);
    expect(await count(aLoader, "probe-m3")).toBe(1);
    expect(await count(bLoader, "probe-m3")).toBe(3);
  });

  it("are each client's own: same pack, two workspaces, two Worker Loader ids, no shared state", async () => {
    const id = "counter";
    const seen: string[] = [];
    const counting = (loader: WorkerLoader): WorkerLoader =>
      ({
        get: (workerId: string, code: () => unknown) => {
          seen.push(workerId);
          return loader.get(workerId, code as never);
        },
        load: (code: unknown) => loader.load(code as never),
      }) as unknown as WorkerLoader;
    const ran: Record<string, number[]> = {};
    for (const client of [a.id, b.id]) {
      const clientEnvironment = await clientEnv(client);
      const admin = await adminIn(clientEnvironment);
      // The client's own SANDBOX (keepLoaderApart) over a recorder of what the real one is asked.
      const host = extensionHost(clientEnvironment, {
        loader: keepLoaderApart(counting(env.SANDBOX), client as ClientId),
      });
      const installed = (await invokeByName(
        "extension.install",
        { id, files: files(id) },
        {
          actor: "human",
          user: admin,
          origin: { surface: "ui" },
          db: clientEnvironment.DB,
          extensionHost: host,
        },
      )) as { commit: string };
      const run = async () => {
        const result = await host.runTool({
          id,
          commit: installed.commit,
          tool: "count",
          input: {},
          caller: { actor: "human", userId: admin.id },
        });
        if (!result.ok) throw new Error(JSON.stringify(result.error));
        return result.value as number;
      };
      ran[client] = client === a.id ? [await run(), await run()] : [await run()];
      // The workspace is the client's: the other's extension is not in it.
      const listed = await host.listWorkspace();
      expect(listed.filter((entry) => entry.id === id).length).toBeLessThanOrEqual(1);
    }
    // A's isolate counted A's runs; B's started at one: nothing of A's run reached it.
    expect(ran).toEqual({ [a.id]: [1, 2], [b.id]: [1] });
    const tools = seen.filter((workerId) => workerId.includes("ext:counter:"));
    expect(tools.some((w) => w.startsWith("client:gym-a:"))).toBe(true);
    expect(tools.some((w) => w.startsWith("client:gym-b:"))).toBe(true);
    expect(tools.every((w) => w.startsWith("client:"))).toBe(true);
    // Each client's database has its own install only.
    for (const client of [a.id, b.id]) {
      const rows = await asD1((await clientEnv(client)).DB)
        .prepare("SELECT count(*) AS n FROM core_extensions WHERE id = ?")
        .bind(id)
        .first<{ n: number }>();
      expect(rows?.n).toBe(1);
    }
  });
});

describe("the runner's way to the clients' databases", () => {
  it("is each client's schema through HYPERDRIVE: the runner has no database of its own", async () => {
    const host = env as unknown as Record<string, unknown>;
    for (const name of ["DB"]) {
      expect(name in host, name).toBe(false);
    }
    const aEnv = await clientEnv(a.id);
    expect(await asD1(aEnv.DB).prepare("SELECT 1 AS one").first("one")).toBe(1);
  });
});

describe("gatekeepers on a many-client host (B1)", () => {
  /** A gatekeeper binding the suite can see the use of: every method records and answers. */
  const fakeGatekeeper = (name: string) => ({ fetch: async () => new Response(name) });
  const every = [
    "google",
    "microsoft",
    "slack",
    "slack-post",
    "mcp",
    "email",
    "email-send",
    "zoominfo",
    "websearch",
    "webhook",
    "payments",
    "text",
  ];
  const withGatekeepers = () =>
    ({
      ...(env as unknown as Env),
      ...Object.fromEntries(every.map((v) => [vendorBinding(v), fakeGatekeeper(v)])),
    }) as unknown as Env;

  it("offers no gatekeeper that holds one account for every client, and every other one", async () => {
    const host = withGatekeepers();
    for (const id of [a.id, b.id]) {
      const admitted = await environmentFor(host, id);
      if (!admitted.served) throw new Error("served");
      const offered = availableVendors(admitted.env).sort();
      // Email sending takes each client's own verified sender domains (ADR 0616, "Email sending
      // per client"); both suite clients have one.
      expect(offered).toEqual(
        [
          "email-send",
          "google",
          "mcp",
          "microsoft",
          "slack",
          "slack-post",
          "websearch",
          "zoominfo",
        ].sort(),
      );
      for (const vendor of ["payments", "text", "webhook", "email"]) {
        // Not in the client's environment at all, and the reason says why.
        expect(vendorBinding(vendor) in admitted.env, vendor).toBe(false);
        const why = gatekeeperOffered(admitted.env, vendorBinding(vendor));
        expect(why).toEqual({
          offered: false,
          why: expect.stringMatching(/not available on this host yet/),
        });
      }
    }
    // A single-client deployment offers every bound gatekeeper, as before.
    const single = Object.fromEntries(
      every.map((v) => [vendorBinding(v), fakeGatekeeper(v)]),
    ) as unknown as Env;
    expect(availableVendors(single).sort()).toEqual([...every].sort());
  });

  it("the callback door reaches only a shared gatekeeper's own fetch, from the app's binding", async () => {
    const host = withGatekeepers();
    const door = new Runner(fromApp(), host) as unknown as {
      gatekeeperCallback(vendor: string, request: Request): Promise<Response>;
    };
    const at = (vendor: string) =>
      door.gatekeeperCallback(vendor, new Request(`https://callbacks.test/gatekeeper/${vendor}/x`));
    expect(await (await at("google")).text()).toBe("google");
    expect(await (await at("email-send")).text()).toBe("email-send");
    for (const vendor of ["payments", "text", "webhook", "email", "nobody"]) {
      expect((await at(vendor)).status, vendor).toBe(404);
    }
    const stranger = new Runner(createExecutionContext(), host) as unknown as typeof door;
    await expect(
      stranger.gatekeeperCallback(
        "google",
        new Request("https://callbacks.test/gatekeeper/google/x"),
      ),
    ).rejects.toThrow(/only to the host's own app/);
  });

  it("a connection of gym-a's is not one of gym-b's: B cannot use, enable or replace it", async () => {
    const host = withGatekeepers();
    const admittedA = await environmentFor(host, a.id);
    const admittedB = await environmentFor(host, b.id);
    if (!admittedA.served || !admittedB.served) throw new Error("served");
    const connectionId = `conn_${crypto.randomUUID().replace(/-/g, "")}`;
    const admin = await adminIn(admittedA.env);
    const now = new Date().toISOString();
    await asD1(admittedA.env.DB)
      .prepare(
        "INSERT INTO core_integration_connection (id, vendor, scope, owner_user_id, title, status, created_at, updated_at) VALUES (?, 'google', 'org', ?, 'A mail', 'connecting', ?, ?)",
      )
      .bind(connectionId, admin.id, now, now)
      .run();
    // B's runtime reaches B's object of that name, which has no such connection: every way in
    // (its resources, a call, a hook's start, a sync) is refused, and A's object is untouched.
    const runtimeB = integrationRuntime(admittedB.env);
    await expect(
      (async () => await hostFor(admittedB.env, connectionId).supportedResources())(),
    ).rejects.toThrow(/No connection/);
    await expect(
      (async () => await hostFor(admittedB.env, connectionId).startHook("hook-1"))(),
    ).rejects.toThrow();
    await expect(
      (async () => await hostFor(admittedB.env, connectionId).setSync({} as never))(),
    ).rejects.toThrow();
    expect(typeof runtimeB.startConnect).toBe("function");
    // A's own object knows it.
    const meta = await asD1(admittedA.env.DB)
      .prepare("SELECT id FROM core_integration_connection WHERE id = ?")
      .bind(connectionId)
      .first<{ id: string }>();
    expect(meta?.id).toBe(connectionId);
  });
});

/** What a client object's call ends in: its error's message, or "answered". */
async function outcome(namespace: DurableObjectNamespace, name: string): Promise<string> {
  try {
    await (
      namespace.getByName(name) as unknown as { supportedResources(): Promise<unknown> }
    ).supportedResources();
    return "answered";
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

describe("Durable Objects, Workflows and minted entrypoints decide their client themselves", () => {
  it("an object refuses a name with no client, or a client the registry does not have", async () => {
    // A call the object takes answers that there is no such connection; a refused one never
    // reaches it. (The integration host stands for every client object here: Code Mode's gate,
    // which did, is a lease row since stage 68 step 4.)
    const raw = (env as unknown as Env).INTEGRATION_HOST;
    const reached = /No connection/;
    // Refused before the object is reached (`named <client>:<name>`, or not decided), never answered.
    await expect(outcome(raw, "user-1")).resolves.toMatch(/: refused$/);
    await expect(outcome(raw, "gym-nobody:user-1")).resolves.not.toMatch(reached);
    // With the raw namespace, code without the host's key cannot name a client's object: the
    // plain `<client>:<name>`, a made-up proof and another name's proof are refused (S1).
    await expect(outcome(raw, `${b.id}:user-1`)).resolves.toMatch(/: refused$/);
    await expect(outcome(raw, `${b.id}:${"0".repeat(32)}:user-1`)).resolves.not.toMatch(reached);
    const otherProof = clientObjectName(b.id as ClientId, b.generation, "user-9", KEY).split(
      ":",
    )[1];
    await expect(outcome(raw, `${b.id}:${otherProof}:user-1`)).resolves.not.toMatch(reached);
    await expect(
      outcome(raw, clientObjectName(a.id as ClientId, a.generation, "user-1", KEY)),
    ).resolves.toMatch(reached);
    // Through each client's environment the same caller's name is two objects.
    const viaA = (await clientEnv(a.id)).INTEGRATION_HOST;
    const viaB = (await clientEnv(b.id)).INTEGRATION_HOST;
    await expect(outcome(viaA, "user-2")).resolves.toMatch(reached);
    await expect(outcome(viaB, "user-2")).resolves.toMatch(reached);
    expect(viaA.idFromName("user-2").equals(viaB.idFromName("user-2"))).toBe(false);
  });

  it("an object named for an earlier client of the same id is refused (#515, S3)", async () => {
    // What gym-a's objects were called before it was removed and added again: another generation.
    const earlier = clientObjectName(a.id as ClientId, "f6".repeat(16), "user-3", KEY);
    await expect(outcome((env as unknown as Env).INTEGRATION_HOST, earlier)).resolves.toMatch(
      /not the host's for its client/,
    );
  });

  it("an object's code holds its client's environment only, and signs for its own client only (#515, S2)", async () => {
    const stub = (await clientEnv(a.id)).INTEGRATION_HOST.getByName("conn-s2");
    await runInDurableObject(stub as never, async (instance: object) => {
      // The object reads its client's admission first (the runner's lazy main module is gone,
      // stage 68 step 7: the runtime holds the object itself).
      await (instance as Record<symbol, ClientObject<Env>>)[CLIENT_OBJECT]?.refresh();
      const objectEnv = (instance as { env: Record<string, unknown> }).env;
      // The host's keys, the registry, every client's databases and the raw namespaces: absent.
      for (const name of ["COS_BINDING_KEY", "COS_PROPS_KEY", "COS_ROOT_KEY", "REGISTRY"]) {
        expect(objectEnv[name], name).toBeUndefined();
        expect(name in objectEnv, name).toBe(false);
      }
      expect(Object.keys(objectEnv)).toEqual(Object.keys(await clientEnv(a.id)));
      expect(objectEnv.COS_CLIENT_ID).toBe(a.id);
      // It answers as gym-a's environment to the checks that tell one (review of #520, M1).
      expect(clientOf(objectEnv)).toBe(a.id);
      expect(perClientMissing(objectEnv, "MCP_RESOURCE_NOT_A_NAME")).toMatch(/each client's own/);
      // Its namespaces are gym-a's wrappers: the same name through them is gym-a's object.
      const viaObject = (objectEnv.INTEGRATION_HOST as DurableObjectNamespace).idFromName(
        "user-s2",
      );
      const viaA = (await clientEnv(a.id)).INTEGRATION_HOST.idFromName("user-s2");
      expect(viaObject.equals(viaA)).toBe(true);
      // Nothing is written through it.
      expect(Reflect.set(objectEnv, "REGISTRY", {})).toBe(false);
      // Its proof is of gym-a, its generation and the parts: there is no client to pass.
      const owner = (instance as Record<symbol, ClientObject<Env>>)[CLIENT_OBJECT];
      expect(owner?.proof(PROOF.callback, "conn-s2")).toBe(
        bindingProof(TEST_PROPS_KEY, PROOF.callback, "live", a.id, a.generation, "conn-s2"),
      );
      expect(owner?.proof(PROOF.callback, b.id, "conn-s2")).not.toBe(
        bindingProof(TEST_PROPS_KEY, PROOF.callback, "live", b.id, b.generation, "conn-s2"),
      );
    });
  });

  it("an object reaches no fake gatekeeper through ctx.exports (review of #520, S3)", async () => {
    const stub = (await clientEnv(a.id)).INTEGRATION_HOST.getByName("conn-s3");
    await runInDurableObject(stub as never, async (instance: object) => {
      const { exports } = (instance as { ctx: { exports: Record<string, DurableObjectNamespace> } })
        .ctx;
      // The fake gatekeeper's classes refuse to be built on a host of many clients.
      // Each through a method it has, so only the refusal can fail the call.
      for (const [name, method] of [
        ["FakeAccount", "describe"],
        ["FakeProvider", "messages"],
      ] as const) {
        const namespace = exports[name] as unknown as DurableObjectNamespace;
        const fake = namespace.get(namespace.idFromName("x")) as unknown as Record<
          string,
          () => Promise<unknown>
        >;
        await expect((async () => await fake[method]?.())(), name).rejects.toThrow(
          /never on a host of many clients/,
        );
      }
    });
  });

  it("a gatekeeper's callback reaches only the client its props were minted with, with the host's proof", async () => {
    const host = env as unknown as Env;
    const generation = (client: string) =>
      client === a.id ? a.generation : client === b.id ? b.generation : "";
    const minted = (client: string, connection: string, key = TEST_PROPS_KEY) => ({
      client,
      proof: bindingProof(key, PROOF.callback, "live", client, generation(client), connection),
    });
    await expect(propsClientEnvironment(host, {}, PROOF.callback, "c")).rejects.toThrow(
      /No client/,
    );
    expect(await propsClientEnvironment(host, minted(a.id, "c"), PROOF.callback, "c")).toBe(
      await clientEnv(a.id),
    );
    // What code without the key mints through ctx.exports: no proof, another client's, another
    // connection's, another purpose's, or one for an earlier client of the id (S1; #515, S3).
    for (const props of [
      { client: b.id },
      { client: b.id, proof: minted(a.id, "c").proof },
      { client: b.id, proof: minted(b.id, "other").proof },
      {
        client: b.id,
        proof: bindingProof(TEST_PROPS_KEY, PROOF.clientApp, "live", b.id, b.generation),
      },
      {
        client: b.id,
        proof: bindingProof(TEST_PROPS_KEY, PROOF.callback, "live", b.id, "f6".repeat(16), "c"),
      },
      minted(b.id, "c", `${TEST_PROPS_KEY}-other`),
    ]) {
      await expect(propsClientEnvironment(host, props, PROOF.callback, "c")).rejects.toThrow(
        /not minted by the host/,
      );
    }
    await expect(
      propsClientEnvironment(host, minted("gym-nobody", "c"), PROOF.callback, "c"),
    ).rejects.toThrow();
  });

  it("props signed with the key before a rotation are still accepted, and never made (#515, S4)", async () => {
    const host = {
      ...(env as unknown as Env),
      COS_PROPS_KEY: `${TEST_PROPS_KEY}-new`,
      COS_PROPS_KEY_PREVIOUS: TEST_PROPS_KEY,
    } as unknown as Env;
    const old = {
      client: a.id,
      proof: bindingProof(TEST_PROPS_KEY, PROOF.callback, "live", a.id, a.generation, "c"),
    };
    await expect(propsClientEnvironment(host, old, PROOF.callback, "c")).resolves.toBeTruthy();
    // Once the previous key is dropped, the old props are no proof.
    const after = { ...host, COS_PROPS_KEY_PREVIOUS: undefined } as unknown as Env;
    await expect(propsClientEnvironment(after, old, PROOF.callback, "c")).rejects.toThrow(
      /not minted by the host/,
    );
    // The runner's caller props rotate the same way.
    expect(isRunnerCaller(runnerCallerProps(TEST_PROPS_KEY, "live"), host)).toBe(true);
    expect(isRunnerCaller(runnerCallerProps(TEST_PROPS_KEY, "live"), after)).toBe(false);
  });
});

/** A base class shaped as a Durable Object's, with an inherited sync and async method. */
class ProbeBase {
  ctx: DurableObjectState;
  env: unknown;
  constructor(ctx: DurableObjectState, env: unknown) {
    this.ctx = ctx;
    this.env = env;
  }
  inheritedSync(): string {
    return "inherited";
  }
}

/** An object class with a sync method, an inherited one and a plain-promise one (#515). */
class Probe extends ClientDurableObject(ProbeBase) {
  sync(): number {
    return 1;
  }
  promised(): Promise<number> {
    return Promise.resolve(2);
  }
  callsItsOwn(): number {
    return this.sync() + 1;
  }
}
refreshOnEachCall(Probe);

describe("a warm object of a client that stops being served (review of #512, M2; #515)", () => {
  it("refuses its next call once the registry pauses the client, and serves again on resume", async () => {
    const registry = twoClientRegistryDb(env);
    // A warm integration host of gym-b: a call it takes answers that there is no such connection.
    const host = (await clientEnv(b.id)).INTEGRATION_HOST;
    const stub = host.getByName("warm-user") as unknown as {
      supportedResources(): Promise<unknown>;
    };
    const call = async () => await stub.supportedResources();
    await expect(call()).rejects.toThrow(/No connection/);
    // An object of each kind of method, warm: a sync one, an inherited one, one that answers a
    // promise without being an async function (#515: no method is skipped for how it is written).
    const ctx = {
      id: { name: clientObjectName(b.id as ClientId, b.generation, "probe", KEY) },
      blockConcurrencyWhile: (run: () => Promise<unknown>) => run(),
    } as unknown as DurableObjectState;
    const probe = new Probe(ctx, env);
    await (probe as unknown as Record<symbol, ClientObject<Env>>)[CLIENT_OBJECT]?.refresh();
    expect(probe.sync()).toBe(1);
    expect(probe.inheritedSync()).toBe("inherited");
    expect(await probe.promised()).toBe(2);
    expect(probe.callsItsOwn()).toBe(2);
    await registry
      .prepare("UPDATE registry_clients SET status = 'paused' WHERE id = ?")
      .bind(b.id)
      .run();
    try {
      // The object's isolate reads the registry's stamp at most every 10 seconds.
      await new Promise((resolve) => setTimeout(resolve, 10_500));
      await expect(call()).rejects.toThrow(/not served now|paused/);
      for (const call of [
        () => probe.sync(),
        () => probe.inheritedSync(),
        () => probe.promised(),
        () => probe.callsItsOwn(),
      ]) {
        await expect((async () => await call())()).rejects.toThrow(/not served now/);
      }
    } finally {
      await registry
        .prepare("UPDATE registry_clients SET status = 'active' WHERE id = ?")
        .bind(b.id)
        .run();
    }
    await new Promise((resolve) => setTimeout(resolve, 10_500));
    // A stub of a reset object stays broken: a new one reaches the object again.
    await expect(outcome((await clientEnv(b.id)).INTEGRATION_HOST, "warm-user")).resolves.toMatch(
      /No connection/,
    );
    expect(await probe.sync()).toBe(1);
  }, 40_000);
});
