// Lambda's invoker (stage 69 step 3), against a fake Lambda: the signed request, the answer, the
// tail's numbers, a function error, and throttling retried then answered as rate_limited.
import { describe, expect, it } from "vitest";
import { createDoor } from "../src/host/door.ts";
import { functionSandbox } from "../src/host/function-sandbox.ts";
import { lambdaInvoker, parseReport } from "../src/host/lambda.ts";
import type { Entry } from "./code.ts";

const credentials = async () => ({ accessKeyId: "AKIDEXAMPLE", secretAccessKey: "secret" });
const TAIL =
  "START RequestId: 1\nEND RequestId: 1\nREPORT RequestId: 1\tDuration: 12.50 ms\tBilled Duration: 13 ms\tMemory Size: 1024 MB\tMax Memory Used: 88 MB\tInit Duration: 140.20 ms\t\n";

function fakeLambda(answers: Array<() => Response>) {
  const requests: { url: string; headers: Headers; body: unknown }[] = [];
  const fetcher = (async (url: string, init: RequestInit) => {
    requests.push({
      url,
      headers: new Headers(init.headers),
      body: JSON.parse(String(init.body)),
    });
    const next = answers.shift();
    if (!next) throw new Error("no answer left");
    return next();
  }) as unknown as typeof fetch;
  return { fetcher, requests };
}

describe("Lambda's invoker", () => {
  it("reads the numbers of the tail", () => {
    expect(parseReport(TAIL, false)).toEqual({
      cold: true,
      initMs: 140.2,
      durationMs: 12.5,
      memoryMb: 88,
    });
    expect(parseReport("no report", false)).toBeNull();
  });

  it("invokes the client's own function, signed, and keeps only the tail's numbers", async () => {
    const lambda = fakeLambda([
      () =>
        new Response(JSON.stringify({ ok: true, value: 42, cold: false }), {
          headers: { "x-amz-log-result": Buffer.from(TAIL).toString("base64") },
        }),
    ]);
    const door = createDoor({ bind: "127.0.0.1", port: 0 });
    const sandbox = functionSandbox({
      door,
      invoker: null,
      invokerFor: (client) =>
        lambdaInvoker({
          region: "ap-southeast-2",
          functionName: `composable-staging-sandbox-${client}`,
          qualifier: "7",
          credentials,
          fetch: lambda.fetcher,
        }),
    });
    const reports: unknown[] = [];
    const entry = sandbox
      .forClient?.("gym-a")
      ?.get("k", () => ({ compatibilityDate: "", mainModule: "a.js", modules: {} }))
      .getEntrypoint(undefined, {
        limits: { cpuMs: 30_000 },
        report: (r) => reports.push(r),
      }) as Entry;
    expect(await entry.run?.({ tool: "t" })).toBe(42);
    const [request] = lambda.requests;
    expect(request?.url).toBe(
      "https://lambda.ap-southeast-2.amazonaws.com/2015-03-31/functions/composable-staging-sandbox-gym-a/invocations?Qualifier=7",
    );
    expect(request?.headers.get("authorization")).toMatch(
      /^AWS4-HMAC-SHA256 .*\/lambda\/aws4_request/,
    );
    expect(request?.headers.get("x-amz-log-type")).toBe("Tail");
    expect(request?.body).toMatchObject({ v: 1, key: "k", method: "run", limitMs: 30_000 });
    expect(reports).toEqual([{ cold: true, initMs: 140.2, durationMs: 12.5, memoryMb: 88 }]);
    // The host itself runs no code on a host of many clients.
    const own = sandbox.get("k", () => ({
      compatibilityDate: "",
      mainModule: "a.js",
      modules: {},
    }));
    await expect((own.getEntrypoint() as Entry).run?.()).rejects.toThrow(/only for a client/);
    await door.close();
  });

  it("a function error is a crash, its text not kept; throttling is retried, then rate_limited", async () => {
    const lambda = fakeLambda([
      () =>
        new Response(
          JSON.stringify({ errorType: "Runtime.OutOfMemory", errorMessage: "a record's words" }),
          {
            headers: { "x-amz-function-error": "Unhandled" },
          },
        ),
      ...Array.from(
        { length: 3 },
        () => () =>
          new Response(JSON.stringify({ __type: "TooManyRequestsException" }), { status: 429 }),
      ),
    ]);
    const door = createDoor({ bind: "127.0.0.1", port: 0 });
    const invoker = lambdaInvoker({
      region: "ap-southeast-2",
      functionName: "f",
      credentials,
      fetch: lambda.fetcher,
    });
    const sandbox = functionSandbox({
      door,
      invoker,
      invokerFor: () => invoker,
      throttleRetriesMs: [1, 1],
    });
    const entry = () =>
      sandbox
        .load({ compatibilityDate: "", mainModule: "a.js", modules: {} })
        .getEntrypoint() as Entry;
    const crash = entry().run?.();
    await expect(crash).rejects.toThrow("The sandbox function failed (Runtime.OutOfMemory)");
    await expect(entry().run?.()).rejects.toMatchObject({ code: "rate_limited" });
    expect(lambda.requests.length).toBe(4);
    await door.close();
  });
});
