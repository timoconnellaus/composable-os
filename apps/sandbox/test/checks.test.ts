// The checks function from the host (stage 69 step 8): a check run is read and answered through the
// door, once each, with a token for that run alone; past the deadline and its margin the run is
// given up and its token ended; and Lambda is invoked as an event, signed, with nothing but the
// door, the token and the deadline. The function's side is apps/checks (test/function.test.ts).
import { afterAll, describe, expect, it } from "vitest";
import { type ChecksInvoker, checksFunction, lambdaChecksInvoker } from "../src/host/checks.ts";
import { createDoor } from "../src/host/door.ts";
import { type ChecksInvocation, DOOR_CHECKS_PATH, isChecksInvocation } from "../src/protocol.ts";

const door = createDoor({ bind: "127.0.0.1", port: 0 });
afterAll(() => door.close());

const INPUT = { extensions: [{ id: "projects", files: { "index.ts": "" } }] };
const ANSWER = { tests: { ok: true, issues: [] }, screens: { ok: true, issues: [] }, ms: 5 };

const read = (invocation: ChecksInvocation, token = invocation.door.token) =>
  fetch(`${invocation.door.url}${DOOR_CHECKS_PATH}`, {
    headers: { authorization: `Bearer ${token}` },
  });
const post = (invocation: ChecksInvocation, body: unknown, token = invocation.door.token) =>
  fetch(`${invocation.door.url}${DOOR_CHECKS_PATH}`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });

/** A stand-in for the function: what it does with the invocation, run once it is "started". */
function fn(behaviour: (invocation: ChecksInvocation) => Promise<void>): {
  invoker: ChecksInvoker;
  seen: ChecksInvocation[];
  /** The stand-in's work, to its end (it may go on after the run has its answer). */
  done: Promise<void>[];
} {
  const seen: ChecksInvocation[] = [];
  const done: Promise<void>[] = [];
  return {
    seen,
    done,
    invoker: {
      async invoke(invocation) {
        seen.push(invocation);
        done.push(behaviour(invocation));
      },
    },
  };
}

describe("the checks function, from the host", () => {
  it("is sent the door and a token alone; reads the run once and answers once", async () => {
    const steps: unknown[] = [];
    const { invoker, seen, done } = fn(async (invocation) => {
      const input = await read(invocation);
      steps.push(await input.json());
      steps.push((await read(invocation)).status);
      steps.push((await post(invocation, ANSWER)).status);
    });
    const outcome = await checksFunction({ door, invoker }).run(INPUT);
    expect(outcome).toEqual({ state: "answered", answer: ANSWER });
    await Promise.all(done);
    expect(steps).toEqual([INPUT, 404, 200]);
    expect(seen).toHaveLength(1);
    expect(isChecksInvocation(seen[0])).toBe(true);
    expect(Object.keys(seen[0] ?? {}).sort()).toEqual(["checks", "deadlineMs", "door", "v"]);
    expect(door.openRuns).toBe(0);
  });

  it("refuses an answer once the run has answered, an ended run's token and another run's", async () => {
    const late: number[] = [];
    let first: ChecksInvocation | null = null;
    const one = fn(async (invocation) => {
      first = invocation;
      await post(invocation, ANSWER);
    });
    await checksFunction({ door, invoker: one.invoker }).run(INPUT);
    const ended = first as unknown as ChecksInvocation;
    late.push((await post(ended, ANSWER)).status, (await read(ended)).status);
    const two = fn(async (invocation) => {
      // The first run's token on the second run's door: refused; then its own answer.
      late.push((await read(invocation, ended.door.token)).status);
      late.push((await fetch(`${invocation.door.url}${DOOR_CHECKS_PATH}`)).status);
      await post(invocation, ANSWER);
    });
    await checksFunction({ door, invoker: two.invoker }).run(INPUT);
    expect(late).toEqual([401, 401, 401, 401]);
  });

  it("gives up at the deadline and its margin, and the run can post nothing after", async () => {
    let held: ChecksInvocation | null = null;
    const { invoker } = fn(async (invocation) => {
      held = invocation;
    });
    const outcome = await checksFunction({ door, invoker, deadlineMs: 50, marginMs: 50 }).run(
      INPUT,
    );
    expect(outcome).toEqual({ state: "timed_out", deadlineMs: 50 });
    expect((await post(held as unknown as ChecksInvocation, ANSWER)).status).toBe(401);
  });

  it("says when the function cannot be started, and when the caller gives up", async () => {
    const failing: ChecksInvoker = {
      invoke: async () => {
        throw new Error("Lambda answered 403 AccessDeniedException");
      },
    };
    expect(await checksFunction({ door, invoker: failing }).run(INPUT)).toEqual({
      state: "failed",
      reason: "The checks function could not be started: Lambda answered 403 AccessDeniedException",
    });
    const cancel = new AbortController();
    const { invoker } = fn(async () => {
      cancel.abort();
    });
    expect(await checksFunction({ door, invoker }).run(INPUT, { signal: cancel.signal })).toEqual({
      state: "failed",
      reason: "The check run was cancelled",
    });
    expect(door.openRuns).toBe(0);
  });

  it("invokes Lambda's function as an event, signed, at the published version", async () => {
    const requests: { url: string; headers: Headers; body: unknown }[] = [];
    const answers = [
      new Response(null, { status: 202 }),
      new Response(JSON.stringify({ Message: "Function not found" }), {
        status: 404,
        headers: { "x-amzn-errortype": "ResourceNotFoundException" },
      }),
    ];
    const invoker = lambdaChecksInvoker({
      region: "ap-southeast-2",
      functionName: "cos-staging-checks",
      qualifier: "7",
      credentials: async () => ({ accessKeyId: "AKIDEXAMPLE", secretAccessKey: "secret" }),
      fetch: (async (url: string, init: RequestInit) => {
        requests.push({
          url,
          headers: new Headers(init.headers),
          body: JSON.parse(String(init.body)),
        });
        return answers.shift() as Response;
      }) as unknown as typeof fetch,
    });
    const invocation: ChecksInvocation = {
      v: 1,
      checks: true,
      door: { url: "http://10.0.0.5:9101", token: "t" },
      deadlineMs: 300_000,
    };
    await invoker.invoke(invocation);
    expect(requests[0]?.url).toBe(
      "https://lambda.ap-southeast-2.amazonaws.com/2015-03-31/functions/cos-staging-checks/invocations?Qualifier=7",
    );
    expect(requests[0]?.headers.get("x-amz-invocation-type")).toBe("Event");
    expect(requests[0]?.headers.get("authorization")).toMatch(/^AWS4-HMAC-SHA256 /);
    expect(requests[0]?.body).toEqual(invocation);
    await expect(invoker.invoke(invocation)).rejects.toThrow(
      "Lambda answered 404 ResourceNotFoundException Function not found",
    );
  });
});
