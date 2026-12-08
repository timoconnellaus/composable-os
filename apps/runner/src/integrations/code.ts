// `codemode:<gatekeeper>` host modules (ADR 0050, ADR 0110): what extension tools and Code Mode
// scripts reach a connected gatekeeper through. The module is the gatekeeper's name; its methods
// are `connections()`, `call(connectionId, resource, method, args)` and `types(connectionId,
// resource)`. Calls go to the connection's integration host as the caller, so the gate, outbound
// approvals and observations apply exactly as for MCP's integration.call. An extension principal
// never owns a personal connection, so extension code reaches org connections only.
import {
  type ActingUser,
  type Actor,
  OperationError,
  type Origin,
  type PendingApproval,
  ROLES,
  type Role,
} from "@composable-os/core";
import { createCrmDb, jsonColumn } from "@composable-os/db";
import { WouldHaveSentError } from "@composable-os/db/client-draft";
import { integrationRuntime } from "./runtime.ts";

export interface GatekeeperCall {
  vendor: string;
  method: string;
  args: unknown[];
  user: ActingUser;
  actor: Actor;
  origin: Origin;
  reason?: string | undefined;
  /** The person's own words (Code Mode in the assistant), for `outbound.message` (ADR 0238). */
  request?: string | undefined;
}

type Envelope =
  | { ok: true; value: unknown }
  | { ok: false; error: { code: string; message: string } };

interface Row {
  id: string;
  vendor: string;
  scope: string;
  owner_user_id: string;
  status: string;
  title: string;
  /** JSON: text on D1, `jsonb` on Postgres (read with `jsonColumn`). */
  resources: unknown;
}

interface ResourceEntry {
  key: string;
  bindingName: string;
  tsType: string;
}

/** A connection's bound resources as `connections()` lists them. */
function listedResources(resources: unknown): ResourceEntry[] {
  return jsonColumn<ResourceEntry[]>(resources).map((x) => ({
    key: x.key,
    bindingName: x.bindingName,
    tsType: x.tsType,
  }));
}

/** The bound resource a call names, by its key or (case-insensitively) its binding name. */
function findResource(resources: unknown, resource: unknown): ResourceEntry | undefined {
  return jsonColumn<ResourceEntry[]>(resources).find(
    (r) => r.key === resource || r.bindingName.toLowerCase() === String(resource).toLowerCase(),
  );
}

async function usable(env: Env, call: GatekeeperCall): Promise<Row[]> {
  return createCrmDb(env.DB)
    .query.selectFrom("core_integration_connection")
    .select(["id", "vendor", "scope", "owner_user_id", "status", "title", "resources"])
    .where("vendor", "=", call.vendor)
    .where("status", "=", "active")
    .where((eb) => eb.or([eb("scope", "=", "org"), eb("owner_user_id", "=", call.user.id)]))
    .execute();
}

export async function gatekeeperCall(env: Env, call: GatekeeperCall): Promise<unknown> {
  const rows = await usable(env, call);
  if (call.method === "connections") {
    return rows.map((r) => ({ id: r.id, title: r.title, resources: listedResources(r.resources) }));
  }
  const [connectionId, resource, method, args] = call.args as [string, string, string, unknown[]];
  const row = rows.find((r) => r.id === connectionId);
  // `types()` rejects; the other methods answer a forbidden envelope.
  const refuse = (message: string) => {
    if (call.method === "types") throw new Error(message);
    return { ok: false as const, error: { code: "forbidden", message } } satisfies Envelope;
  };
  if (!row) return refuse(`No usable ${call.vendor} connection ${String(connectionId)}`);
  const bound = findResource(row.resources, resource);
  if (!bound) return refuse(`No resource ${String(resource)} on ${row.title}`);
  const runtime = integrationRuntime(env);
  if (call.method === "types") return runtime.types({ connectionId: row.id, resource: bound.key });
  try {
    const value = await runtime.call({
      connectionId: row.id,
      resource: bound.key,
      method: String(method),
      args: Array.isArray(args) ? args : [],
      caller: {
        actor: call.actor,
        userId: call.user.id,
        userName: call.user.name,
        role: call.user.role,
        origin: call.origin,
        reason: call.reason,
        ...(call.request ? { request: call.request } : {}),
      },
    });
    return { ok: true, value } satisfies Envelope;
  } catch (error) {
    return {
      ok: false,
      error: {
        code: gatekeeperErrorCode(error),
        message: error instanceof Error ? error.message : String(error),
      },
    } satisfies Envelope;
  }
}

/** The code of a gatekeeper call refused in a draft scope (stage 87 step 2, ADR 1091). */
export const WOULD_HAVE_SENT = "would_have_sent";

/**
 * A gatekeeper's refusal as a code (ADR 0573). Its approval queue full (`Too many pending
 * actions`: sends waiting for a person) is back-pressure, not the caller's fault: `rate_limited`,
 * which a step retries and which never counts towards an extension's quarantine. The error's own
 * code when it has one (an RPC error loses its other properties, so the message is read too).
 */
export function gatekeeperErrorCode(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (/Too many pending actions/.test(message)) return "rate_limited";
  // Refused in a draft scope (stage 87 step 2): nothing sends from a draft.
  if (error instanceof WouldHaveSentError) return WOULD_HAVE_SENT;
  return (error as { code?: string }).code ?? "integration_error";
}

/** An automation run's cascade position, for the origin of its gatekeeper calls. */
export interface RunAsContext {
  automationId: string;
  runId: string;
  extensionId: string;
  depth: number;
  chain: string[];
  rootEventId: string;
  /** Test mode (ADR 0133): nothing reaches the gatekeeper. */
  test: boolean;
}

/**
 * The org email-send connection an automation's slot is bound to, for its routine mail
 * (ADR 0590): the person who bound it consented to the pack's mail going out from it.
 */
export async function routineMailConnection(
  env: Env,
  automationId: string,
): Promise<{ connectionId: string; resource: string }> {
  const results = await createCrmDb(env.DB)
    .query.selectFrom("core_automation_binding as b")
    .innerJoin("core_integration_connection as c", "c.id", "b.connection_id")
    .innerJoin("core_user as u", "u.id", "c.owner_user_id")
    .select([
      "c.id",
      "c.resources",
      "c.scope",
      "c.status",
      "u.deactivated_at as owner_deactivated_at",
    ])
    .where("b.automation_id", "=", automationId)
    .where("b.gatekeeper", "=", "email-send")
    .where("b.revoked_at", "is", null)
    .orderBy("b.slot")
    .execute();
  for (const row of results) {
    if (row.scope !== "org" || row.status !== "active" || row.owner_deactivated_at) continue;
    const key = jsonColumn<{ key?: unknown }[]>(row.resources)[0]?.key;
    if (typeof key === "string") return { connectionId: row.id, resource: key };
  }
  throw new OperationError(
    "forbidden",
    `No usable org email-send connection is bound to ${automationId}: bind one to send its email`,
  );
}

interface BoundRow extends Row {
  owner_email: string;
  owner_name: string;
  owner_role: string;
  owner_deactivated_at: string | null;
}

/**
 * `codemode:<gatekeeper>` in an automation run (ADR 0170): the connection id a step passes is a
 * declared slot, resolved to the connection a person bound to it. The call is made as that
 * connection's owner (actor `automation`, origin with the automation and run), so personal
 * connections work and outbound actions land in the approval queue with the run's origin: a
 * pending one pauses the run like any other review (the caller records it as pending).
 */
export async function boundGatekeeperCall(
  env: Env,
  call: { vendor: string; method: string; args: unknown[]; run: RunAsContext },
): Promise<{ reply: unknown; pending?: PendingApproval }> {
  const fail = (code: string, message: string) => ({
    reply: { ok: false as const, error: { code, message } },
  });
  const { run } = call;
  const bindings: (BoundRow & { slot: string; gatekeeper: string })[] = await createCrmDb(env.DB)
    .query.selectFrom("core_automation_binding as b")
    .innerJoin("core_integration_connection as c", "c.id", "b.connection_id")
    .innerJoin("core_user as u", "u.id", "c.owner_user_id")
    .select([
      "b.slot",
      "b.gatekeeper",
      "c.id",
      "c.vendor",
      "c.scope",
      "c.owner_user_id",
      "c.status",
      "c.title",
      "c.resources",
      "u.email as owner_email",
      "u.name as owner_name",
      "u.role as owner_role",
      "u.deactivated_at as owner_deactivated_at",
    ])
    .where("b.automation_id", "=", run.automationId)
    .where("b.revoked_at", "is", null)
    .execute();
  const usableRows = bindings.filter((b) => b.gatekeeper === call.vendor);
  if (call.method === "connections") {
    return {
      reply: usableRows.map((r) => ({
        id: r.slot,
        title: r.title,
        resources: listedResources(r.resources),
      })),
    };
  }
  const [slot, resource, method, args] = call.args as [string, string, string, unknown[]];
  const row = usableRows.find((r) => r.slot === slot);
  // `types()` throws; the other methods answer a forbidden envelope.
  const refuse = (message: string) => {
    if (call.method === "types") throw new Error(message);
    return fail("forbidden", message);
  };
  if (!row) {
    return refuse(
      `No ${call.vendor} connection is bound to “${String(slot)}” for ${run.automationId}`,
    );
  }
  if (row.status !== "active" || row.owner_deactivated_at) {
    return refuse(`The connection bound to “${slot}” (${row.title}) is not usable: ${row.status}`);
  }
  const bound = findResource(row.resources, resource);
  if (!bound) return refuse(`No resource ${String(resource)} on ${row.title}`);
  const runtime = integrationRuntime(env);
  if (call.method === "types") {
    return { reply: await runtime.types({ connectionId: row.id, resource: bound.key }) };
  }
  if (run.test) {
    // Test mode writes nothing and sends nothing: the call is described, not made.
    return {
      reply: {
        ok: true,
        value: {
          test: true,
          wouldCall: { slot, connection: row.title, resource: bound.key, method: String(method) },
        },
      },
    };
  }
  const role = (ROLES as readonly string[]).includes(row.owner_role)
    ? (row.owner_role as Role)
    : "viewer";
  try {
    const result = await runtime.call({
      connectionId: row.id,
      resource: bound.key,
      method: String(method),
      args: Array.isArray(args) ? args : [],
      caller: {
        actor: "automation",
        userId: row.owner_user_id,
        userName: row.owner_name,
        role,
        origin: {
          surface: "automation",
          automationId: run.automationId,
          runId: run.runId,
          extensionId: run.extensionId,
          depth: run.depth,
          chain: run.chain,
          rootEventId: run.rootEventId,
        },
        reason: `Automation ${run.automationId} (${slot})`,
      },
    });
    const pending = result.pending[0];
    return {
      reply: { ok: true, value: result } satisfies Envelope,
      ...(pending ? { pending } : {}),
    };
  } catch (error) {
    return fail(gatekeeperErrorCode(error), error instanceof Error ? error.message : String(error));
  }
}
