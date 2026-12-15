// Lambda's Invoke (stage 69 step 3): the deployment's invoker of a client's sandbox function,
// signed with the box's role (`@composable-os/aws`, no SDK). RequestResponse, with the log's tail,
// from which only numbers are kept (cold or warm, the start, the time, peak memory): a crash can
// quote record content (ADR 0320), so the text is never stored.
import { type AwsCredentialProvider, awsFetch } from "@composable-os/aws";
import type { SandboxReport } from "@composable-os/db/sandbox";
import type { Answer, Invocation, ProbeInvocation } from "../protocol.ts";
import type { InvokeResult, Invoker } from "./invoker.ts";

export interface LambdaInvokerOptions {
  region: string;
  /** The client's sandbox function. */
  functionName: string;
  /** The version (or alias) to invoke, which the deploy publishes; unset, $LATEST. */
  qualifier?: string;
  credentials: AwsCredentialProvider;
  fetch?: typeof fetch;
}

/** The numbers of a Lambda REPORT line; null when there is none. */
export function parseReport(tail: string, answerCold: boolean): SandboxReport | null {
  const line = tail.split("\n").find((l) => l.startsWith("REPORT "));
  if (!line) return null;
  const number = (label: string) => {
    const match = new RegExp(`${label}: ([0-9.]+)`).exec(line);
    return match?.[1] ? Number(match[1]) : null;
  };
  const initMs = number("Init Duration");
  return {
    cold: answerCold || initMs !== null,
    initMs,
    durationMs: number("Duration"),
    memoryMb: number("Max Memory Used"),
  };
}

function isAnswer(value: unknown): value is Answer {
  return typeof value === "object" && value !== null && typeof (value as Answer).ok === "boolean";
}

export function lambdaInvoker(options: LambdaInvokerOptions): Invoker {
  const qualifier = options.qualifier ? `?Qualifier=${encodeURIComponent(options.qualifier)}` : "";
  const url = `https://lambda.${options.region}.amazonaws.com/2015-03-31/functions/${encodeURIComponent(options.functionName)}/invocations${qualifier}`;
  return {
    async invoke(invocation: Invocation | ProbeInvocation): Promise<InvokeResult> {
      let response: Response;
      try {
        response = await awsFetch(
          {
            service: "lambda",
            region: options.region,
            credentials: options.credentials,
            ...(options.fetch ? { fetch: options.fetch } : {}),
          },
          {
            method: "POST",
            url,
            headers: {
              "content-type": "application/json",
              "x-amz-invocation-type": "RequestResponse",
              "x-amz-log-type": "Tail",
            },
            body: JSON.stringify(invocation),
          },
        );
      } catch (error) {
        return {
          ok: false,
          failure: "crashed",
          message: `The sandbox function could not be invoked: ${error instanceof Error ? error.message : String(error)}`,
          report: null,
        };
      }
      const text = await response.text();
      let body: unknown = null;
      try {
        body = text ? JSON.parse(text) : null;
      } catch {
        // Said below.
      }
      const tailHeader = response.headers.get("x-amz-log-result");
      const tail = tailHeader ? Buffer.from(tailHeader, "base64").toString("utf8") : "";
      const answerCold = isAnswer(body) ? body.cold : false;
      const report = parseReport(tail, answerCold);
      const type = String(
        (body as { __type?: unknown; Type?: unknown } | null)?.__type ??
          response.headers.get("x-amzn-errortype") ??
          "",
      );
      if (response.status === 429 || type.includes("TooManyRequests")) {
        return { ok: false, failure: "throttled", message: type || "429", report };
      }
      if (!response.ok) {
        return {
          ok: false,
          failure: "crashed",
          message: `Lambda answered ${response.status} ${type}`.trim(),
          report,
        };
      }
      const functionError = response.headers.get("x-amz-function-error");
      if (functionError || !isAnswer(body)) {
        // The function's own failure (out of memory, its timeout, an answer too large): its
        // message names the kind, never the code's text, which stays in the function's log.
        const kind = String((body as { errorType?: unknown } | null)?.errorType ?? functionError);
        return {
          ok: false,
          failure: "crashed",
          message: `The sandbox function failed (${kind || "no answer"})`,
          report,
        };
      }
      return { ok: true, answer: body, report };
    },
  };
}
