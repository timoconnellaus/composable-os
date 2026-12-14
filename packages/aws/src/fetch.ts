// One signed call to an AWS service's HTTPS API (stage 71): the keys from a provider, the request
// signed with SigV4, sent through the given fetch (tests fake AWS there).

import type { AwsCredentialProvider } from "./credentials.ts";
import { signRequest } from "./sigv4.ts";

export interface AwsFetchOptions {
  /** The signing name (`ses`, …). */
  service: string;
  region: string;
  credentials: AwsCredentialProvider;
  fetch?: typeof fetch;
  /** The signing time (tests fix it). */
  now?: () => Date;
}

export interface AwsRequest {
  method: string;
  url: string;
  headers?: Record<string, string>;
  /** A JSON body is sent as text, exactly as signed. */
  body?: string;
}

/** Signs and sends one request. Throws what the credentials provider or fetch throws. */
export async function awsFetch(options: AwsFetchOptions, request: AwsRequest): Promise<Response> {
  const credentials = await options.credentials();
  const signed = await signRequest({
    method: request.method,
    url: request.url,
    headers: request.headers ?? {},
    body: request.body ?? "",
    service: options.service,
    region: options.region,
    credentials,
    now: options.now?.() ?? new Date(),
  });
  // `host` is the URL's own; a fetch refuses to be given it.
  const { host: _host, ...headers } = signed;
  return (options.fetch ?? fetch)(request.url, {
    method: request.method,
    headers,
    ...(request.body !== undefined ? { body: request.body } : {}),
  });
}
