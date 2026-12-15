// The checks image as a Lambda function (stage 69 step 8, ADR 1310 decision 26): the runtime
// interface client, the image's command (bundled to bundle/lambda.mjs). Lambda starts it with
// AWS_LAMBDA_RUNTIME_API, the address of the Runtime API in the execution environment; it asks
// for the invocation, runs it (function.ts) and posts the answer. Three requests of Lambda's
// documented Runtime API, written here rather than taken from the `aws-lambda-ric` package, which
// needs a native build in the image.
//
// One invocation, then the process exits, so an execution environment never serves a second check
// run: Lambda starts the next run's in a new process (a cold start). Before the run, everything a
// run may write is emptied (the temporary folder, the function's only writable place), so even a
// reused environment shows a run nothing of the one before.
import { readdirSync, rmSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { credentialsFromEnv } from "@composable-os/aws";
import { handleCheckRun } from "./function.ts";

const API = process.env.AWS_LAMBDA_RUNTIME_API;
// The role's keys, for the boundary probe alone (stage 69 step 7), which tries them against AWS
// and must fail; a check run's job is given none of the environment (supervise.ts).
const roleKeys = credentialsFromEnv(process.env);
const BASE = "/2018-06-01/runtime";

/** One request to the Runtime API; no timeout (`next` waits for the invocation). */
function runtime(
  method: "GET" | "POST",
  path: string,
  body?: unknown,
  headers: Record<string, string> = {},
): Promise<{
  status: number;
  headers: Record<string, string | string[] | undefined>;
  text: string;
}> {
  return new Promise((resolve, reject) => {
    const [host, port] = String(API).split(":");
    const sent = body === undefined ? undefined : JSON.stringify(body);
    const req = request(
      {
        host,
        port: Number(port ?? 80),
        method,
        path: `${BASE}${path}`,
        headers: {
          ...headers,
          ...(sent
            ? { "content-type": "application/json", "content-length": Buffer.byteLength(sent) }
            : {}),
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () =>
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            text: Buffer.concat(chunks).toString("utf8"),
          }),
        );
        res.on("error", reject);
      },
    );
    req.on("error", reject);
    req.end(sent);
  });
}

/** Empties the temporary folder: whatever a run before left there is gone. */
function emptyTemporary(): void {
  const tmp = tmpdir();
  for (const entry of readdirSync(tmp)) rmSync(join(tmp, entry), { recursive: true, force: true });
}

async function main(): Promise<void> {
  if (!API)
    throw new Error("AWS_LAMBDA_RUNTIME_API is not set: this is the checks function's entry");
  const next = await runtime("GET", "/invocation/next");
  const id = String(next.headers["lambda-runtime-aws-request-id"] ?? "");
  if (!id) throw new Error(`The Runtime API gave no invocation (${next.status})`);
  try {
    emptyTemporary();
    let event: unknown = null;
    try {
      event = JSON.parse(next.text);
    } catch {
      // Refused below, as not a checks invocation.
    }
    const result = await handleCheckRun(event, { probeCredentials: roleKeys });
    // The log holds the outcome and the time, never a file's text or the token.
    console.log(
      `checks: ${result.ok ? "answered" : `not answered: ${result.message}`} in ${result.ms} ms`,
    );
    await runtime("POST", `/invocation/${encodeURIComponent(id)}/response`, result);
  } catch (error) {
    await runtime(
      "POST",
      `/invocation/${encodeURIComponent(id)}/error`,
      { errorType: "ChecksFailed", errorMessage: (error as Error).message },
      { "lambda-runtime-function-error-type": "ChecksFailed" },
    );
  } finally {
    emptyTemporary();
  }
}

main().then(
  () => process.exit(0),
  async (error: unknown) => {
    console.error(`checks: the function did not start: ${(error as Error).message}`);
    await runtime("POST", "/init/error", {
      errorType: "ChecksInit",
      errorMessage: (error as Error).message,
    }).catch(() => undefined);
    process.exit(1);
  },
);
