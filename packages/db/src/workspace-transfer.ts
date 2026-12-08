// A client's extension workspace carried by `cos client export` and brought back by `cos client
// import` (stage 87 step 11; ADR 0615, amended 2026-12-03). The workspace is a Durable Object of
// the runner (`ExtensionWorkspace`, one per client): its git repositories and working copies under
// `/extensions/<id>/`, and two flags per extension (ejected, edited since its last commit). The
// operator's Worker does not bind it: it calls the runner's `WorkspaceTransfer` entrypoint, whose
// binding carries the operator's props, and that entrypoint calls the client's workspace with a
// proof of one transfer.
//
// A transfer is admitted only while the client is held still: an export while the client is
// `moving` (served nowhere, as for its database and files), an import while it is `paused` and
// was added as imported, is part-way through its `cos client import` and has never been served
// (`first_served_at`, registry migration 1738). Nothing else of the
// client's runs then: every other call of its objects is refused as before (`refreshOnEachCall`).
//
// Exported as `@composable-os/db/workspace-transfer`.
import { isObjectName, objectNameParts } from "./client-bindings.ts";
import { postgresRegistryOf, registryKind } from "./client-environment.ts";
import {
  generationPart,
  hostBindingKey,
  isPropsProof,
  OPERATOR_CALLER,
  PROOF,
} from "./client-proofs.ts";
import {
  hasPostgresUnfinishedOperation,
  readPostgresClient,
  readPostgresFirstServed,
} from "./postgres-fleet.ts";
import { type ClientId, type ClientRecord, clientIdProblem } from "./registry.ts";
import { readClient, unfinishedOperation } from "./registry-writes.ts";

/** Which way a transfer goes. */
export type TransferDirection = "export" | "import";

/** The status a client is in for each direction: held still, never served meanwhile. */
export const TRANSFER_STATUS = Object.freeze({ export: "moving", import: "paused" } as const);

/** The name the client's workspace has (`<client>:<proof>:workspace`), as the runner opens it. */
export const WORKSPACE_OBJECT = "workspace";

/** One file of the workspace, by its path under the workspace's root (`extensions/<id>/…`). */
export interface TransferFile {
  path: string;
  bytes: Uint8Array;
}

/** What the workspace keeps beside its files: which extensions were ejected, and edited since. */
export interface WorkspaceFlags {
  /** Extension id → when it was ejected. */
  ejected: Record<string, string>;
  /** Extension id → whether its working copy differs from its last commit. */
  dirty: Record<string, boolean>;
}

/** One page of an export: its files, the cursor of the next page (null at the end), the flags. */
export interface WorkspaceExportPage {
  files: TransferFile[];
  next: string | null;
  /** On the first page only. */
  flags?: WorkspaceFlags;
}

/** One call of an import: some files, and (on the last call) the flags. */
export interface WorkspaceImportInput {
  files?: TransferFile[];
  flags?: WorkspaceFlags;
}

/** What the runner's `WorkspaceTransfer` entrypoint offers the operator's Worker. */
export interface WorkspaceTransferRpc {
  exportPage(client: string, cursor: string | null): Promise<WorkspaceExportPage>;
  importPage(client: string, input: WorkspaceImportInput): Promise<{ written: number }>;
}

/** At most this many files in one page, and about this many bytes (inside Workers RPC's 32 MiB). */
export const TRANSFER_PAGE_FILES = 200;
export const TRANSFER_PAGE_BYTES = 8 * 1024 * 1024;
/**
 * The largest file a transfer carries: one file goes in one call whole, and a call is at most
 * 32 MiB (Workers RPC); an import sends it as base64 in one request. A larger file is refused,
 * naming it, before anything of the page is carried.
 */
export const TRANSFER_FILE_MAX_BYTES = 24 * 1024 * 1024;

/** Why a file of `size` bytes at `path` is not carried, or null. */
export function transferSizeProblem(path: string, size: number): string | null {
  if (size <= TRANSFER_FILE_MAX_BYTES) return null;
  const mib = (size / (1024 * 1024)).toFixed(1);
  return `${path} is ${mib} MiB: a workspace file over ${TRANSFER_FILE_MAX_BYTES / (1024 * 1024)} MiB is not carried (one call of Workers RPC holds at most 32 MiB); take it out of the extension, commit, and export again`;
}

const EXTENSION_ID = /^[a-z][a-z0-9]{1,29}$/;

/**
 * Why `path` is not a path a transfer carries, or null: `extensions/<id>/<rest>`, with no empty,
 * `.` or `..` part. `.git` is carried (the repository is the history).
 */
export function transferPathProblem(path: unknown): string | null {
  if (typeof path !== "string" || path.length === 0 || path.length > 1024) {
    return "a path is a string of 1 to 1024 characters";
  }
  const parts = path.split("/");
  if (parts[0] !== "extensions" || parts.length < 3) return `${path} is not under extensions/<id>/`;
  if (!EXTENSION_ID.test(parts[1] as string)) return `${path} does not name an extension id`;
  if (parts.some((part) => part === "" || part === "." || part === "..")) {
    return `${path} has an empty, . or .. part`;
  }
  return null;
}

/** Why `flags` are not a workspace's flags, or null. */
export function flagsProblem(flags: unknown): string | null {
  if (!flags || typeof flags !== "object") return "flags are { ejected, dirty }";
  const { ejected, dirty } = flags as Record<string, unknown>;
  if (!ejected || typeof ejected !== "object" || !dirty || typeof dirty !== "object") {
    return "flags are { ejected, dirty }";
  }
  for (const [id, at] of Object.entries(ejected)) {
    if (!EXTENSION_ID.test(id) || typeof at !== "string")
      return `ejected ${id} is not an id's date`;
  }
  for (const [id, value] of Object.entries(dirty)) {
    if (!EXTENSION_ID.test(id) || typeof value !== "boolean") return `dirty ${id} is not a flag`;
  }
  return null;
}

/** Whether `props` are the operator's Worker's binding's (the deploy fixes them). */
export function isOperatorCaller(props: unknown, env: object): boolean {
  if (!props || typeof props !== "object") return false;
  const { caller, proof } = props as { caller?: unknown; proof?: unknown };
  return caller === OPERATOR_CALLER.caller && isPropsProof(env, proof, PROOF.operatorCaller);
}

/** What a transfer reads of the host: its registry (D1, or Postgres through HYPERDRIVE). */
export interface TransferHost {
  REGISTRY?: D1Database;
  HYPERDRIVE?: Hyperdrive;
  COS_REGISTRY?: string;
  COS_HOST_ENVIRONMENT?: string;
}

/** The three reads a transfer's admission makes of the registry. */
interface TransferReads {
  client(id: ClientId): Promise<ClientRecord | null>;
  /** Whether it has been served; null when there is no such client. */
  firstServed(id: ClientId): Promise<{ served: boolean } | null>;
  importRunning(id: ClientId): Promise<boolean>;
}

/**
 * The registry's reads on D1 (REGISTRY) or on Postgres (`COS_REGISTRY`), or null on a host with no
 * registry. A deployment with both, or on Postgres with no HYPERDRIVE, throws (`registryKind`).
 */
function transferReads(
  host: TransferHost,
  options: { registrySchema?: string },
): TransferReads | null {
  const kind = registryKind(host);
  if (kind === "postgres") {
    const registry = postgresRegistryOf(host, options);
    return {
      client: (id) => readPostgresClient(registry, id),
      firstServed: (id) => readPostgresFirstServed(registry, id),
      importRunning: (id) => hasPostgresUnfinishedOperation(registry, "import", id),
    };
  }
  const d1 = host.REGISTRY;
  if (kind === null || !d1) return null;
  return {
    client: (id) => readClient(d1, id),
    firstServed: async (id) => {
      const row = await d1
        .prepare("SELECT first_served_at FROM registry_clients WHERE id = ?")
        .bind(id)
        .first<{ first_served_at: string | null }>();
      return row ? { served: row.first_served_at !== null } : null;
    },
    importRunning: async (id) => (await unfinishedOperation(d1, "import", id)) !== null,
  };
}

/**
 * The client a transfer names, read from the registry itself (never a cached directory: the
 * operator has just set its status), when it may transfer that way; otherwise why not. On this
 * deployment's environment only.
 */
export async function transferClient(
  host: TransferHost,
  client: unknown,
  direction: TransferDirection,
  options: { registrySchema?: string } = {},
): Promise<{ ok: true; client: ClientRecord } | { ok: false; why: string }> {
  if (direction !== "export" && direction !== "import") {
    return { ok: false, why: "a transfer is an export or an import" };
  }
  const problem = clientIdProblem(client);
  if (problem) return { ok: false, why: `not a client id: ${problem}` };
  const registry = transferReads(host, options);
  if (!registry) return { ok: false, why: "a transfer is a many-client host's only" };
  const record = await registry.client(client as ClientId);
  if (!record || record.environment !== host.COS_HOST_ENVIRONMENT) {
    return { ok: false, why: `no client ${client} on this deployment` };
  }
  const wanted = TRANSFER_STATUS[direction];
  if (record.status !== wanted) {
    return {
      ok: false,
      why: `an ${direction} of the workspace is made only while the client is ${wanted} (${client} is ${record.status})`,
    };
  }
  if (direction === "import") {
    if (!record.imported) {
      return { ok: false, why: `${client} was not added as imported: nothing is imported into it` };
    }
    // Never a client that has been served, even paused again since (`cos client pause`, the
    // update): only a new one, its import still running.
    const served = await registry.firstServed(record.id);
    if (!served || served.served) {
      return { ok: false, why: `${client} has been served: nothing is imported into it` };
    }
    if (!(await registry.importRunning(record.id))) {
      return { ok: false, why: `${client} has no import running: nothing is imported into it` };
    }
  }
  return { ok: true, client: record };
}

/**
 * Whether a transfer call on the object named `stored` is admitted (`ClientObject`): the client
 * may transfer that way now (`transferClient`), the name carries the host's proof for the client's
 * generation, and `proof` is `WorkspaceTransfer`'s for the client, its generation and the
 * direction. Refused with the reason otherwise.
 */
export async function admitTransfer(
  host: object & TransferHost,
  stored: string | undefined,
  proof: unknown,
  direction: TransferDirection,
  options: { registrySchema?: string } = {},
): Promise<{ ok: true; client: ClientRecord } | { ok: false; why: string }> {
  const parts = objectNameParts(stored);
  if (!parts) return { ok: false, why: "this object's name carries no client" };
  const found = await transferClient(host, parts.client, direction, options);
  if (!found.ok) return found;
  const generation = found.client.secretGeneration;
  if (!isObjectName(parts, generation, hostBindingKey(host))) {
    return { ok: false, why: "this object's name is not the host's for its client" };
  }
  if (
    !isPropsProof(
      host,
      proof,
      PROOF.workspaceTransfer,
      parts.client,
      generationPart(generation),
      direction,
    )
  ) {
    return { ok: false, why: "no proof of a transfer" };
  }
  return found;
}
