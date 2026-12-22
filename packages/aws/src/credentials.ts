// Where the keys to sign with come from (stage 71). In order:
//
// 1. Keys in the environment (AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY and, for temporary keys,
//    AWS_SESSION_TOKEN): a developer's own, or a Worker's secrets.
// 2. A credentials file (COS_AWS_CREDENTIALS_FILE, stage 70): on the fleet's box, where both fleets
//    share one instance, each fleet's containers get their own host role's temporary keys from a
//    file the box's credentials unit keeps fresh (`credential_process`'s JSON: Version,
//    AccessKeyId, SecretAccessKey, SessionToken, Expiration), mounted read-only. The containers
//    cannot reach the instance metadata (the hop limit), so a fleet's processes never hold the
//    box's role or the other fleet's. Read again five minutes before the keys expire.
// 3. The box's role, from the instance metadata service (IMDSv2): where nothing above is given.
//    Its temporary keys are kept until five minutes before they expire, then fetched again.
//
// Nothing here is module-level: each provider keeps its own keys, so a host of many clients
// holds one provider per process and no client can reach another's (there are none per client).

import type { AwsCredentials } from "./sigv4.ts";

/** The environment variables a provider reads. */
export interface AwsCredentialsEnv {
  AWS_ACCESS_KEY_ID?: string | undefined;
  AWS_SECRET_ACCESS_KEY?: string | undefined;
  AWS_SESSION_TOKEN?: string | undefined;
  /** A `credential_process` JSON file of temporary keys (stage 70's credentials unit). */
  COS_AWS_CREDENTIALS_FILE?: string | undefined;
}

/** Thrown when no source gives keys: nothing was sent to AWS. */
export class AwsCredentialsError extends Error {
  override name = "AwsCredentialsError";
}

export type AwsCredentialProvider = () => Promise<AwsCredentials>;

/** The instance metadata service, as every EC2 instance (and a container on it) reaches it. */
export const IMDS_ORIGIN = "http://169.254.169.254";

/** Fetch keys again this long before they expire. */
const REFRESH_BEFORE_MS = 5 * 60_000;

/** How long a call to the metadata service may take: off the box nothing answers. */
const IMDS_TIMEOUT_MS = 1_000;

export interface CredentialProviderOptions {
  env?: AwsCredentialsEnv;
  /** Every call to the metadata service goes through this (tests pass a fake). */
  fetch?: typeof fetch;
  /** The clock, for expiry (tests pass their own). */
  now?: () => number;
  /** Off: only the environment's keys (a Worker cannot reach the metadata service). */
  instanceRole?: boolean;
  /** Reads the credentials file (tests pass their own). */
  readFile?: (path: string) => Promise<string>;
}

/** Keys from the environment, or null when they are not both there. */
export function credentialsFromEnv(env: AwsCredentialsEnv): AwsCredentials | null {
  const accessKeyId = env.AWS_ACCESS_KEY_ID?.trim();
  const secretAccessKey = env.AWS_SECRET_ACCESS_KEY?.trim();
  if (!accessKeyId || !secretAccessKey) return null;
  const sessionToken = env.AWS_SESSION_TOKEN?.trim();
  return { accessKeyId, secretAccessKey, ...(sessionToken ? { sessionToken } : {}) };
}

/** How often a credentials file with no expiry in it is read again. */
const FILE_REREAD_MS = 60_000;

/**
 * Node's readFile, found only when a file is read (`process.getBuiltinModule`): the package also
 * runs where there is no file system, and has no Node types.
 */
async function readNodeFile(path: string): Promise<string> {
  const node = (
    globalThis as {
      process?: { getBuiltinModule?: (id: string) => unknown };
    }
  ).process;
  const fs = node?.getBuiltinModule?.("node:fs") as
    | { promises: { readFile(path: string, encoding: "utf8"): Promise<string> } }
    | undefined;
  if (!fs) throw new AwsCredentialsError(`${path}: no file system here to read it from`);
  return fs.promises.readFile(path, "utf8");
}

/** Reads keys from a `credential_process` JSON file (Node only: the file is on the box). */
export async function credentialsFromFile(
  path: string,
  read: (path: string) => Promise<string> = readNodeFile,
): Promise<{ credentials: AwsCredentials; expiresAt: number | null }> {
  let parsed: {
    AccessKeyId?: unknown;
    SecretAccessKey?: unknown;
    SessionToken?: unknown;
    Expiration?: unknown;
  };
  try {
    parsed = JSON.parse(await read(path));
  } catch (error) {
    throw new AwsCredentialsError(
      `the credentials file ${path} could not be read (${error instanceof Error ? error.message : String(error)})`,
    );
  }
  if (typeof parsed.AccessKeyId !== "string" || typeof parsed.SecretAccessKey !== "string") {
    throw new AwsCredentialsError(`the credentials file ${path} holds no keys`);
  }
  const expiresAt =
    typeof parsed.Expiration === "string" ? Date.parse(parsed.Expiration) : Number.NaN;
  return {
    credentials: {
      accessKeyId: parsed.AccessKeyId,
      secretAccessKey: parsed.SecretAccessKey,
      ...(typeof parsed.SessionToken === "string" && parsed.SessionToken
        ? { sessionToken: parsed.SessionToken }
        : {}),
    },
    expiresAt: Number.isFinite(expiresAt) ? expiresAt : null,
  };
}

interface Held {
  credentials: AwsCredentials;
  /** Epoch ms after which they are fetched again; Infinity for the environment's keys. */
  refreshAt: number;
}

async function withTimeout(
  fetcher: typeof fetch,
  url: string,
  init: RequestInit,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), IMDS_TIMEOUT_MS);
  try {
    return await fetcher(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** The instance role's temporary keys, through IMDSv2 (a session token first). */
export async function instanceRoleCredentials(
  fetcher: typeof fetch = fetch,
): Promise<{ credentials: AwsCredentials; expiresAt: number }> {
  const tokenResponse = await withTimeout(fetcher, `${IMDS_ORIGIN}/latest/api/token`, {
    method: "PUT",
    headers: { "x-aws-ec2-metadata-token-ttl-seconds": "21600" },
  });
  if (!tokenResponse.ok) {
    throw new AwsCredentialsError(`the instance metadata service answered ${tokenResponse.status}`);
  }
  const token = (await tokenResponse.text()).trim();
  const headers = { "x-aws-ec2-metadata-token": token };
  const base = `${IMDS_ORIGIN}/latest/meta-data/iam/security-credentials/`;
  const roleResponse = await withTimeout(fetcher, base, { headers });
  if (!roleResponse.ok) {
    throw new AwsCredentialsError(`this instance has no role (${roleResponse.status})`);
  }
  const role = (await roleResponse.text()).split("\n")[0]?.trim();
  if (!role) throw new AwsCredentialsError("this instance has no role");
  const keysResponse = await withTimeout(fetcher, `${base}${encodeURIComponent(role)}`, {
    headers,
  });
  if (!keysResponse.ok) {
    throw new AwsCredentialsError(`the role's keys could not be read (${keysResponse.status})`);
  }
  const keys = (await keysResponse.json()) as {
    AccessKeyId?: string;
    SecretAccessKey?: string;
    Token?: string;
    Expiration?: string;
  };
  if (!keys.AccessKeyId || !keys.SecretAccessKey) {
    throw new AwsCredentialsError("the role's keys were incomplete");
  }
  const expiresAt = keys.Expiration ? Date.parse(keys.Expiration) : Number.NaN;
  return {
    credentials: {
      accessKeyId: keys.AccessKeyId,
      secretAccessKey: keys.SecretAccessKey,
      ...(keys.Token ? { sessionToken: keys.Token } : {}),
    },
    // No expiry given: an hour, the shortest an instance role's keys last.
    expiresAt: Number.isFinite(expiresAt) ? expiresAt : Date.now() + 3_600_000,
  };
}

/**
 * A provider of keys: the environment's, else the instance role's (kept until near expiry).
 * Concurrent calls share one fetch. A failure is an AwsCredentialsError, and the next call tries
 * again.
 */
export function awsCredentialProvider(
  options: CredentialProviderOptions = {},
): AwsCredentialProvider {
  const now = options.now ?? Date.now;
  let held: Held | null = null;
  let pending: Promise<Held> | null = null;
  const load = async (): Promise<Held> => {
    const fromEnv = credentialsFromEnv(options.env ?? {});
    if (fromEnv) return { credentials: fromEnv, refreshAt: Number.POSITIVE_INFINITY };
    const file = options.env?.COS_AWS_CREDENTIALS_FILE?.trim();
    if (file) {
      const { credentials, expiresAt } = await credentialsFromFile(file, options.readFile);
      return {
        credentials,
        refreshAt: expiresAt === null ? now() + FILE_REREAD_MS : expiresAt - REFRESH_BEFORE_MS,
      };
    }
    if (options.instanceRole === false) {
      throw new AwsCredentialsError("No AWS keys: set AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY");
    }
    try {
      const { credentials, expiresAt } = await instanceRoleCredentials(options.fetch ?? fetch);
      return { credentials, refreshAt: expiresAt - REFRESH_BEFORE_MS };
    } catch (error) {
      if (error instanceof AwsCredentialsError) throw error;
      throw new AwsCredentialsError(
        `No AWS keys: none in the environment, and the instance metadata service did not answer (${
          error instanceof Error ? error.message : String(error)
        })`,
      );
    }
  };
  return async () => {
    if (held && now() < held.refreshAt) return held.credentials;
    pending ??= load().finally(() => {
      pending = null;
    });
    held = await pending;
    return held.credentials;
  };
}
