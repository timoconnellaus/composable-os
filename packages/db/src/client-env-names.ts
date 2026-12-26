// What each name in the host's environment becomes in a client's environment, on a host that
// serves many clients (stage 66 step 3, ADR 0613). `buildClientEnvironment()` reads this table; a
// name it does not list is left out of every client's environment, so a binding or a secret added
// to a Worker without a line here cannot reach one client with what belongs to another, or to the
// host. packages/db/test/client-env-names.test.ts fails when a name the app or the runner
// declares, reads, or is given at deploy time is not here, and when a name listed here is no
// longer declared, read or set anywhere.
//
// A single-client deployment never reads this table: there, the client's environment is the
// real `env`.

/** What a name of the host's environment becomes in a client's environment. */
export type EnvNameUse =
  /** The host's own: never in a client's environment. */
  | { use: "host"; why: string }
  /**
   * Set by the builder alone, never from the host's env: the client's id (`COS_CLIENT_ID`, a
   * many-client host's marker) and its preview copy (`COS_PREVIEW_COPY`).
   */
  | { use: "client" }
  /** The client's database: its schema, through `HYPERDRIVE`. */
  | { use: "database" }
  /** A deploy-time setting, per client, from the registry (`CLIENT_SETTINGS`). */
  | { use: "setting" }
  /**
   * The client's own secret (stage 66 step 6, ADR 0616): `derived` from the host's root key for
   * this client and purpose (`DERIVED_SECRETS`, never stored), or `given` by the client and
   * opened from the registry (`GIVEN_SECRET_NAMES`). Left out when the host cannot supply it.
   */
  | { use: "per-client"; what: "secret"; from: "derived" | "given"; why: string }
  /**
   * The client's own address (ADR 0616), from its verified hostnames in the registry, never from
   * a request: `staff` (its staff origin, with `path` appended), `customer` (its web origin, or
   * its staff origin when it has no web hostname: where customers sign in today), `desk` (its
   * desk hostname, a bare hostname), `preview` (its builder's preview origin, stage 87), `all`
   * (every verified hostname's origin, comma separated).
   */
  | {
      use: "per-client";
      what: "address";
      from: "staff" | "customer" | "desk" | "preview" | "all";
      path?: string;
      why: string;
    }
  /**
   * The client's verified sender domains (registry migration 0796), comma separated: the only
   * domains its email is sent from (ADR 0616, "Email sending per client"). Left out when it has
   * none.
   */
  | { use: "per-client"; what: "senders"; why: string }
  /** A shared binding or credential with a part per client: in only once its wrapper exists. */
  | { use: "kept-apart"; by: string }
  /**
   * The same for every client, and nothing in it reaches one client's part: the operator's own
   * names and ids, flags, or a service that keeps nothing of a client between calls. `why` says
   * which. A cache keyed by a shared object is one cache for every client (step 5).
   */
  | { use: "shared"; why: string };

const DERIVED = (why: string): EnvNameUse => ({
  use: "per-client",
  what: "secret",
  from: "derived",
  why,
});
const GIVEN = (why: string): EnvNameUse => ({
  use: "per-client",
  what: "secret",
  from: "given",
  why,
});
const ADDRESS = (
  from: "staff" | "customer" | "desk" | "preview" | "all",
  why: string,
  path?: string,
): EnvNameUse => ({ use: "per-client", what: "address", from, ...(path ? { path } : {}), why });
const APART = (by: string): EnvNameUse => ({ use: "kept-apart", by });
const SHARED = (why: string): EnvNameUse => ({ use: "shared", why });
const HOST = (why: string): EnvNameUse => ({ use: "host", why });

/** Every name of the app's and the runner's environments, by name. */
export const ENV_NAMES: Readonly<Record<string, EnvNameUse>> = {
  // --- The host's own -----------------------------------------------------------------------
  REGISTRY: HOST("the registry: the operator's only (stage 66)"),
  // The key that seals connections' credentials: the connections process's alone (stage 73).
  CONNECTIONS_KEY: HOST("the connections process's key: in no other process or environment"),
  // Stage 67 step 10: a fleet on Postgres, one database of schemas through Hyperdrive.
  HYPERDRIVE: HOST(
    "the fleet's database, every client's schema and the registry's: a client's is its DB alone",
  ),
  COS_REGISTRY: HOST("where the registry is (postgres): read by the directory"),
  // Stage 67 step 12: a single-client deployment on Postgres, its one schema through Hyperdrive.
  COS_DATABASE: HOST("where a single client's records are (postgres): read by its environment"),
  COS_SCHEMA: HOST("a single client's schema on Postgres: read by its environment"),
  COS_HOST_ENVIRONMENT: HOST("which environment the deployment holds; read by the directory"),
  // The host's two proof keys (client-proofs.ts; #515, S4): never in a client's environment.
  COS_BINDING_KEY: HOST("names every client's objects (client-proofs.ts): never rotated in place"),
  COS_PROPS_KEY: HOST("signs props for every client (client-proofs.ts)"),
  COS_PROPS_KEY_PREVIOUS: HOST(
    "the props key before a rotation, still accepted, never used to sign",
  ),
  // The fleet's own AWS keys, where a developer runs Bedrock with keys rather than the box's role
  // (stage 71): one account's credential, no client's.
  AWS_ACCESS_KEY_ID: HOST("the fleet's AWS key: Bedrock for every client, no client's own"),
  AWS_SECRET_ACCESS_KEY: HOST("the fleet's AWS key: Bedrock for every client, no client's own"),
  COS_AWS_CREDENTIALS_FILE: HOST(
    "the fleet's host-role credentials file on the box (stage 70): the fleet's, no client's own",
  ),
  COS_UPDATE_TOKEN: HOST(
    "the operator's update of the deployment; per client it runs through the registry (step 7)",
  ),
  // Development only (stage 87 step 4): a checks server on the developer's machine, `pnpm --filter
  // @composable-os/checks dev`. A deployment reaches the checks function through CHECKS.
  COS_CHECKS_URL: HOST("a development setting: one local checks server for the whole machine"),
  // Set by the Cloudflare deploy engine (packages/release, scripts/deploy.mjs), which stage 97
  // deletes. The host reads none of them since stage 71 moved its models to Bedrock.
  CLOUDFLARE_API_TOKEN: HOST("the deploy engine's account token, every client's at once"),
  AI: HOST("the deploy engine's model binding: read by no code since stage 71"),
  VECTORIZE: HOST("the deploy engine's index binding: read by no code since stage 71"),
  AI_GATEWAY_TOKEN: HOST("the deploy engine's gateway token: read by no code since stage 71"),
  AI_GATEWAY_ID: HOST("the deploy engine's gateway: read by no code since stage 71"),
  AI_GATEWAY_REST: HOST("the deploy engine's gateway switch: read by no code since stage 71"),
  AI_GATEWAY_BYOK: HOST("the deploy engine's gateway keys: read by no code since stage 71"),
  // Stage 66 step 6 (ADR 0616): the host's two keys, set by the deploy engine on a many-client
  // deployment only (step 7), different on staging and live. Read by the directory alone.
  COS_ROOT_KEY: HOST("every client's derived secrets come from it (registry-secrets.ts)"),
  COS_SECRETS_PRIVATE_KEY: HOST(
    "opens every client's given secrets, sealed to its public key (registry-sealing.ts)",
  ),
  COS_SECRETS_PRIVATE_KEY_PREVIOUS: HOST(
    "the private key before a rotation, while the host re-seals every row",
  ),
  // The one address of the deployment's gatekeeper callbacks (OAuth redirects, webhooks): every
  // gatekeeper's BASE_URL is under it. Read by the app's entry (`isCallbackHostname`), no client's.
  COS_CALLBACK_HOSTNAME: HOST("the deployment's one callback address, no client's (callbacks.ts)"),

  // --- The client's database ----------------------------------------------------------------
  DB: { use: "database" },
  // Which client the environment is for: set by the builder alone, never from the host's env.
  COS_CLIENT_ID: { use: "client" },
  // The client's preview copy (stage 87 step 2, ADR 1091): set by the builder alone, a second
  // schema, and the draft scope over it.
  COS_PREVIEW_COPY: { use: "client" },

  // --- Secrets, per client (ADR 0616: derived, or given and stored sealed) -------------------
  BETTER_AUTH_SECRET: DERIVED("staff sessions, and the person-code keys derived from it"),
  CUSTOMER_AUTH_SECRET: DERIVED("customer sessions, and the practitioner key derived from it"),
  DESK_SECRET: DERIVED("the desk's codes, device credentials and session tokens"),
  SUPPORT_COOKIE_SECRET: DERIVED("the support cookie's MAC, not the staff secret"),
  CLIENT_ADDRESS_SECRET: DERIVED("the HMAC of a client address for rate limits"),
  CALLBACK_STATE_SECRET: DERIVED(
    "the MAC of a callback's state, which names the client (ADR 1600)",
  ),
  GOOGLE_CLIENT_ID: GIVEN("the client's own Google sign-in"),
  GOOGLE_CLIENT_SECRET: GIVEN("the client's own Google sign-in"),
  TYPESAFE_API_KEY: GIVEN("the client's own judge key"),
  TURNSTILE_SITE_KEY: GIVEN("a Turnstile widget lists the hostnames it answers on"),
  TURNSTILE_SECRET_KEY: GIVEN("a Turnstile widget lists the hostnames it answers on"),

  // --- Addresses, per client (ADR 0616: from the client's verified hostnames) ---------------
  BETTER_AUTH_URL: ADDRESS("staff", "staff sign-in's base URL, and the host's own links"),
  CUSTOMER_AUTH_URL: ADDRESS("customer", "customer sign-in's base URL, and links in its emails"),
  APP_ORIGIN: ADDRESS("staff", "the runner's links in notifications and connect hand-backs"),
  MCP_RESOURCE: ADDRESS("staff", "the MCP resource an access token is issued for", "/mcp"),
  DESK_HOSTNAME: ADDRESS("desk", "the client's desk hostname (step 8 adds them)"),
  COS_PREVIEW_ORIGIN: ADDRESS("preview", "where Build's preview frame opens the draft's copy"),
  STREAM_ALLOWED_ORIGINS: ADDRESS("all", "the client's own addresses play its videos"),

  // --- Sender domains, per client (registry migration 0796) ---------------------------------
  // Read by the runner's integration host and handed to the email-send gatekeeper with each bind,
  // send and apply: a client's mail goes only from these, never the deployment's list.
  COS_SENDER_DOMAINS: {
    use: "per-client",
    what: "senders",
    why: "the client's verified sender domains, from the registry",
  },

  // --- Shared bindings and credentials with a part per client (step 4's wrappers) ------------
  BLOBS: APART("a key prefix per client, added on write and removed on list"),
  ASSISTANT: APART("every call names the client's own scope (keepScopedApart)"),
  BUILDER: APART("every call names the client's own scope (keepScopedApart)"),
  RUNNER: APART("the app passes the client; the runner trusts only the app"),
  // The account's Stream token lists, deletes and uploads every video of the account, and the
  // signing key signs playback for any of them: in only through the video host's wrapper, which
  // stamps the client as `creator` and refuses another creator's video (stage 66, "Stream").
  STREAM_API_TOKEN: APART("the client as creator; another creator's video refused"),
  STREAM_SIGNING_JWK: APART("the client as creator; another creator's video refused"),
  STREAM_SIGNING_KEY_ID: APART("goes with STREAM_SIGNING_JWK"),
  // Review of #520, M3: every worker id asked for is `client:<id>:<id asked for>`.
  SANDBOX: APART(
    "the client's own sandbox function, and the client in every key (keepLoaderApart)",
  ),
  // The web process's live sockets (stage 74): a socket under its own client's scope only.
  LIVE_SOCKETS: APART("a socket opened under the client's own scope (keepLiveSocketsApart)"),

  // --- The same for every client ------------------------------------------------------------
  // The connections process's local call (stage 73, ADR 1310 decision 17): every call names the
  // client's scope, which the client's own environment gives (jobScopeOf), never a caller.
  CONNECTIONS: SHARED("the local call to the connections process; each call names its client"),
  // The builder's checks (stage 69 step 8, ADR 1310 decision 26): the fleet's checks function, one
  // invocation per run, whose environment serves no other run; a run carries only its own files.
  CHECKS: SHARED("the checks function: one invocation per run, which keeps nothing between runs"),
  AI_BEDROCK: SHARED("a flag: the fleet's box may call Bedrock, as its own role, for any client"),
  AI_FAKE_MODEL: SHARED("a test flag"),
  AI_FAKE_VOICE: SHARED("a test flag"),
  JUDGE_PLACEMENTS: SHARED("where the product uses the judge"),
  JUDGE_HOSTED: SHARED("a flag: the deployment is hosted, so record content stays in"),
  CLOUDFLARE_ACCOUNT_ID: SHARED("the account's id, not a credential"),
  STREAM_ACCOUNT_ID: SHARED("the account's id, not a credential"),
  STREAM_CUSTOMER_CODE: SHARED("the playback hostname's code, public in every video URL"),
  STREAM_FAKE: SHARED("a test flag"),
  // The address lookup (ADR 1690): one key for the host, and Google keeps nothing of a client
  // between calls; each client's day count is in its own database, its rate count under its own key.
  GOOGLE_MAPS_API_KEY: SHARED(
    "the host's key for a lookup that keeps nothing of a client between calls",
  ),
  ADDRESS_LOOKUP_FAKE: SHARED("a test flag"),
  ADDRESS_LOOKUP_DAILY_LIMIT: SHARED(
    "a number: the same day limit for every client, counted in each client's own database",
  ),
  COS_TEST_ENVIRONMENT: SHARED(
    "a test flag (local development; ADR 1060): read only where no client scope is held, a client's comes from its stamp",
  ),
  COS_RELEASE_VERSION: SHARED("the release every client runs (no client is held back)"),
  COS_RELEASE_REPO: SHARED("where releases come from"),
  COS_ACCOUNT_ID: SHARED("the account's id, not a credential"),
  COS_SUPPORT_PUBLIC_KEY: SHARED(
    "verifies support grants, whose audience is the request's hostname, so one client's grant fails at another's",
  ),
  // COS_CLIENT_NAME is a client setting (`CLIENT_SETTINGS`, stage 66 step 9; renamed by stage 81
  // step 3): the client's own name, else the deployment's. Its old name is the deployment's alone.
  COS_PRODUCT_LABEL: SHARED(
    "the deployment's own name under its name before stage 81 step 3, read for one release after a client's own",
  ),
  COS_PRODUCT_DEFINITION: SHARED(
    "a single-client deployment's pinned bespoke product (sha256 of its definition in BLOBS, stage 81 step 6); a client on a shared host has its product by COS_PRODUCT",
  ),
  COS_IN_HOST_PACKS: SHARED(
    "the deployment's choice of which of the release's packs run in the host process (ADR 2600): code, no client's data",
  ),
  COS_DEV_ORG_PACKS: SHARED("a development flag"),
  MCP_ACCESS_TOKEN_TTL: SHARED("a duration"),
  INTEGRATIONS_FAKE_PROVIDER: SHARED("a test flag"),
  // Vite's development flag, read off `import.meta.env`, never a Worker's binding.
  DEV: SHARED("Vite's build flag"),
};

/** Names matched by their shape, after `ENV_NAMES` and the settings. */
export const ENV_NAME_PATTERNS: ReadonlyArray<{ pattern: RegExp; use: EnvNameUse }> = [
  { pattern: /^AI_KEY_[A-Z0-9_]+$/, use: GIVEN("the client's own AI provider keys") },
  // Gatekeepers whose Worker holds one deployment's credentials or state for every account, so
  // one client would act with another's (ADR 0616, "Gatekeepers"): left out of every client's
  // environment until each is made per client. Payments: one Stripe key and one events object per
  // provider. Text: one events object for the deployment. Webhook: endpoint ids chosen by the
  // user, one object each for the deployment. Email: one mailbox per local part for the
  // deployment. Email sending is shared (below): it takes each client's own verified sender
  // domains from the host with every bind, send and apply (ADR 0616, "Email sending per client").
  {
    pattern: /^GATEKEEPER_(?:PAYMENTS|TEXT|WEBHOOK|EMAIL)$/,
    use: APART(
      "each client's own provider account, endpoints and mailboxes: the gatekeeper's work, listed in ADR 0616",
    ),
  },
  {
    pattern: /^GATEKEEPER_[A-Z0-9_]+$/,
    use: SHARED(
      "a gatekeeper Worker: called with a connection minted for one client, whose object is that client's; its OAuth app is the operator's own, and each account's tokens are in that account's object (stage 66, ADR 0616)",
    ),
  },
  { pattern: /^[A-Z0-9_]+_RATE_LIMIT$/, use: APART("the client in every key") },
];
