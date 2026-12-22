// cos-app's front door for MCP (ADR 0021, ADR 0032). `workers-oauth-provider` serves OAuth 2.1
// (metadata, dynamic client registration, token, revocation) and checks Bearer tokens on /mcp;
// /oauth/consent is our authorization page; everything else goes to TanStack Start.
//
// The library's store is `core_oauth_kv` in the client's own schema (stage 68 step 4): it is handed
// an environment whose OAUTH_KV is `oauthStore(env.DB)` (`withStore`), not a KV namespace.
//
// /mcp is the MCP SDK's own stateless Streamable HTTP handler (`createMcpHandler` from
// `@modelcontextprotocol/server`; stage 72 step 5, in place of the Agents SDK's wrapper of it),
// with an MCP SDK v2 server built per request. It runs the same on Node as on Workers. The
// protocol has no sessions, so the MCP session is the connected app: one row in
// core_connected_app per authorization, whose id is in the token's props.

import {
  getOAuthApi,
  OAuthError,
  type OAuthHelpers,
  OAuthProvider,
  type OAuthProviderOptions,
} from "@cloudflare/workers-oauth-provider";
import type { IdentityEnv } from "@composable-os/auth";
import {
  bindConnectionGrant,
  isGrantActive,
  loadConnection,
  loadPackRole,
  loadSupportGrant,
  oauthStore,
  parseFloor,
  type RateLimitBinding,
  RateLimitedError,
  rateLimit,
  scopePermissions,
  touchConnection,
} from "@composable-os/core";
import { perClientMissing } from "@composable-os/db/client-entries";
import { clientOf, withOAuthHelpers, withOAuthStore } from "@composable-os/db/client-environment";
import { host } from "@composable-os/hosts/active";
import { productName } from "@composable-os/product";
import { actingUserOf } from "../acting-user.ts";
import { aiContextFor } from "../ai.ts";
import { approvalExpiryDays } from "../approval-expiry.ts";
import { blobStoreFor, integrationRuntimeFor } from "../integrations.ts";
import { mediaStoreFor } from "../media.ts";
import {
  automationWiring,
  ensureShippedExtensions,
  extensionHostFor,
  type OperationsEnv,
} from "../operations.ts";
import { CONSENT_PATH, handleConsent, type McpProps } from "./consent.ts";
import { createCrmMcpServer, type McpCaller } from "./tools.ts";
import { MCP_PATH, serveMcpTransport } from "./transport.ts";

export { MCP_PATH };

export interface McpEnv extends IdentityEnv, OperationsEnv {
  APPROVAL_EXPIRY_DAYS?: string;
  /** Every /mcp request, per connected app (Workers Rate Limiting, ADR 0091). */
  MCP_RATE_LIMIT?: RateLimitBinding;
  /** Non-read operations over MCP, per connected app. */
  MCP_WRITE_RATE_LIMIT?: RateLimitBinding;
  MCP_ACCESS_TOKEN_TTL?: string;
  /** The public /mcp URL tokens are bound to. Default: this request's origin + /mcp. */
  MCP_RESOURCE?: string;
}

const REFRESH_TOKEN_TTL = 30 * 24 * 3600;

function int(value: string | undefined, fallback: number, min = 1): number {
  const n = Number.parseInt(value ?? "", 10);
  return Number.isFinite(n) && n >= min ? n : fallback;
}

function bearerError(status: number, error: string, description: string, headers?: HeadersInit) {
  const h = new Headers(headers);
  h.set("www-authenticate", `Bearer error="${error}", error_description="${description}"`);
  return Response.json({ error, error_description: description }, { status, headers: h });
}

/** JSON-RPC error body, so MCP clients show the message. */
function rpcError(status: number, message: string, headers?: HeadersInit): Response {
  return Response.json(
    { jsonrpc: "2.0", id: null, error: { code: -32000, message } },
    { status, headers },
  );
}

const APP_VERSION = typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "0.0.0";

/** /mcp, after the provider has verified the Bearer token. */
export async function serveMcp(
  request: Request,
  env: McpEnv,
  ctx: ExecutionContext & { props?: unknown },
  clock: () => Date = () => new Date(),
): Promise<Response> {
  const props = (ctx.props ?? {}) as Partial<McpProps>;
  if (!props.connectionId) return bearerError(401, "invalid_token", "Token has no connection");
  const db = env.DB;
  const connection = await loadConnection(db.query, props.connectionId);
  if (!connection || connection.revokedAt) {
    return bearerError(401, "invalid_token", "This app was disconnected. Connect it again.");
  }
  const row = await db.query
    .selectFrom("core_user")
    .select(["id", "email", "name", "role", "deactivated_at", "support_grant_id"])
    .where("id", "=", connection.userId)
    .executeTakeFirst();
  if (!row) return bearerError(401, "invalid_token", "The user no longer exists");
  if (row.deactivated_at) return bearerError(401, "invalid_token", "This account was deactivated");
  // A support user's connection lives no longer than its grant (ADR 0212).
  if (row.support_grant_id) {
    const grant = await loadSupportGrant(db.query, row.support_grant_id);
    if (!isGrantActive(grant)) return bearerError(401, "invalid_token", "Support access ended");
  }
  const user = actingUserOf(row);

  const now = clock().toISOString();
  // Keyed per connected app, so refreshing a token does not reset the budget (ADR 0091).
  const requests = await rateLimit(env.MCP_RATE_LIMIT, connection.id);
  if (!requests.ok) {
    return rpcError(
      429,
      `Rate limit: this connection is making too many requests. Retry in ${requests.retryAfterSeconds}s.`,
      { "retry-after": String(requests.retryAfterSeconds) },
    );
  }
  ctx.waitUntil(touchConnection(db.query, connection.id, now).catch(() => {}));

  await ensureShippedExtensions(env);
  const extensionHost = extensionHostFor(env);
  const integrations = integrationRuntimeFor(env);
  const blobs = blobStoreFor(env);
  // Record files' storage: `file.read`, a review picture on a test environment (ADR 0834).
  const media = mediaStoreFor(env);
  // What the account's pack role (ADR 0436) lets the MCP tool list show.
  const packRole = await loadPackRole(db.query, user.id);
  const caller: McpCaller = {
    packRole,
    context: {
      ...(integrations ? { integrations } : {}),
      ...(blobs ? { blobs } : {}),
      ...(media ? { media } : {}),
      actor: "mcp",
      user,
      origin: {
        surface: "mcp",
        clientId: connection.clientId,
        clientName: connection.clientName,
        sessionId: connection.id,
      },
      db,
      floor: parseFloor(env.APPROVAL_FLOOR),
      grantedPermissions: scopePermissions(connection.scopes),
      approvalExpiryDays: approvalExpiryDays(env.APPROVAL_EXPIRY_DAYS),
      ...(extensionHost ? { extensionHost } : {}),
      ...automationWiring(env),
      ...aiContextFor(env, db),
    },
    async consumeWrite() {
      const writes = await rateLimit(env.MCP_WRITE_RATE_LIMIT, connection.id);
      if (!writes.ok) {
        throw new RateLimitedError(
          `Rate limit: this connection is making too many changes. Retry in ${writes.retryAfterSeconds}s.`,
          { retryAfterSeconds: writes.retryAfterSeconds },
        );
      }
    },
  };
  return serveMcpTransport(request, () => createCrmMcpServer(caller, APP_VERSION));
}

interface Fallback {
  fetch(request: Request, env: McpEnv, ctx: ExecutionContext): Response | Promise<Response>;
}

export function oauthOptions(
  origin: string,
  env: McpEnv,
  fallback: Fallback,
): OAuthProviderOptions<McpEnv> {
  return {
    apiRoute: MCP_PATH,
    apiHandler: {
      fetch: (request, env, ctx) => serveMcp(request, env as McpEnv, ctx),
    },
    defaultHandler: {
      fetch: (request, env, ctx) => {
        const e = env as McpEnv & { OAUTH_PROVIDER: OAuthHelpers };
        if (new URL(request.url).pathname === CONSENT_PATH) {
          return handleConsent(request, e, e.OAUTH_PROVIDER);
        }
        return fallback.fetch(request, e, ctx);
      },
    },
    authorizeEndpoint: CONSENT_PATH,
    tokenEndpoint: "/oauth/token",
    clientRegistrationEndpoint: "/oauth/register",
    scopesSupported: ["read", "write", "admin"],
    accessTokenTTL: int(env.MCP_ACCESS_TOKEN_TTL, 3600, 60),
    refreshTokenTTL: REFRESH_TOKEN_TTL,
    resourceMetadata: {
      resource: env.MCP_RESOURCE || `${origin}${MCP_PATH}`,
      resource_name: `${productName(host)}`,
    },
    // Code exchange binds the provider's grant to the connected app; every refresh checks the
    // connection is still live, so revoking it also kills its refresh token.
    tokenExchangeCallback: async (options) => {
      const props = (options.props ?? {}) as Partial<McpProps>;
      if (!props.connectionId) return;
      const db = options.env.DB;
      const connection = await loadConnection(db.query, props.connectionId);
      if (!connection || connection.revokedAt) {
        throw new OAuthError("invalid_grant", { description: "This app was disconnected" });
      }
      if (!connection.grantId) await bindConnectionGrant(db.query, connection.id, options.grantId);
    },
  };
}

/** An environment's copy with the library's store (`OAUTH_KV`) over its own schema, one per environment. */
const storeEnvs = new WeakMap<object, McpEnv>();

/** `env` as the OAuth library is handed it: `OAUTH_KV` is the client's `core_oauth_kv`. */
export function withStore(env: McpEnv): McpEnv {
  let out = storeEnvs.get(env);
  if (!out) {
    out = withOAuthStore(env, oauthStore(env.DB));
    storeEnvs.set(env, out);
  }
  return out;
}

/** The OAuth helpers outside a request the provider routed (e.g. revoking a grant from the UI). */
export function oauthApi(env: McpEnv, origin = "https://localhost"): OAuthHelpers {
  const stored = withStore(env);
  return getOAuthApi(oauthOptions(origin, stored, { fetch: () => new Response(null) }), stored);
}

/** Deletes a revoked connection's tokens from the provider's store (best effort). */
export async function deleteGrantTokens(
  env: McpEnv,
  grantId: string | null,
  userId: string,
): Promise<void> {
  if (!grantId) return;
  try {
    await oauthApi(env).revokeGrant(grantId, userId);
  } catch (error) {
    console.warn("could not revoke OAuth grant", grantId, error);
  }
}

/** The paths the OAuth provider answers itself (and /mcp), whose issuer and resource matter. */
function isOAuthPath(pathname: string): boolean {
  return (
    pathname === MCP_PATH ||
    pathname.startsWith(`${MCP_PATH}/`) ||
    pathname.startsWith("/oauth/") ||
    pathname.startsWith("/.well-known/oauth-")
  );
}

/** A client's environment with its OAuth helpers, one per client environment and origin. */
const oauthEnvs = new WeakMap<object, Map<string, McpEnv>>();

/**
 * How many origins an isolate keeps an OAuth provider (and helpers) for, per environment: a
 * request's origin is its Host, which a caller chooses, so the cache is bounded (#515). The
 * oldest-used is dropped first; one dropped is made again on its next request.
 */
export const OAUTH_ORIGINS_KEPT = 16;

/** `map`'s value for `key`, made with `make` if absent; at most `OAUTH_ORIGINS_KEPT` kept. */
export function keptFor<V>(map: Map<string, V>, key: string, make: () => V): V {
  let value = map.get(key);
  if (value === undefined) {
    value = make();
  } else {
    map.delete(key);
  }
  map.set(key, value);
  while (map.size > OAUTH_ORIGINS_KEPT) {
    const oldest = map.keys().next().value as string;
    map.delete(oldest);
  }
  return value;
}

/**
 * The `env` the OAuth library is handed. A single-client deployment's own `env`, on which the
 * library sets its helpers itself, as before; a client's environment on a many-client host is
 * frozen, so its helpers (over its own store) are made here and set beside it (stage 66,
 * ADR 0615). `env` already has its store (`withStore`).
 */
function oauthEnv(env: McpEnv, origin: string, fallback: Fallback): McpEnv {
  if (clientOf(env) === null) return env;
  let byOrigin = oauthEnvs.get(env);
  if (!byOrigin) {
    byOrigin = new Map();
    oauthEnvs.set(env, byOrigin);
  }
  return keptFor(byOrigin, origin, () =>
    withOAuthHelpers(env, getOAuthApi(oauthOptions(origin, env, fallback), env)),
  );
}

/**
 * Wraps the app's fetch handler with OAuth and /mcp. One provider per environment and origin, per
 * isolate, at most `OAUTH_ORIGINS_KEPT` origins an environment.
 */
export function createAppHandler(fallback: Fallback) {
  const owned = new WeakMap<object, Map<string, OAuthProvider<McpEnv>>>();
  return {
    fetch(request: Request, given: McpEnv, ctx: ExecutionContext): Promise<Response> {
      const origin = new URL(request.url).origin;
      const env = withStore(given);
      // On a many-client host the MCP issuer and resource are the client's own address, from its
      // environment (MCP_RESOURCE, from its staff hostname, ADR 0616), never the request's: a
      // client with none has OAuth and /mcp answer that they are not available. Every other path
      // goes on as before.
      if (clientOf(env) !== null && isOAuthPath(new URL(request.url).pathname)) {
        const missing = perClientMissing(env, "MCP_RESOURCE");
        if (missing) {
          return Promise.resolve(
            Response.json(
              { error: "temporarily_unavailable", error_description: missing },
              { status: 503 },
            ),
          );
        }
      }
      // By environment and origin (review of #512, M4; #515): a hostname the registry gives
      // another client gets that client's token lifetime and resource address, never the first
      // one's; a client's environment rebuilt (its settings changed) gets new providers, and the
      // old ones go with the old environment. Bounded: a caller chooses the origin.
      let providers = owned.get(env);
      if (!providers) {
        providers = new Map();
        owned.set(env, providers);
      }
      const provider = keptFor(
        providers,
        origin,
        () => new OAuthProvider<McpEnv>(oauthOptions(origin, env, fallback)),
      );
      return provider.fetch(request, oauthEnv(env, origin, fallback), ctx);
    },
  };
}
