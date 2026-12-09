// The operator's Worker (stage 66 step 7, ADR 0618): the one way `cos` on the operator's machine
// reaches what Cloudflare's REST API cannot, each client's database (a schema in the fleet's
// Postgres database, stage 67) and the client's part of the shared stores, for the operator's
// commands only: `cos client add`, the update, `export`, `import` and `remove`.
//
// apps/operator is this handler and nothing else, deployed on a fleet deployment only. It binds the
// fleet's database (HYPERDRIVE: the registry's schema and every client's), the files bucket, the
// exports bucket, OAuth's key-value and the search index, and holds the host's keys so that a
// leaving client's secrets can be opened for it (`exportClientSecrets`). No Worker of the host binds
// it. It binds one
// entrypoint of the host (stage 87 step 11): the runner's `WorkspaceTransfer`, with props only the
// deploy can set, which carries a client's extension workspace while the client is held still.
//
// **Who may call it.** Only a request with `Authorization: Bearer <COS_OPERATOR_TOKEN>`, compared
// in constant time; with no token set (or one under 32 characters) every request is refused. The
// token is no standing credential: `cos` sets a fresh random one as the Worker's secret at the
// start of each command (with the account's token, which is the operator's authority, ADR 0613)
// and another, which it forgets, at the end. So the operator's commands are exactly as strong as
// the Cloudflare token that runs them, as every other write of the registry is.
//
// **What it touches.** Only a client the registry has in this deployment's environment, by its
// checked id, and only that client's part of each store (`clients/<client>/` in the files bucket
// and the key-value namespace, the client's namespace in the search index). Its answers carry
// counts, names, hashes and SQL parts of an export; a client's secrets only from `secrets-export`,
// for the leaving client's own install, never logged.
import { CompiledQuery } from "kysely";
import { clientKey, clientKeyPrefix } from "./client-bindings.ts";
import type { Migration } from "./migrate.ts";
import type { PostgresBaseline } from "./postgres-files.ts";
import {
  createClientSchema,
  type HyperdriveLike,
  hyperdriveConnection,
  clientDatabase as postgresClientDatabase,
  prepareFleetDatabase,
  registryDb,
} from "./postgres-fleet.ts";
import {
  expectedVersion,
  migrateClientSchema,
  type PostgresMigration,
  postgresLevel,
  registryStatements,
  removePostgresClient,
} from "./postgres-operator.ts";
import {
  exportSchemaPart,
  importSchemaPart,
  type SchemaExportCursor,
  type SchemaExportPart,
} from "./postgres-transfer.ts";
import { type ClientId, clientIdProblem } from "./registry.ts";
import { exportClientSecrets, type HostKeys } from "./registry-secrets.ts";
import type { RegistryStatements } from "./registry-statements.ts";
import { readClient } from "./registry-writes.ts";
import {
  flagsProblem,
  transferPathProblem,
  type WorkspaceFlags,
  type WorkspaceTransferRpc,
} from "./workspace-transfer.ts";

export interface OperatorEnv extends HostKeys {
  /**
   * `"postgres"` with a `HYPERDRIVE` binding, as the host's Workers have it (client-environment.ts
   * `hostMode`): the registry is the database's `registry` schema and each client its own schema.
   */
  COS_REGISTRY?: string;
  HYPERDRIVE?: HyperdriveLike;
  BLOBS: R2Bucket;
  /** Where exports are kept (a removed client's for 90 days, by the bucket's lifecycle rule). */
  EXPORTS: R2Bucket;
  OAUTH_KV?: KVNamespace;
  VECTORIZE?: Vectorize;
  COS_HOST_ENVIRONMENT?: string;
  COS_OPERATOR_TOKEN?: string;
  /**
   * The runner's `WorkspaceTransfer` (stage 87 step 11): a service binding whose props the deploy
   * engine fixes (`operatorCallerProps`). Absent on an operator's Worker deployed before.
   */
  RUNNER_WORKSPACE?: WorkspaceTransferRpc;
}

/** The shortest operator token accepted: `cos` makes 43 characters (32 random bytes). */
export const OPERATOR_TOKEN_MIN = 32;
/** The operator token's secret, set by `cos` on the operator's Worker at each command. */
export const OPERATOR_TOKEN_VAR = "COS_OPERATOR_TOKEN";

/** How many objects one call of a page action handles: inside one invocation's subrequests. */
export const OPERATOR_PAGE = 200;

class OperatorError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

const encoder = new TextEncoder();

function sameToken(given: string, own: string): boolean {
  const a = encoder.encode(given);
  const b = encoder.encode(own);
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

function authorised(request: Request, env: OperatorEnv): boolean {
  const own = env.COS_OPERATOR_TOKEN;
  if (typeof own !== "string" || own.length < OPERATOR_TOKEN_MIN) return false;
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer (\S+)$/.exec(header);
  return match ? sameToken(match[1] as string, own) : false;
}

const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

/** The client a call names, once the registry has it in this deployment's environment. */
async function clientOf(env: OperatorEnv, id: unknown) {
  const problem = clientIdProblem(id);
  if (problem) throw new OperatorError(`not a client id: ${problem}`);
  const record = await readClient(registryOf(env), id as ClientId);
  if (!record || record.environment !== env.COS_HOST_ENVIRONMENT) {
    throw new OperatorError(`no client ${id} in this deployment's registry`, 404);
  }
  return record;
}

/** An export's key in the exports bucket: `<client>/<generation>/<stamp>`, checked. */
function exportKeyOf(
  client: { id: string; secretGeneration: string | null },
  key: unknown,
): string {
  if (typeof key !== "string" || !/^[a-z0-9-]+\/[0-9a-f]{32}\/\d{8}T\d{6}Z$/.test(key)) {
    throw new OperatorError("an export's key is <client>/<generation>/<YYYYMMDDTHHMMSSZ>");
  }
  if (!key.startsWith(`${client.id}/${client.secretGeneration}/`)) {
    throw new OperatorError("that export is not this client's");
  }
  return key;
}

async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
}

type Body = Record<string, unknown> & { action?: string; client?: string };

/** The fleet's database: refused unless the switch and its binding are both there. */
function postgresOf(env: OperatorEnv) {
  if (env.COS_REGISTRY !== "postgres") {
    throw new OperatorError(
      `COS_REGISTRY is not "postgres" (${JSON.stringify(env.COS_REGISTRY ?? null)})`,
      503,
    );
  }
  if (!env.HYPERDRIVE)
    throw new OperatorError('COS_REGISTRY is "postgres" with no HYPERDRIVE binding', 503);
  return hyperdriveConnection(env.HYPERDRIVE);
}

/** The registry as the writers read it: the registry's schema. */
function registryOf(env: OperatorEnv): RegistryStatements {
  return registryStatements(registryDb(postgresOf(env)));
}

function bundled(deps: OperatorDeps): NonNullable<OperatorDeps["postgres"]> {
  if (!deps.postgres) {
    throw new OperatorError("this operator's Worker does not carry the Postgres baseline", 501);
  }
  return deps.postgres;
}

/** Postgres migrations as `cos` sends them: `[{ name, queries }]`, each query one statement. */
function postgresMigrationsOf(value: unknown): PostgresMigration[] {
  if (value === undefined) return [];
  return migrationsOf(value);
}

/**
 * The actions on a client's database (stage 67 step 11); what has no meaning on Postgres (a place,
 * a bookmark, a restore) is refused with what to do instead. Returns undefined for an action on the
 * shared stores, the workspace or the exports bucket.
 */
async function actOnDatabase(env: OperatorEnv, body: Body, deps: OperatorDeps): Promise<unknown> {
  const connection = postgresOf(env);
  switch (body.action) {
    case "health":
      return { ok: true, environment: env.COS_HOST_ENVIRONMENT ?? null, database: "postgres" };
    case "prepare-database": {
      // Once, before the fleet takes traffic (the deploy, step 12): the role's empty default path,
      // the extensions schema and the registry's schema from the bundled registry.sql.
      return prepareFleetDatabase(connection, bundled(deps).registrySql);
    }
    case "level": {
      const client = await clientOf(env, body.client);
      const { baseline } = bundled(deps);
      const migrations = postgresMigrationsOf(body.migrations);
      return postgresLevel(
        postgresClientDatabase(connection, client.id),
        expectedVersion(baseline.version, migrations),
      );
    }
    case "place":
      // A schema has no place: the database is where the fleet's Postgres is.
      return { locationHint: null, at: 0, first: false, differs: false };
    case "migrate": {
      // `cos client add` and `cos fleet upgrade`: the schema made from the bundled baseline when it
      // is not there (one transaction, its version the baseline's), then the files after the
      // baseline it has not recorded, all in one transaction or none.
      const client = await clientOf(env, body.client);
      const { baseline } = bundled(deps);
      const migrations = postgresMigrationsOf(body.migrations);
      const db = postgresClientDatabase(connection, client.id);
      const level = await postgresLevel(db, baseline.version);
      const made: string[] = [];
      if (level.schemaVersion === null) {
        await createClientSchema(connection, client.id, baseline);
        made.push(`baseline ${baseline.version}`);
      }
      const report = await migrateClientSchema(db, migrations, {
        expected: expectedVersion(baseline.version, migrations),
      });
      return { ...report, applied: [...made, ...report.applied] };
    }
    case "bookmark":
    case "restore":
      throw new OperatorError(
        "a fleet on Postgres has no bookmark per client: take the provider's backup of the database (a Neon branch or snapshot) before an update, and restore from it",
      );
    case "query": {
      // Reads only, enforced by the database: a READ ONLY transaction refuses any write.
      const client = await clientOf(env, body.client);
      if (typeof body.sql !== "string") throw new OperatorError("a statement is needed");
      const params = Array.isArray(body.params) ? body.params : [];
      const reader = postgresClientDatabase(connection, client.id).readOnly?.();
      if (!reader) throw new OperatorError("this handle has no read-only twin", 500);
      const result = await reader.query.executeQuery(CompiledQuery.raw(body.sql, params));
      return { results: result.rows };
    }
    case "export-db-part": {
      const client = await clientOf(env, body.client);
      const key = exportKeyOf(client, body.exportKey);
      const { part, next } = await exportSchemaPart(
        postgresClientDatabase(connection, client.id),
        (body.cursor as SchemaExportCursor | null) ?? null,
      );
      const text = JSON.stringify(part);
      const bytes = encoder.encode(text);
      const path = `${key}/database/${String(part.index).padStart(6, "0")}.json`;
      await env.EXPORTS.put(path, bytes);
      return {
        index: part.index,
        last: part.last,
        statements: part.tables.length,
        sha256: await sha256Hex(bytes.buffer as ArrayBuffer),
        path,
        next,
        ...(part.counts ? { counts: part.counts } : {}),
        ...(part.source ? { source: part.source } : {}),
      };
    }
    case "import-db-part": {
      const client = await clientOf(env, body.client);
      const { baseline } = bundled(deps);
      return importSchemaPart(connection, client.id, body.part as SchemaExportPart, {
        baseline,
        migrations: postgresMigrationsOf(body.migrations),
      });
    }
    case "rebuild-views":
      throw new OperatorError(
        "the record views of a client on Postgres are made by the reconciler (stage 67 step 7), not built yet",
        501,
      );
    case "requeue-embeddings": {
      const client = await clientOf(env, body.client);
      const db = postgresClientDatabase(connection, client.id);
      const counted = await db.query.executeQuery<{ n: number }>(
        CompiledQuery.raw("SELECT count(*)::bigint AS n FROM core_embedding"),
      );
      await db.batch([
        CompiledQuery.raw(
          "INSERT INTO core_embedding_queue (object_type, record_id, queued_at) SELECT object_type, record_id, $1 FROM core_embedding ON CONFLICT DO NOTHING",
          [new Date().toISOString()],
        ),
        CompiledQuery.raw("DELETE FROM core_embedding"),
      ]);
      return { queued: Number(counted.rows[0]?.n ?? 0) };
    }
    case "erase-db":
      // The schema goes with the client's registry rows, in one transaction, at the removal's
      // last step (`remove-client`): a crash never leaves rows naming no schema, or a schema no
      // row names. The client is `moving` meanwhile, served nowhere.
      await clientOf(env, body.client);
      return { ok: true, deferred: "remove-client" };
    case "remove-client": {
      const client = await clientOf(env, body.client);
      return { removed: await removePostgresClient(connection, client.id) };
    }
    default:
      return undefined;
  }
}

/** What the operator's Worker is given beside its env: what packages/db cannot import itself. */
export interface OperatorDeps {
  /**
   * The baseline a client's schema is made from and the registry's `registry.sql`, bundled into
   * the operator's Worker (apps/operator `postgres-files.ts`) because a Worker reads no file.
   */
  postgres?: { baseline: PostgresBaseline; registrySql: string };
}

async function act(env: OperatorEnv, body: Body, deps: OperatorDeps): Promise<unknown> {
  const answer = await actOnDatabase(env, body, deps);
  if (answer !== undefined) return answer;
  switch (body.action) {
    case "export-files-page": {
      const client = await clientOf(env, body.client);
      const key = exportKeyOf(client, body.exportKey);
      const prefix = clientKeyPrefix(client.id);
      const listed = await env.BLOBS.list({
        prefix,
        limit: OPERATOR_PAGE,
        ...(typeof body.cursor === "string" ? { cursor: body.cursor } : {}),
      });
      const files: { key: string; size: number; sha256: string }[] = [];
      for (const object of listed.objects) {
        const own = object.key.slice(prefix.length);
        const got = await env.BLOBS.get(object.key);
        if (!got) continue;
        const bytes = await got.arrayBuffer();
        await env.EXPORTS.put(`${key}/files/${own}`, bytes, {
          ...(got.httpMetadata ? { httpMetadata: got.httpMetadata } : {}),
        });
        files.push({ key: own, size: bytes.byteLength, sha256: await sha256Hex(bytes) });
      }
      return { files, next: listed.truncated ? listed.cursor : null };
    }
    case "export-workspace-page": {
      // A page of the client's extension workspace (stage 87 step 11) into the exports bucket,
      // under `<key>/workspace/<path>`, while the client is `moving`: the runner refuses otherwise.
      const client = await clientOf(env, body.client);
      const key = exportKeyOf(client, body.exportKey);
      const cursor = typeof body.cursor === "string" ? body.cursor : null;
      const page = await workspaceOf(env).exportPage(client.id, cursor);
      const files: { path: string; size: number; sha256: string }[] = [];
      for (const file of page.files) {
        const problem = transferPathProblem(file.path);
        if (problem) throw new OperatorError(`the workspace answered ${problem}`, 500);
        await env.EXPORTS.put(`${key}/workspace/${file.path}`, file.bytes);
        files.push({
          path: file.path,
          size: file.bytes.byteLength,
          sha256: await sha256Hex(file.bytes.slice().buffer as ArrayBuffer),
        });
      }
      return { files, next: page.next, ...(page.flags ? { flags: page.flags } : {}) };
    }
    case "import-workspace-page": {
      // Files (base64) and, last, the flags into the client's extension workspace (stage 87
      // step 11), while the client is paused and imported: the runner refuses otherwise.
      const client = await clientOf(env, body.client);
      const given = Array.isArray(body.files) ? body.files : [];
      const files = given.map((file: { path?: unknown; base64?: unknown }) => {
        const problem = transferPathProblem(file?.path);
        if (problem) throw new OperatorError(problem);
        if (typeof file.base64 !== "string") throw new OperatorError(`${file.path}: no base64`);
        return { path: file.path as string, bytes: fromBase64(file.base64) };
      });
      let flags: WorkspaceFlags | undefined;
      if (body.flags !== undefined) {
        const problem = flagsProblem(body.flags);
        if (problem) throw new OperatorError(problem);
        flags = body.flags as WorkspaceFlags;
      }
      return workspaceOf(env).importPage(client.id, { files, ...(flags ? { flags } : {}) });
    }
    case "export-manifest": {
      const client = await clientOf(env, body.client);
      const key = exportKeyOf(client, body.exportKey);
      if (!body.manifest || typeof body.manifest !== "object") {
        throw new OperatorError("a manifest is an object");
      }
      await env.EXPORTS.put(`${key}/manifest.json`, JSON.stringify(body.manifest, null, 2));
      return { path: `${key}/manifest.json` };
    }
    case "export-list": {
      const client = await clientOf(env, body.client);
      const key = exportKeyOf(client, body.exportKey);
      const listed = await env.EXPORTS.list({
        prefix: `${key}/`,
        limit: 1000,
        ...(typeof body.cursor === "string" ? { cursor: body.cursor } : {}),
      });
      return {
        keys: listed.objects.map((o) => ({ path: o.key, size: o.size })),
        next: listed.truncated ? listed.cursor : null,
      };
    }
    case "secrets-export": {
      const client = await clientOf(env, body.client);
      return exportClientSecrets({ ...env, REGISTRY: registryOf(env) }, client);
    }
    case "files-delete-page": {
      const client = await clientOf(env, body.client);
      const listed = await env.BLOBS.list({ prefix: clientKeyPrefix(client.id), limit: 1000 });
      const keys = listed.objects.map((o) => o.key);
      if (keys.length) await env.BLOBS.delete(keys);
      return { deleted: keys.length, more: listed.truncated };
    }
    case "kv-delete-page": {
      const client = await clientOf(env, body.client);
      if (!env.OAUTH_KV) return { deleted: 0, more: false };
      const listed = await env.OAUTH_KV.list({
        prefix: clientKeyPrefix(client.id),
        limit: OPERATOR_PAGE,
      });
      for (const key of listed.keys) await env.OAUTH_KV.delete(key.name);
      return { deleted: listed.keys.length, more: !listed.list_complete };
    }
    case "vectors-delete-page": {
      const client = await clientOf(env, body.client);
      if (!env.VECTORIZE) return { deleted: 0, more: false };
      const { dimensions } = await env.VECTORIZE.describe();
      const found = await env.VECTORIZE.query(new Array(dimensions).fill(1), {
        namespace: client.id,
        topK: 100,
        returnValues: false,
        returnMetadata: "none",
      });
      const ids = found.matches.map((m) => m.id);
      if (ids.length) await env.VECTORIZE.deleteByIds(ids);
      return { deleted: ids.length, more: ids.length > 0 };
    }
    default:
      throw new OperatorError("no such action", 404);
  }
}

/** The runner's `WorkspaceTransfer`, or a refusal naming what to do when it is not bound. */
function workspaceOf(env: OperatorEnv): WorkspaceTransferRpc {
  if (!env.RUNNER_WORKSPACE) {
    throw new OperatorError(
      "this operator's Worker does not bind the runner's workspace (RUNNER_WORKSPACE): deploy the release again",
      501,
    );
  }
  return env.RUNNER_WORKSPACE;
}

function fromBase64(text: string): Uint8Array {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function migrationsOf(value: unknown): Migration[] {
  if (
    !Array.isArray(value) ||
    !value.every(
      (m) =>
        m &&
        typeof m.name === "string" &&
        /^[\w.-]+$/.test(m.name) &&
        Array.isArray(m.queries) &&
        m.queries.every((q: unknown) => typeof q === "string"),
    )
  ) {
    throw new OperatorError("migrations are [{ name, queries }]");
  }
  return value as Migration[];
}

/** `/files/<client>/<key>`: a client's file, read for an export or written by an import. */
async function file(request: Request, env: OperatorEnv, rest: string): Promise<Response> {
  const slash = rest.indexOf("/");
  if (slash < 1) throw new OperatorError("/files/<client>/<key>");
  const client = await clientOf(env, rest.slice(0, slash));
  let stored: string;
  try {
    stored = clientKey(client.id, decodeURIComponent(rest.slice(slash + 1)));
  } catch (error) {
    throw new OperatorError(`not a key of the client's: ${(error as Error).message}`);
  }
  if (request.method === "PUT") {
    const bytes = await request.arrayBuffer();
    const type = request.headers.get("content-type");
    await env.BLOBS.put(stored, bytes, type ? { httpMetadata: { contentType: type } } : undefined);
    return json({ key: stored.slice(clientKeyPrefix(client.id).length), size: bytes.byteLength });
  }
  if (request.method === "GET") {
    const got = await env.BLOBS.get(stored);
    if (!got) return json({ error: "no such file" }, 404);
    return new Response(got.body, {
      headers: { "content-type": got.httpMetadata?.contentType ?? "application/octet-stream" },
    });
  }
  return json({ error: "GET or PUT" }, 405);
}

/** `/exports/<client>/<generation>/<stamp>/<path>`: a kept export's file, read for `--out`. */
async function exported(request: Request, env: OperatorEnv, rest: string): Promise<Response> {
  if (request.method !== "GET") return json({ error: "GET" }, 405);
  const parts = rest.split("/");
  const client = await clientOf(env, parts[0]);
  exportKeyOf(client, parts.slice(0, 3).join("/"));
  if (parts.length < 4 || parts.slice(3).some((p) => p === "" || p === "." || p === "..")) {
    throw new OperatorError("/exports/<export key>/<path>");
  }
  const got = await env.EXPORTS.get(rest);
  if (!got) return json({ error: "no such file" }, 404);
  return new Response(got.body);
}

/** The operator's Worker's `fetch`. */
export async function operatorFetch(
  request: Request,
  env: OperatorEnv,
  deps: OperatorDeps = {},
): Promise<Response> {
  if (!authorised(request, env)) return json({ error: "not the operator" }, 401);
  const url = new URL(request.url);
  try {
    if (url.pathname.startsWith("/files/")) {
      return await file(request, env, url.pathname.slice("/files/".length));
    }
    if (url.pathname.startsWith("/exports/")) {
      return await exported(request, env, url.pathname.slice("/exports/".length));
    }
    if (url.pathname !== "/op" || request.method !== "POST") return json({ error: "no" }, 404);
    if (env.COS_HOST_ENVIRONMENT !== "live" && env.COS_HOST_ENVIRONMENT !== "staging") {
      return json({ error: "COS_HOST_ENVIRONMENT is not set" }, 503);
    }
    const body = (await request.json()) as Body;
    return json(await act(env, body, deps));
  } catch (error) {
    const status = error instanceof OperatorError ? error.status : 500;
    // The message of a failure: names and counts, never a value of a secret (none passes here
    // but in `secrets-export`'s answer).
    return json({ error: error instanceof Error ? error.message : String(error) }, status);
  }
}
