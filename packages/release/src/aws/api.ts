// Calling AWS's APIs for the deploy (stage 70 step 4), signed with `@composable-os/aws`: no SDK.
// SSM and ECR speak JSON 1.1 (one POST with an `x-amz-target`); Lambda is REST. Every call goes
// through the options' fetch, so the tests and the install test on a box in CI answer as AWS with
// a fake of their own (`endpoint` points every service at it).
import { type AwsCredentialProvider, awsFetch } from "@composable-os/aws";

export interface AwsApiOptions {
  region: string;
  credentials: AwsCredentialProvider;
  fetch?: typeof fetch;
  now?: () => Date;
  /**
   * Where a service is reached: `https://<service>.<region>.amazonaws.com` unless this says
   * otherwise (a fake AWS in the tests and the install test on a box in CI).
   */
  endpoint?: (service: string) => string;
}

/** An AWS API's refusal: its HTTP status and its error type (`ParameterNotFound`). */
export class AwsApiError extends Error {
  readonly status: number;
  readonly type: string;
  constructor(what: string, status: number, type: string, message: string) {
    super(`${what} failed: ${status} ${type}${message ? `: ${message}` : ""}`);
    this.name = "AwsApiError";
    this.status = status;
    this.type = type;
  }
}

export function endpointOf(options: AwsApiOptions, service: string): string {
  return options.endpoint?.(service) ?? `https://${service}.${options.region}.amazonaws.com`;
}

async function answer(what: string, response: Response): Promise<unknown> {
  const text = await response.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    // Not JSON: named below.
  }
  if (response.ok) return parsed;
  const body = (parsed ?? {}) as {
    __type?: unknown;
    Type?: unknown;
    message?: unknown;
    Message?: unknown;
  };
  const type = String(body.__type ?? body.Type ?? response.headers.get("x-amzn-errortype") ?? "")
    .replace(/^.*#/, "")
    .replace(/:.*$/, "");
  const message = String(body.message ?? body.Message ?? (parsed ? "" : text.slice(0, 200)));
  throw new AwsApiError(what, response.status, type, message);
}

/** One JSON 1.1 call: `target` is `AmazonSSM.GetParameter` and the like. */
export async function awsJson<T>(
  options: AwsApiOptions,
  service: string,
  target: string,
  body: unknown,
): Promise<T> {
  const response = await awsFetch(signing(options, service), {
    method: "POST",
    url: `${endpointOf(options, service)}/`,
    headers: { "content-type": "application/x-amz-json-1.1", "x-amz-target": target },
    body: JSON.stringify(body),
  });
  return (await answer(target, response)) as T;
}

/** One REST call with a JSON body (Lambda). */
export async function awsRest<T>(
  options: AwsApiOptions,
  service: string,
  method: string,
  path: string,
  body?: unknown,
): Promise<T> {
  const response = await awsFetch(signing(options, service), {
    method,
    url: `${endpointOf(options, service)}${path}`,
    headers: { "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return (await answer(`${service} ${method} ${path}`, response)) as T;
}

function signing(options: AwsApiOptions, service: string) {
  return {
    service,
    region: options.region,
    credentials: options.credentials,
    ...(options.fetch ? { fetch: options.fetch } : {}),
    ...(options.now ? { now: options.now } : {}),
  };
}

/** Waits `ms` (the tests pass 0). */
export const pause = (ms: number) =>
  ms > 0 ? new Promise<void>((resolve) => setTimeout(resolve, ms)) : Promise.resolve();

/** base64 of bytes, with Web APIs only (the package runs where Buffer does not). */
export function base64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}
