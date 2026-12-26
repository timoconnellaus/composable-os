// The Node host's settings (stage 68 step 7, ADR 1310): the process environment, read once at
// start by the entry (node/main.mjs, node/dev.mjs) and handed here as a plain record. No other
// module reads `process.env` (scripts/check-module-env.mjs). What the code reads as `Env` is
// built from it in the shape the Workers' bindings and vars gave: every variable the process was
// given, over the defaults the two `wrangler.jsonc` files declared (`DEFAULT_VARS`), with
// COS_DATABASE "postgres". The database binding (the pool) and the runner are added by the host
// (host.ts), not here.

/**
 * What a process runs: HTTP (`web`), the background work (`worker`), both (`all`), or the
 * connections process (`connections`, stage 73), the one that alone holds provider credentials.
 */
export const ROLES = ["web", "worker", "all", "connections"] as const;
export type Role = (typeof ROLES)[number];

/** How long a process finishes what it holds after SIGTERM before it exits (the spec's 30 s). */
export const SHUTDOWN_GRACE_MS = 30_000;

/**
 * The vars the app's and the runner's `wrangler.jsonc` declared with a value of their own: what a
 * variable the process was not given reads. Every other var they declared was empty, which an
 * unset variable reads the same as (`""` and missing are one to the code).
 */
export const DEFAULT_VARS: Readonly<Record<string, string>> = Object.freeze({
  IDENTITY_PROVIDER: "better-auth",
  AUTH_ALLOW_SIGNUP: "false",
  APPROVAL_EXPIRY_DAYS: "7",
  MCP_ACCESS_TOKEN_TTL: "3600",
  COS_PACKS: "*",
  INTEGRATIONS_FAKE_PROVIDER: "false",
  COS_DATABASE: "postgres",
});

/** The process's own settings, which are not part of `Env`. */
const HOST_SETTINGS = [
  "COS_ROLE",
  "PORT",
  "HOST",
  "DATABASE_URL",
  "COS_POOL_SIZE",
  "COS_CALLER_ADDRESS_HEADER",
  "COS_SANDBOX",
  "COS_SANDBOX_FUNCTION_PREFIX",
  "COS_SANDBOX_VERSIONS",
  "COS_SANDBOX_REGION",
  "COS_SANDBOX_DOOR_ADDRESS",
  "COS_SANDBOX_DOOR_PORT",
  "COS_CHECKS_FUNCTION",
  "COS_CHECKS_VERSION",
  "NODE_ENV",
  "COS_BUCKET",
  "COS_BUCKET_REGION",
  "COS_BUCKET_ENDPOINT",
  "COS_BUCKET_ACCESS_KEY_ID",
  "COS_BUCKET_SECRET_ACCESS_KEY",
  "COS_RATE_LIMIT_KEYS",
  "COS_CONNECTIONS_SOCKET",
  "CONNECTIONS_KEY",
] as const;

export interface HostSettings {
  role: Role;
  /** Where `web` listens. */
  port: number;
  host: string;
  /** The fleet's Postgres (a connection string): one pool per process over it. */
  databaseUrl: string;
  /** The pool's size (stage 70 sets it for the box). */
  poolSize: number;
  /**
   * The header the caller's address is read from, which only a trusted proxy in front of the box
   * sets (CloudFront's, stage 70 names it); unset, the socket's own address (local development).
   */
  callerAddressHeader: string | null;
  /** Whether this process is development or a test (`NODE_ENV`), which the local sandbox needs. */
  development: boolean;
  /**
   * Where pack, extension and Code Mode code runs: `local` (`COS_SANDBOX=local`), child processes
   * on the developer's machine, allowed only in development and tests, never a security boundary;
   * `function` (`COS_SANDBOX_FUNCTION_PREFIX` set, as stage 70's engine writes it), each client's
   * own Lambda function (stage 69, `sandboxFunction`); or null, none (any run fails, saying so).
   */
  sandbox: "local" | "function" | null;
  /**
   * The deployment's sandbox (stage 69; stage 70's engine writes these from the deployment
   * contract and the release): each client's function is `<functionPrefix>-<client>`, invoked at
   * the version the release published for it (`versions`, from COS_SANDBOX_VERSIONS: client id to
   * version; a client with none has no function yet and its runs are refused) in `region`; this
   * process's door is reached on `doorAddress` (the box's private address) and `doorPort`
   * (`ports.doors.web` or `.worker`).
   */
  sandboxFunction: {
    functionPrefix: string;
    versions: Readonly<Record<string, string>>;
    region: string;
    doorAddress: string;
    doorPort: number;
  } | null;
  /**
   * The fleet's checks function (stage 69 step 8; stage 70's engine writes these): its name
   * (`COS_CHECKS_FUNCTION`, the contract's `checks.functionName`) and the version the release
   * published (`COS_CHECKS_VERSION`), invoked in the sandbox's region, its runs reading and
   * answering through this process's door. Null without a deployed sandbox, and when the release
   * had no checks image (no version): then the builder's tests do not run, and say so.
   */
  checksFunction: { functionName: string; version: string } | null;
  /**
   * The fleet's bucket (`COS_BUCKET`, stage 68 step 9): its region, and for another S3 than AWS's
   * (MinIO locally) its endpoint and keys. Without keys the SDK's chain finds the box's role. Null
   * when unset: then any use of BLOBS fails, saying so.
   */
  bucket: {
    bucket: string;
    region: string;
    endpoint?: string;
    credentials?: { accessKeyId: string; secretAccessKey: string };
  } | null;
  /** The most keys the in-process rate limits hold together (`COS_RATE_LIMIT_KEYS`). */
  rateLimitKeys: number;
  /**
   * The connections process (stage 73, ADR 1310 decision 17): its Unix socket
   * (`COS_CONNECTIONS_SOCKET`), which `connections` serves and `web` and `worker` call; and its key
   * (`CONNECTIONS_KEY`), which only `connections` (or `all` in development) is given. Neither is
   * part of `Env`. `all` runs the process inside itself, with its key, or in development with a
   * key of its own start; without either, and `web` or `worker` without a socket, the host has no
   * connections process (as before stage 73).
   */
  connections: { socket: string | null; key: string | null };
  /**
   * The files of the thread that makes members' pictures again (stage 150, ADR 2101): the entry's
   * word, which knows the build from a checkout, not the environment's. Without them no photo is
   * taken.
   */
  pictures?: { worker: string; wasm: string };
  /** The vars and secrets the code reads as `Env`. */
  vars: Record<string, string>;
}

/** The role a process was started with. */
export function parseRole(value: string | undefined): Role {
  const role = (value ?? "").trim();
  if ((ROLES as readonly string[]).includes(role)) return role as Role;
  throw new Error(
    `COS_ROLE must be one of ${ROLES.join(", ")} (got ${JSON.stringify(value ?? "")})`,
  );
}

/** Whether `role` serves HTTP. */
export function servesHttp(role: Role): boolean {
  return role === "web" || role === "all";
}

/**
 * The connections settings for `role`: the key only where the process runs, a socket where it is
 * served or called. Refuses a key in `web` or `worker`, and a `connections` process without both.
 */
function connectionsSettings(
  role: Role,
  source: Readonly<Record<string, string | undefined>>,
): HostSettings["connections"] {
  const socket = source.COS_CONNECTIONS_SOCKET?.trim() || null;
  const key = source.CONNECTIONS_KEY?.trim() || null;
  if (key && (role === "web" || role === "worker")) {
    throw new Error(
      `CONNECTIONS_KEY is given to the connections process only, never to COS_ROLE=${role}`,
    );
  }
  if (role === "connections" && (!key || !socket)) {
    throw new Error("COS_ROLE=connections needs CONNECTIONS_KEY and COS_CONNECTIONS_SOCKET");
  }
  return { socket, key };
}

/** Whether `role` runs the background work. */
export function runsWorker(role: Role): boolean {
  return role === "worker" || role === "all";
}

function positiveInteger(name: string, value: string | undefined, fallback: number): number {
  if (value === undefined || value.trim() === "") return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${name} must be a positive whole number (got ${JSON.stringify(value)})`);
  }
  return parsed;
}

/** The fleet's bucket from COS_BUCKET and the rest (the host's, and the operator's, step 5). */
export function bucketSettings(
  source: Readonly<Record<string, string | undefined>>,
): HostSettings["bucket"] {
  const bucketName = source.COS_BUCKET?.trim();
  const endpoint = source.COS_BUCKET_ENDPOINT?.trim();
  const accessKeyId = source.COS_BUCKET_ACCESS_KEY_ID?.trim();
  const secretAccessKey = source.COS_BUCKET_SECRET_ACCESS_KEY?.trim();
  if (Boolean(accessKeyId) !== Boolean(secretAccessKey)) {
    throw new Error("COS_BUCKET_ACCESS_KEY_ID and COS_BUCKET_SECRET_ACCESS_KEY are set together");
  }
  return bucketName
    ? {
        bucket: bucketName,
        region: source.COS_BUCKET_REGION?.trim() || "us-east-1",
        ...(endpoint ? { endpoint } : {}),
        ...(accessKeyId && secretAccessKey
          ? { credentials: { accessKeyId, secretAccessKey } }
          : {}),
      }
    : null;
}

/** COS_SANDBOX_VERSIONS: a JSON object of client id to the published version to invoke. */
function readVersions(value: string | undefined): Record<string, string> {
  if (!value?.trim()) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw new Error("COS_SANDBOX_VERSIONS must be a JSON object of client id to version");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("COS_SANDBOX_VERSIONS must be a JSON object of client id to version");
  }
  const versions: Record<string, string> = {};
  for (const [client, version] of Object.entries(parsed)) {
    if (typeof version !== "string" || !/^[1-9][0-9]*$/.test(version)) {
      throw new Error(
        `COS_SANDBOX_VERSIONS: ${JSON.stringify(client)} must have a published version number (got ${JSON.stringify(version)})`,
      );
    }
    versions[client] = version;
  }
  return versions;
}

/** The deployed sandbox's settings (COS_SANDBOX_FUNCTION_PREFIX set), each required but the versions. */
function readSandboxFunction(
  source: Readonly<Record<string, string | undefined>>,
): NonNullable<HostSettings["sandboxFunction"]> {
  const need = (name: string): string => {
    const value = source[name]?.trim();
    if (!value) throw new Error(`COS_SANDBOX_FUNCTION_PREFIX needs ${name}`);
    return value;
  };
  const functionPrefix = need("COS_SANDBOX_FUNCTION_PREFIX");
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(functionPrefix)) {
    throw new Error(
      `COS_SANDBOX_FUNCTION_PREFIX must be the start of a Lambda function name (got ${JSON.stringify(functionPrefix)})`,
    );
  }
  return {
    functionPrefix,
    versions: readVersions(source.COS_SANDBOX_VERSIONS),
    region: need("COS_SANDBOX_REGION"),
    doorAddress: need("COS_SANDBOX_DOOR_ADDRESS"),
    doorPort: positiveInteger("COS_SANDBOX_DOOR_PORT", need("COS_SANDBOX_DOOR_PORT"), 0),
  };
}

/** The checks function's settings, when the deployment has a sandbox and the release published one. */
function readChecksFunction(
  source: Readonly<Record<string, string | undefined>>,
  deployed: boolean,
): HostSettings["checksFunction"] {
  const functionName = source.COS_CHECKS_FUNCTION?.trim();
  const version = source.COS_CHECKS_VERSION?.trim();
  if (!deployed || !functionName || !version) return null;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(functionName)) {
    throw new Error(
      `COS_CHECKS_FUNCTION must be a Lambda function's name (got ${JSON.stringify(functionName)})`,
    );
  }
  if (!/^[1-9][0-9]*$/.test(version)) {
    throw new Error(
      `COS_CHECKS_VERSION must be a published version number (got ${JSON.stringify(version)})`,
    );
  }
  return { functionName, version };
}

/**
 * The host's settings from the process environment `source` (the entry's `process.env`): its
 * role, where it listens, its database and pool, and the `Env` vars. Refuses to start without a
 * database or with an unknown role.
 */
export function readSettings(source: Readonly<Record<string, string | undefined>>): HostSettings {
  const role = parseRole(source.COS_ROLE);
  const connections = connectionsSettings(role, source);
  const databaseUrl = source.DATABASE_URL?.trim();
  if (!databaseUrl) throw new Error("DATABASE_URL is not set: the host has no database to reach");
  const vars: Record<string, string> = { ...DEFAULT_VARS };
  for (const [name, value] of Object.entries(source)) {
    if (value === undefined || (HOST_SETTINGS as readonly string[]).includes(name)) continue;
    vars[name] = value;
  }
  // Better Auth's origin is the deployment's (the spike's note): APP_ORIGIN when it is not given.
  if (!vars.BETTER_AUTH_URL && vars.APP_ORIGIN) vars.BETTER_AUTH_URL = vars.APP_ORIGIN;
  const header = source.COS_CALLER_ADDRESS_HEADER?.trim().toLowerCase();
  const nodeEnv = source.NODE_ENV?.trim();
  const development = nodeEnv === "development" || nodeEnv === "test";
  const local = source.COS_SANDBOX?.trim() || null;
  if (local !== null && local !== "local") {
    throw new Error(`COS_SANDBOX must be "local" or unset (got ${JSON.stringify(local)})`);
  }
  // The connections process runs no client code and has no door: it ignores the sandbox the box's
  // shared environment names (the engine writes one host.env for all three processes).
  const deployed = role !== "connections" && Boolean(source.COS_SANDBOX_FUNCTION_PREFIX?.trim());
  if (local && deployed) {
    throw new Error("COS_SANDBOX=local and COS_SANDBOX_FUNCTION_PREFIX are not set together");
  }
  const sandbox = local ? "local" : deployed ? "function" : null;
  const sandboxFunction = deployed ? readSandboxFunction(source) : null;
  const checksFunction = readChecksFunction(source, deployed);
  if (sandbox === "local" && !development) {
    throw new Error(
      "COS_SANDBOX=local runs code in a child process with no boundary: only with NODE_ENV=development or test",
    );
  }
  const bucket = bucketSettings(source);
  return {
    role,
    port: positiveInteger("PORT", source.PORT, 8080),
    host: source.HOST?.trim() || "0.0.0.0",
    databaseUrl,
    poolSize: positiveInteger("COS_POOL_SIZE", source.COS_POOL_SIZE, 10),
    callerAddressHeader: header ? header : null,
    development,
    sandbox,
    sandboxFunction,
    checksFunction,
    bucket,
    rateLimitKeys: positiveInteger("COS_RATE_LIMIT_KEYS", source.COS_RATE_LIMIT_KEYS, 100_000),
    connections,
    vars,
  };
}
