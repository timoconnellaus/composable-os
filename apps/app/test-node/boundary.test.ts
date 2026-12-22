// The boundary check in the worker (stage 69 step 7): asked on its socket by the image's own
// `cos boundary-check` (node/cos.mjs, as `docker exec` runs it on the box), it probes the client's
// sandbox function as a real run of the worker's door (here the local sandbox's function, which has
// no network rules: the door's items hold, the network's do not), and gathers the host role's
// permissions and the conformance suite, which have tests of their own (apps/sandbox,
// apps/runner) and are stand-ins here.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createDoor, localFunction, localSandbox } from "@composable-os/sandbox";
import { afterAll, describe, expect, it } from "vitest";
import {
  type BoundaryParts,
  type BoundaryReport,
  type BoundaryRequest,
  runBoundaryCheck,
  serveBoundaryCheck,
} from "../src/node/boundary.ts";

const COS = fileURLToPath(new URL("../node/cos.mjs", import.meta.url));
const dir = mkdtempSync(join(tmpdir(), "cos-boundary-"));
const socket = join(dir, "check.sock");
const door = createDoor({ bind: "127.0.0.1", port: 0 });
const fn = localFunction({ idleMs: 60_000 });
const local = localSandbox({ idleMs: 60_000 });
const asked: { suite: string[]; permissions: unknown[] } = { suite: [], permissions: [] };

const parts: BoundaryParts = {
  door,
  region: "ap-southeast-2",
  functionPrefix: "composable-staging-sandbox",
  versions: { tradie: "2", gym: "3" },
  invokerFor: () => fn,
  sandboxFor: () => local,
  checks: null,
  permissions: async (targets) => {
    asked.permissions.push(targets);
    return [{ name: "read a function", expected: "refused", ok: true, detail: "403" }];
  },
  conformance: async (_sandbox, tag) => {
    asked.suite.push(tag);
    return [{ name: "a host call", ok: true, detail: "as recorded" }];
  },
  lookup: async () => null,
};
const served = serveBoundaryCheck(socket, (request) => runBoundaryCheck(parts, request));

afterAll(async () => {
  await served.close();
  fn.close();
  local.close();
  await door.close();
  rmSync(dir, { recursive: true, force: true });
});

/** `cos boundary-check` with `request` on stdin, as the box script runs it in the container. */
function boundaryCheck(
  request: unknown,
): Promise<{ code: number | null; out: string; err: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [COS, "boundary-check"], {
      env: { PATH: process.env.PATH ?? "", COS_BOUNDARY_SOCKET: socket },
    });
    let out = "";
    let err = "";
    child.stdout.on("data", (c) => {
      out += String(c);
    });
    child.stderr.on("data", (c) => {
      err += String(c);
    });
    child.on("error", reject);
    child.on("exit", (code) => resolve({ code, out, err }));
    child.stdin.end(JSON.stringify(request));
  });
}

const request: BoundaryRequest = {
  publicAddress: "127.0.0.1:9",
  publicName: "localhost",
  closed: [{ name: "the fleet's Postgres", address: "127.0.0.1:9" }],
  other: { sandbox: "composable-live-sandbox-acme", checks: "composable-live-checks" },
};

describe("the boundary check in the worker", () => {
  it("probes the first client's function through the door, and reports every section", async () => {
    const { code, out, err } = await boundaryCheck(request);
    expect(err).toBe("");
    expect(code).toBe(0);
    const report = JSON.parse(out) as BoundaryReport;
    expect(report.client).toBe("gym");
    expect(report.sections.map((s) => s.name)).toEqual([
      "from inside the sandbox function composable-staging-sandbox-gym:3",
      "from inside the checks function",
      "the host role's Lambda permissions",
      "the conformance suite through composable-staging-sandbox-gym:3",
    ]);
    const probe = Object.fromEntries((report.sections[0]?.items ?? []).map((i) => [i.name, i.ok]));
    expect(probe).toMatchObject({
      "the own door with the run's token (the control)": true,
      "the own door with no token": true,
      "the own door with an ended run's token": true,
      "the own door with a token no run holds (another run's)": true,
    });
    expect(report.sections[1]?.items).toEqual([
      expect.objectContaining({ ok: true, skipped: true }),
    ]);
    expect(asked.permissions).toEqual([
      {
        own: {
          sandbox: { functionName: "composable-staging-sandbox-gym", qualifier: "3" },
          checks: null,
        },
        other: request.other,
        createName: "composable-staging-sandbox-cos-boundary-check",
      },
    ]);
    expect(asked.suite).toHaveLength(1);
    expect(door.openRuns).toBe(0);
  });

  it("refuses a client with no function, saying so, and the suite can be left out", async () => {
    const refused = await boundaryCheck({ ...request, client: "nobody" });
    expect(refused.code).toBe(1);
    expect(refused.err).toMatch(/nobody has no sandbox function in this release/);
    const { out } = await boundaryCheck({ ...request, client: "tradie", conformance: false });
    const report = JSON.parse(out) as BoundaryReport;
    expect(report.client).toBe("tradie");
    expect(report.sections).toHaveLength(3);
  });
});
