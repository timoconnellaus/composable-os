// The OAuth 2.1 client `cos review` connects to a host's /mcp with (stage 105 step 4): the same
// flow any MCP client follows (ADR 0021): the host's metadata, dynamic client registration, the
// consent page in the person's browser with PKCE, the code exchanged for tokens, and refreshes.
// What it connects is an agent: every call over /mcp is the actor `mcp` (ADR 1332), so a reply is
// recorded as the agent's and a person's own tools (commentDone) are refused it.
//
// No Node here: the browser and the loopback listener are sign-in.ts's.
import type { HostAuth } from "./state.ts";

export const MCP_PATH = "/mcp";
/** What `cos review` asks for: reading and writing records, as the Feedback tools need. */
export const REVIEW_SCOPES = ["read", "write"];

export interface HostEndpoints {
  authorizationEndpoint: string;
  tokenEndpoint: string;
  registrationEndpoint: string;
  revocationEndpoint?: string;
  /** The /mcp address tokens are bound to (the host's MCP_RESOURCE). */
  resource: string;
}

async function json(response: Response, what: string): Promise<Record<string, unknown>> {
  const body = (await response.json().catch(() => null)) as Record<string, unknown> | null;
  if (!response.ok || !body) {
    const said = body?.error_description ?? body?.error;
    throw new Error(`${what}: ${said ? String(said) : `HTTP ${response.status}`}`);
  }
  return body;
}

const string = (value: unknown) => (typeof value === "string" && value ? value : undefined);

/** The host's OAuth endpoints and its /mcp resource, from its well-known metadata. */
export async function discover(host: string, fetcher: typeof fetch): Promise<HostEndpoints> {
  const metadata = await json(
    await fetcher(`${host}/.well-known/oauth-authorization-server`),
    `${host} has no OAuth metadata`,
  );
  const authorizationEndpoint = string(metadata.authorization_endpoint);
  const tokenEndpoint = string(metadata.token_endpoint);
  const registrationEndpoint = string(metadata.registration_endpoint);
  if (!authorizationEndpoint || !tokenEndpoint || !registrationEndpoint) {
    throw new Error(`${host}'s OAuth metadata lacks an endpoint cos review needs`);
  }
  // The resource the host binds tokens to: its protected resource metadata, else <host>/mcp.
  let resource = `${host}${MCP_PATH}`;
  try {
    const protectedResource = await fetcher(`${host}/.well-known/oauth-protected-resource`);
    if (protectedResource.ok) {
      const said = string(((await protectedResource.json()) as { resource?: unknown }).resource);
      if (said) resource = said;
    }
  } catch {
    // The default stands.
  }
  const revocationEndpoint = string(metadata.revocation_endpoint);
  return {
    authorizationEndpoint,
    tokenEndpoint,
    registrationEndpoint,
    ...(revocationEndpoint ? { revocationEndpoint } : {}),
    resource,
  };
}

/** Registers `cos review` as a public client with `redirectUri`; its client id. */
export async function register(
  endpoints: HostEndpoints,
  clientName: string,
  redirectUri: string,
  fetcher: typeof fetch,
): Promise<string> {
  const body = await json(
    await fetcher(endpoints.registrationEndpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        client_name: clientName,
        redirect_uris: [redirectUri],
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
      }),
    }),
    "The host refused to register cos review",
  );
  const clientId = string(body.client_id);
  if (!clientId) throw new Error("The host registered cos review without a client id");
  return clientId;
}

const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

/** A PKCE verifier and its S256 challenge, and a state value. */
export async function pkce(): Promise<{ verifier: string; challenge: string; state: string }> {
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = base64url(
    new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))),
  );
  return { verifier, challenge, state: base64url(crypto.getRandomValues(new Uint8Array(16))) };
}

/** The consent page's address, where the person signs in and allows cos review. */
export function authorizeUrl(
  endpoints: HostEndpoints,
  clientId: string,
  redirectUri: string,
  challenge: string,
  state: string,
): string {
  const url = new URL(endpoints.authorizationEndpoint);
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: redirectUri,
    scope: REVIEW_SCOPES.join(" "),
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
    resource: endpoints.resource,
  }).toString();
  return url.toString();
}

function authOf(
  body: Record<string, unknown>,
  base: Pick<HostAuth, "clientId" | "tokenEndpoint" | "revocationEndpoint" | "resource">,
  previousRefresh: string | null,
  now: number,
): HostAuth {
  const accessToken = string(body.access_token);
  if (!accessToken) throw new Error("The host answered without an access token");
  const expiresIn = typeof body.expires_in === "number" ? body.expires_in : 3600;
  return {
    ...base,
    accessToken,
    refreshToken: string(body.refresh_token) ?? previousRefresh,
    expiresAt: now + expiresIn * 1000,
  };
}

/** Exchanges the code the consent page handed back for tokens. */
export async function exchangeCode(
  endpoints: HostEndpoints,
  clientId: string,
  redirectUri: string,
  code: string,
  verifier: string,
  fetcher: typeof fetch,
  now = Date.now(),
): Promise<HostAuth> {
  const body = await json(
    await fetcher(endpoints.tokenEndpoint, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
        client_id: clientId,
        code_verifier: verifier,
        resource: endpoints.resource,
      }),
    }),
    "The host refused the sign-in",
  );
  return authOf(
    body,
    {
      clientId,
      tokenEndpoint: endpoints.tokenEndpoint,
      ...(endpoints.revocationEndpoint ? { revocationEndpoint: endpoints.revocationEndpoint } : {}),
      resource: endpoints.resource,
    },
    null,
    now,
  );
}

/** Thrown when the connection cannot be renewed: the person signs in again. */
export class SignInNeeded extends Error {}

/** New tokens for `auth` from its refresh token (the host may rotate it). */
export async function refresh(
  auth: HostAuth,
  fetcher: typeof fetch,
  now = Date.now(),
): Promise<HostAuth> {
  if (!auth.refreshToken) throw new SignInNeeded("The connection has ended");
  const response = await fetcher(auth.tokenEndpoint, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: auth.refreshToken,
      client_id: auth.clientId,
      resource: auth.resource,
    }),
  });
  // A refusal (400, 401) means the grant is gone: revoked in Settings, or expired.
  if (response.status === 400 || response.status === 401) {
    throw new SignInNeeded("The host ended the connection");
  }
  return authOf(
    await json(response, "The host refused to renew the connection"),
    auth,
    auth.refreshToken,
    now,
  );
}

/** Revokes the refresh token on the host, as far as it can; never throws. */
export async function revoke(auth: HostAuth, fetcher: typeof fetch): Promise<void> {
  if (!auth.revocationEndpoint || !auth.refreshToken) return;
  try {
    await fetcher(auth.revocationEndpoint, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        token: auth.refreshToken,
        token_type_hint: "refresh_token",
        client_id: auth.clientId,
      }),
    });
  } catch {
    // The local tokens go either way.
  }
}
