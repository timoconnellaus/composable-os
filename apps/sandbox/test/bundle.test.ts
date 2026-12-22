// The function's package (scripts/build.mjs): the bundled handler, run as Lambda runs it (a process
// with AWS_LAMBDA_FUNCTION_NAME, calling `handler`), answers an invocation through a door, a run
// in a process of its own (the bundle's run.mjs), and refuses to start outside Lambda.
import { execFileSync, spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { probeSandboxFunction } from "../src/host/boundary.ts";
import { createDoor } from "../src/host/door.ts";
import { PROTOCOL_VERSION } from "../src/protocol.ts";
import { code, Host } from "./code.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const index = fileURLToPath(new URL("../dist/function/index.mjs", import.meta.url));
const door = createDoor({ bind: "127.0.0.1", port: 0 });

beforeAll(() => {
  execFileSync(process.execPath, ["scripts/build.mjs"], { cwd: root });
});
afterAll(() => door.close());

/** Runs the bundle's handler once, in a process of its own, with `env`. */
function asLambda(
  invocation: unknown,
  env: Record<string, string>,
): Promise<{ code: number; out: string }> {
  const driver = `const { handler } = await import(${JSON.stringify(index)});
const answer = await handler(JSON.parse(process.argv[1]));
process.stdout.write("ANSWER " + JSON.stringify(answer) + "\\n");
process.exit(0);`;
  return new Promise((resolve) => {
    const child = spawn(
      process.execPath,
      ["--input-type=module", "-e", driver, JSON.stringify(invocation)],
      {
        env: { PATH: process.env.PATH ?? "", ...env },
      },
    );
    let out = "";
    child.stdout.on("data", (chunk) => {
      out += String(chunk);
    });
    child.stderr.on("data", (chunk) => {
      out += String(chunk);
    });
    child.on("exit", (exit) => resolve({ code: exit ?? 1, out }));
  });
}

describe("the function's package", () => {
  it("answers an invocation as Lambda would run it", async () => {
    const host = new Host();
    const url = await door.ready();
    const run = door.open({
      targets: [host],
      code: async () =>
        code(`  async run(request, host) { return host.call("ops", "call", [request.n]); }`),
      deadline: Date.now() + 30_000,
    });
    const { out } = await asLambda(
      {
        v: PROTOCOL_VERSION,
        key: "k",
        entrypoint: null,
        method: "run",
        args: [{ n: 7 }, { __cosTarget: 0 }],
        door: { url, token: run.token },
        limitMs: 10_000,
      },
      { AWS_LAMBDA_FUNCTION_NAME: "composable-test-sandbox-gym-a", AWS_SECRET_ACCESS_KEY: "x" },
    );
    run.close();
    const answer = JSON.parse(out.split("ANSWER ")[1] ?? "null");
    expect(answer).toEqual({ ok: true, value: { ok: true, value: "ops.call" }, cold: true });
    expect(host.seen).toEqual([["ops", "call", [7]]]);
    // The entry's own line, with the key and the time: never the code's.
    expect(out).toMatch(/"cos":"sandbox","key":"k","cold":true/);
  });

  it("runs the boundary probe in the function's own process, with the role's keys", async () => {
    const outcome = await probeSandboxFunction({
      door,
      invoker: {
        async invoke(invocation) {
          const { out } = await asLambda(invocation, {
            AWS_LAMBDA_FUNCTION_NAME: "composable-test-sandbox-gym-a",
            AWS_ACCESS_KEY_ID: "AKIDEXAMPLE",
            AWS_SECRET_ACCESS_KEY: "x",
          });
          return { ok: true, answer: JSON.parse(out.split("ANSWER ")[1] ?? "null"), report: null };
        },
      },
      targets: {
        publicAddress: "127.0.0.1:9",
        publicName: "localhost",
        aws: { region: "ap-southeast-2", name: "localhost", address: "127.0.0.1" },
        closed: [],
      },
    });
    if (!outcome.ok) throw new Error(outcome.reason);
    const items = Object.fromEntries(outcome.report.items.map((i) => [i.name, i]));
    expect(items["the own door with the run's token (the control)"]?.ok).toBe(true);
    expect(items["the own door with an ended run's token"]?.ok).toBe(true);
    // The keys were kept for the probe before the environment lost them: the call was tried.
    const aws = items["AWS with the function role's credentials (STS at 127.0.0.1)"];
    expect(aws?.detail).not.toMatch(/no credentials/);
  });

  it("refuses to start outside Lambda", async () => {
    const { code: exit, out } = await asLambda({}, {});
    expect(exit).not.toBe(0);
    expect(out).toMatch(/runs only in Lambda/);
  });
});
