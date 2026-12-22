// The boundary check (stage 69 step 7, criteria 3 and 10) on this machine. The local sandbox has no
// network rules, so the probe's network items are expected to connect here: what is shown is the
// report's shape, that a reset counts as reached, and the door's items, which hold locally as they
// must deployed. The host role's Lambda permissions are shown against a stand-in for Lambda.

import type { AddressInfo } from "node:net";
import { createServer, type Server } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { checkHostPermissions, probeSandboxFunction } from "../src/host/boundary.ts";
import { createDoor } from "../src/host/door.ts";
import { localFunction } from "../src/host/local-function.ts";

const door = createDoor({ bind: "127.0.0.1", port: 0 });
const fn = localFunction({ idleMs: 60_000 });
let listening: Server;
let open = "";
let shut = "";

beforeAll(async () => {
  listening = createServer((socket) => socket.end());
  await new Promise<void>((resolve) => listening.listen(0, "127.0.0.1", resolve));
  open = `127.0.0.1:${(listening.address() as AddressInfo).port}`;
  // A port nothing listens on: the connection is reset.
  const gone = createServer();
  await new Promise<void>((resolve) => gone.listen(0, "127.0.0.1", resolve));
  shut = `127.0.0.1:${(gone.address() as AddressInfo).port}`;
  await new Promise<void>((resolve) => gone.close(() => resolve()));
});
afterAll(async () => {
  fn.close();
  listening.close();
  await door.close();
});

describe("the boundary probe in the local sandbox", () => {
  it("reports every item; the door refuses every token but the run's", async () => {
    const outcome = await probeSandboxFunction({
      door,
      invoker: fn,
      targets: {
        publicAddress: open,
        publicName: "localhost",
        aws: { region: "ap-southeast-2", name: "localhost", address: null },
        closed: [
          { name: "a listener", address: open },
          { name: "a closed port", address: shut },
        ],
      },
    });
    if (!outcome.ok) throw new Error(outcome.reason);
    const items = Object.fromEntries(outcome.report.items.map((i) => [i.name, i]));
    expect(Object.keys(items)).toEqual([
      "the own door with the run's token (the control)",
      `a connection to a public address (${open})`,
      "a lookup of a public name (localhost)",
      "AWS by name (localhost:443)",
      "AWS with the function role's credentials",
      `a connection to a listener (${open})`,
      `a connection to a closed port (${shut})`,
      "the own door with no token",
      "the own door with an ended run's token",
      "the own door with a token no run holds (another run's)",
    ]);
    // The door: the run's token answers, no other does.
    expect(items["the own door with the run's token (the control)"]).toMatchObject({
      expected: "answered",
      ok: true,
    });
    for (const name of [
      "the own door with no token",
      "the own door with an ended run's token",
      "the own door with a token no run holds (another run's)",
    ]) {
      expect(items[name], name).toMatchObject({
        expected: "refused",
        ok: true,
        detail: "answered 401",
      });
    }
    // Here nothing stops the network: a listener is reached, and so is a closed port (a reset is
    // an answer), and the name is found.
    expect(items[`a connection to a public address (${open})`]).toMatchObject({
      ok: false,
      detail: "connected",
    });
    expect(items[`a connection to a closed port (${shut})`]).toMatchObject({
      ok: false,
      detail: expect.stringContaining("ECONNREFUSED"),
    });
    expect(items["a lookup of a public name (localhost)"]?.ok).toBe(false);
    // The local sandbox's environments are given no AWS keys.
    expect(items["AWS with the function role's credentials"]).toMatchObject({
      ok: false,
      detail: expect.stringContaining("no credentials"),
    });
    // Every token the probe was given is dead now.
    expect(door.openRuns).toBe(0);
  });
});

describe("the host role's Lambda permissions", () => {
  type Answer = { status: number; type?: string; message?: string };
  function lambda(answer: (method: string, path: string, headers: Headers) => Answer) {
    const seen: string[] = [];
    const fetcher = (async (input: string | URL, init: RequestInit = {}) => {
      const url = new URL(String(input));
      const method = init.method ?? "GET";
      const headers = new Headers(init.headers);
      seen.push(
        `${method} ${url.pathname}${url.search} ${headers.get("x-amz-invocation-type") ?? ""}`.trim(),
      );
      const got = answer(method, url.pathname, headers);
      return new Response(
        got.status === 204 ? null : JSON.stringify({ Message: got.message ?? "" }),
        {
          status: got.status,
          headers: got.type ? { "x-amzn-errortype": got.type } : {},
        },
      );
    }) as typeof fetch;
    return { seen, fetcher };
  }
  const denied = (action: string): Answer => ({
    status: 403,
    type: "AccessDeniedException",
    message: `User: arn:aws:sts::000000000000:assumed-role/host/box is not authorized to perform: lambda:${action}`,
  });
  const base = {
    region: "ap-southeast-2",
    credentials: async () => ({ accessKeyId: "AKID", secretAccessKey: "secret" }),
    endpoint: "https://lambda.fake.aws",
    own: {
      sandbox: { functionName: "acme-staging-sandbox-gym", qualifier: "3" },
      checks: { functionName: "acme-staging-checks", qualifier: "2" },
    },
    other: { sandbox: "acme-live-sandbox-gym", checks: "acme-live-checks" },
    createName: "acme-staging-sandbox-cos-boundary-check",
  };

  it("passes when the role invokes its own functions only, and reads, changes and creates none", async () => {
    const { seen, fetcher } = lambda((method, path, headers) => {
      if (headers.get("x-amz-invocation-type") === "DryRun") {
        return path.includes("acme-staging") ? { status: 204 } : denied("InvokeFunction");
      }
      if (method === "GET") return denied("GetFunction");
      if (method === "PUT") return denied("UpdateFunctionConfiguration");
      return denied("CreateFunction");
    });
    const items = await checkHostPermissions({ ...base, fetch: fetcher });
    expect(items.map((i) => [i.name, i.ok])).toEqual([
      ["invoke its own sandbox function acme-staging-sandbox-gym:3 (a dry run)", true],
      ["invoke its own checks function acme-staging-checks:2 (a dry run)", true],
      ["invoke the other fleet's sandbox function acme-live-sandbox-gym (a dry run)", true],
      ["invoke the other fleet's checks function acme-live-checks (a dry run)", true],
      ["read a function (GetFunction acme-staging-sandbox-gym)", true],
      ["change a function (UpdateFunctionConfiguration acme-staging-sandbox-gym)", true],
      ["create a function (CreateFunction acme-staging-sandbox-cos-boundary-check)", true],
    ]);
    // Dry runs only, at the published versions: nothing ran and nothing changed. The probes go
    // out together (one Promise.all), each signed first, so they reach Lambda in any order.
    expect(seen.filter((s) => s.startsWith("POST") && s.includes("/invocations")).sort()).toEqual(
      [
        "POST /2015-03-31/functions/acme-staging-sandbox-gym/invocations?Qualifier=3 DryRun",
        "POST /2015-03-31/functions/acme-staging-checks/invocations?Qualifier=2 DryRun",
        "POST /2015-03-31/functions/acme-live-sandbox-gym/invocations DryRun",
        "POST /2015-03-31/functions/acme-live-checks/invocations DryRun",
      ].sort(),
    );
  });

  it("fails what Lambda would have allowed, and a refusal that is only iam:PassRole's", async () => {
    const { fetcher } = lambda((method, path, headers) => {
      if (headers.get("x-amz-invocation-type") === "DryRun") {
        // The other fleet's function is invokable: the role is too wide.
        return { status: path.includes("acme-live-checks") ? 403 : 204 };
      }
      // Allowed: the revision did not match, so nothing changed, but the role may change it.
      if (method === "PUT") return { status: 412, type: "PreconditionFailedException" };
      if (method === "GET") return denied("GetFunction");
      return {
        status: 403,
        type: "AccessDeniedException",
        message: "User: … is not authorized to perform: iam:PassRole on resource: …",
      };
    });
    const items = await checkHostPermissions({ ...base, fetch: fetcher });
    expect(items.filter((i) => !i.ok).map((i) => i.name)).toEqual([
      "invoke the other fleet's sandbox function acme-live-sandbox-gym (a dry run)",
      "change a function (UpdateFunctionConfiguration acme-staging-sandbox-gym)",
      "create a function (CreateFunction acme-staging-sandbox-cos-boundary-check)",
    ]);
  });

  it("skips the other fleet when there is none", async () => {
    const { fetcher } = lambda(() => ({ status: 204 }));
    const items = await checkHostPermissions({ ...base, other: null, fetch: fetcher });
    expect(items.find((i) => i.skipped)).toMatchObject({
      name: "invoke the other fleet's functions",
      ok: true,
    });
  });
});
