// The builder's checks from the host (stage 69 step 8, ADR 1310 decision 26): a check run is one
// invocation of the fleet's checks function (apps/checks, built from the checks image), which
// reads the run's extensions through this process's door and posts its answer there. The host
// sends the function nothing but the door's address, the run's token and the deadline.
//
// The run waits for the answer, or for the deadline and a margin (a cold start, the post). Past
// that, or when the caller gives up (the builder's turn ended), the token is ended: the run can
// post nothing more, and the function's own timeout stops it, since an invocation cannot be
// stopped from outside. The answer is passed on as it came: the runner reads it strictly.
import { type AwsCredentialProvider, awsFetch } from "@composable-os/aws";
import { CHECKS_PROTOCOL_VERSION, type ChecksInvocation } from "../protocol.ts";
import type { Door } from "./door.ts";

/** How long the checks may take in the function (ADR 1092's five minutes). */
export const CHECKS_DEADLINE_MS = 5 * 60_000;

/** What the host allows above the deadline: the function's cold start and its answer's post. */
export const CHECKS_MARGIN_MS = 60_000;

/** Starts one check run's function; resolves once it is started, rejects when it cannot be. */
export interface ChecksInvoker {
  invoke(invocation: ChecksInvocation): Promise<void>;
}

/** How a check run ended, from the host's side. */
export type ChecksOutcome =
  | { state: "answered"; answer: unknown }
  /** No answer by the deadline and the margin: the run was given up and its token ended. */
  | { state: "timed_out"; deadlineMs: number }
  /** The function could not be started, or the caller gave up. */
  | { state: "failed"; reason: string };

/** The checks function, as the runner reaches it (bound as CHECKS). */
export interface ChecksPort {
  /** One check run of `input` (`{ extensions }`): the function reads it through the door. */
  run(input: unknown, options?: { signal?: AbortSignal }): Promise<ChecksOutcome>;
}

export interface ChecksFunctionOptions {
  door: Door;
  invoker: ChecksInvoker;
  deadlineMs?: number;
  marginMs?: number;
}

export function checksFunction(options: ChecksFunctionOptions): ChecksPort {
  const deadlineMs = options.deadlineMs ?? CHECKS_DEADLINE_MS;
  const marginMs = options.marginMs ?? CHECKS_MARGIN_MS;
  return {
    async run(input, { signal } = {}) {
      if (signal?.aborted) return { state: "failed", reason: "The check run was cancelled" };
      const url = await options.door.ready();
      let settle: (outcome: ChecksOutcome) => void = () => {};
      const outcome = new Promise<ChecksOutcome>((resolve) => {
        settle = resolve;
      });
      const opened = options.door.open({
        targets: [],
        deadline: Date.now() + deadlineMs + marginMs,
        checks: {
          input: async () => input,
          answer: (value) => settle({ state: "answered", answer: value }),
        },
      });
      const timer = setTimeout(
        () => settle({ state: "timed_out", deadlineMs }),
        deadlineMs + marginMs,
      );
      const onAbort = () => settle({ state: "failed", reason: "The check run was cancelled" });
      signal?.addEventListener("abort", onAbort, { once: true });
      try {
        options.invoker
          .invoke({
            v: CHECKS_PROTOCOL_VERSION,
            checks: true,
            door: { url, token: opened.token },
            deadlineMs,
          })
          .catch((error: unknown) =>
            settle({
              state: "failed",
              reason: `The checks function could not be started: ${error instanceof Error ? error.message : String(error)}`,
            }),
          );
        return await outcome;
      } finally {
        clearTimeout(timer);
        signal?.removeEventListener("abort", onAbort);
        opened.close();
      }
    },
  };
}

export interface LambdaChecksInvokerOptions {
  region: string;
  /** The fleet's checks function. */
  functionName: string;
  /** The version the deploy published; unset, $LATEST. */
  qualifier?: string;
  credentials: AwsCredentialProvider;
  fetch?: typeof fetch;
}

/**
 * Lambda's Invoke of the checks function, as an event: Lambda answers 202 once it has the
 * invocation, and the run's answer comes through the door. The host holds no connection to Lambda
 * for the run's minutes.
 */
export function lambdaChecksInvoker(options: LambdaChecksInvokerOptions): ChecksInvoker {
  const qualifier = options.qualifier ? `?Qualifier=${encodeURIComponent(options.qualifier)}` : "";
  const url = `https://lambda.${options.region}.amazonaws.com/2015-03-31/functions/${encodeURIComponent(options.functionName)}/invocations${qualifier}`;
  return {
    async invoke(invocation) {
      const response = await awsFetch(
        {
          service: "lambda",
          region: options.region,
          credentials: options.credentials,
          ...(options.fetch ? { fetch: options.fetch } : {}),
        },
        {
          method: "POST",
          url,
          headers: { "content-type": "application/json", "x-amz-invocation-type": "Event" },
          body: JSON.stringify(invocation),
        },
      );
      const text = await response.text().catch(() => "");
      if (response.status === 202) return;
      const type = response.headers.get("x-amzn-errortype") ?? "";
      let message = "";
      try {
        message = String(
          (JSON.parse(text) as { Message?: unknown; message?: unknown }).Message ?? "",
        );
      } catch {
        // Said by the status alone.
      }
      throw new Error(`Lambda answered ${response.status} ${type} ${message.slice(0, 300)}`.trim());
    },
  };
}
