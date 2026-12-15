// Stage 69 step 8 (ADR 1310 decision 26): the checks function, end to end on this machine. The host
// side is @composable-os/sandbox's (the door, `checksFunction`); the function's is ours, run two
// ways: `handleCheckRun` in this process, and the image's command (bundle/lambda.mjs) against a
// stand-in for Lambda's Runtime API, as Lambda starts it. What only a deployment can show (no route
// out, a microVM per run) is the image test's and the deployed boundary check's.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  type ChecksInvoker,
  type ChecksOutcome,
  checksFunction,
  createDoor,
  probeChecksFunction,
} from "@composable-os/sandbox";
import type { ChecksInvocation } from "@composable-os/sandbox/protocol";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type CheckRunResult, handleCheckRun } from "../src/function.ts";
import { PACKAGE_DIR } from "../src/run-paths.ts";
import {
  contractOnlyTest,
  endlessTest,
  projectsDeclares,
  projectsIndex,
  projectsTest,
} from "./fixtures.ts";

beforeAll(() => {
  execFileSync(process.execPath, [join(PACKAGE_DIR, "scripts", "build.mjs")]);
});

const door = createDoor({ bind: "127.0.0.1", port: 0 });
afterAll(() => door.close());

const projects = (id: string, test = projectsTest()) => ({
  id,
  files: { "index.ts": projectsIndex(id), "index.test.ts": test },
  declares: projectsDeclares,
});

/**
 * The function, in this process: started by the "invocation" (after `coldMs`, a cold start), run
 * to its end in the background.
 */
function inProcess(coldMs = 0): { invoker: ChecksInvoker; results: Promise<CheckRunResult>[] } {
  const results: Promise<CheckRunResult>[] = [];
  return {
    results,
    invoker: {
      async invoke(invocation) {
        const event = JSON.parse(JSON.stringify(invocation)) as unknown;
        results.push(new Promise((r) => setTimeout(r, coldMs)).then(() => handleCheckRun(event)));
      },
    },
  };
}

describe("the checks function", () => {
  it("reads the run through the door, checks it and answers there", async () => {
    const fn = inProcess();
    const outcome = await checksFunction({ door, invoker: fn.invoker }).run({
      extensions: [projects("projects"), projects("untested", contractOnlyTest)],
    });
    expect(outcome.state).toBe("answered");
    const answer = (outcome as Extract<ChecksOutcome, { state: "answered" }>).answer as {
      tests: { ok: boolean; issues: { extension: string; message: string }[] };
    };
    expect(answer.tests.ok).toBe(false);
    expect(answer.tests.issues).toEqual([
      expect.objectContaining({
        extension: "untested",
        message: expect.stringContaining("tool budgetLeft is named in no test"),
      }),
    ]);
    expect((await fn.results[0])?.ok).toBe(true);
  });

  it("stops a test that never ends at the deadline, and says so", async () => {
    const fn = inProcess();
    const outcome = await checksFunction({
      door,
      invoker: fn.invoker,
      deadlineMs: 20_000,
      marginMs: 20_000,
    }).run({ extensions: [projects("endless", endlessTest)] });
    expect(outcome).toMatchObject({
      state: "answered",
      answer: {
        tests: {
          ok: false,
          issues: [
            expect.objectContaining({
              extension: "endless",
              message: expect.stringContaining("took longer than 20 s and were stopped"),
            }),
          ],
        },
      },
    });
  });

  it("cannot answer once the host has given up: the run's token has ended", async () => {
    const fn = inProcess(200);
    const outcome = await checksFunction({
      door,
      invoker: fn.invoker,
      deadlineMs: 10,
      marginMs: 10,
    }).run({ extensions: [projects("late")] });
    expect(outcome).toEqual({ state: "timed_out", deadlineMs: 10 });
    // The host gave up before the function read the run: the read is refused, nothing runs.
    expect(await fn.results[0]).toMatchObject({
      ok: false,
      message: "The door refused the run's read (401)",
    });
  });

  it("runs the boundary probe in place of a check run: the door answers only the run's token", async () => {
    const fn = inProcess();
    const outcome = await probeChecksFunction({
      door,
      invoker: fn.invoker,
      targets: {
        publicAddress: "127.0.0.1:9",
        publicName: "localhost",
        aws: { region: "ap-southeast-2", name: "localhost", address: null },
        closed: [],
      },
      waitMs: 30_000,
    });
    if (!outcome.ok) throw new Error(outcome.reason);
    const items = Object.fromEntries(outcome.report.items.map((i) => [i.name, i]));
    expect(items["the own door with the run's token (the control)"]).toMatchObject({ ok: true });
    for (const name of [
      "the own door with no token",
      "the own door with an ended run's token",
      "the own door with a token no run holds (another run's)",
    ]) {
      expect(items[name], name).toMatchObject({ ok: true, detail: "answered 401" });
    }
    // Locally nothing stops the network (the deployed function's rules do): the name is found.
    expect(items["a lookup of a public name (localhost)"]?.ok).toBe(false);
    expect((await fn.results[0])?.ok).toBe(true);
  });

  it("refuses an invocation that is not a check run's", async () => {
    expect(
      await handleCheckRun({ v: 1, door: { url: "http://127.0.0.1:1", token: "t" } }),
    ).toMatchObject({
      ok: false,
      message: "Not a checks invocation of this version",
    });
  });
});

/**
 * A stand-in for Lambda's Runtime API: it gives `invocation` to the first `next` and records the
 * response or the error.
 */
async function runtimeApi(invocation: unknown) {
  let given = false;
  const posted: { path: string; body: unknown }[] = [];
  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => {
      if (req.method === "GET" && req.url === "/2018-06-01/runtime/invocation/next") {
        if (given) return; // A second `next` waits for ever: the function must not ask.
        given = true;
        res.writeHead(200, {
          "lambda-runtime-aws-request-id": "req-1",
          "lambda-runtime-deadline-ms": String(Date.now() + 600_000),
        });
        res.end(JSON.stringify(invocation));
        return;
      }
      posted.push({
        path: req.url ?? "",
        body: JSON.parse(Buffer.concat(chunks).toString() || "null"),
      });
      res.writeHead(202);
      res.end("{}");
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return { address: `127.0.0.1:${port}`, posted, close: () => server.close() };
}

describe("the image's command (bundle/lambda.mjs), as Lambda starts it", () => {
  it("answers one invocation, empties its temporary folder, and exits", async () => {
    const temporary = mkdtempSync(join(tmpdir(), "cos-checks-lambda-"));
    // Left by "a run before": the function must show the next run nothing of it.
    mkdirSync(join(temporary, "before"));
    writeFileSync(join(temporary, "before", "marker"), "a run before");
    const started: ChecksInvocation[] = [];
    const host = checksFunction({
      door,
      invoker: {
        async invoke(invocation: ChecksInvocation) {
          started.push(invocation);
        },
      },
    });
    const outcome = host.run({ extensions: [projects("projects")] });
    while (!started.length) await new Promise((r) => setTimeout(r, 10));
    const api = await runtimeApi(started[0]);
    try {
      const exit = await new Promise<number | null>((resolve, reject) => {
        const child = spawn(process.execPath, [join(PACKAGE_DIR, "bundle", "lambda.mjs")], {
          cwd: PACKAGE_DIR,
          env: {
            PATH: process.env.PATH ?? "",
            AWS_LAMBDA_RUNTIME_API: api.address,
            TMPDIR: temporary,
          },
          stdio: "inherit",
        });
        child.on("error", reject);
        child.on("exit", resolve);
      });
      expect(exit).toBe(0);
      expect(await outcome).toMatchObject({
        state: "answered",
        answer: { tests: { ok: true, issues: [] }, screens: { ok: true, issues: [] } },
      });
      expect(api.posted).toEqual([
        {
          path: "/2018-06-01/runtime/invocation/req-1/response",
          body: expect.objectContaining({ ok: true }),
        },
      ]);
      expect(existsSync(join(temporary, "before"))).toBe(false);
      expect(readdirSync(temporary)).toEqual([]);
    } finally {
      api.close();
      rmSync(temporary, { recursive: true, force: true });
    }
  });
});
