// Automation run-as operations (ADR 0051, ADR 0170): binding an automation's declared connections
// and withdrawing that consent, and deactivating a person (which revokes every binding on the
// connections they own).
//
// - automation.bindConnection: a person binds a declared slot to a connection they own (personal)
//   or, as an admin, to an org connection. The row records who consented and when. Binding the
//   last slot lifts the "Waiting for connections" pause.
// - automation.bindConnections: an admin binds an org connection to every automation they were
//   shown waiting for one of its kind, in one consent (ADR 2511).
// - automation.unbindConnection: the binder, the connection's owner or an admin withdraws it. The
//   automation waits for connections again and the admins are told.
// - user.deactivate / user.reactivate: admins, humans only. Deactivation revokes the bindings on
//   the person's connections and pauses the automations that used them.

import { z } from "zod";
import {
  type AutomationBinding,
  CONNECTION_REVOKED_PREFIX,
  connectionServes,
  declaredConnections,
  loadBindings,
  revokeBindingsPlan,
  unboundSlots,
  WAITING_FOR_CONNECTIONS,
} from "../automations/bindings.ts";
import { parseSpec } from "../automations/registry.ts";
import { automationIdSchema } from "../automations/schemas.ts";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors.ts";
import { notifyStatements } from "../notifications/send.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { roleHasPermission } from "../principals.ts";
import { inProductWords } from "../product.ts";
import { jsonList } from "../records/common.ts";
import { revokeFeed } from "../staffing/feed.ts";
import { leaveRoster } from "../staffing/leaving.ts";

/** One declared connection of an automation, with its live binding (if any). */
export const automationConnectionViewSchema = z.object({
  slot: z.string(),
  gatekeeper: z.string(),
  purpose: z.string(),
  binding: z
    .object({
      connectionId: z.string(),
      connectionTitle: z.string(),
      scope: z.enum(["personal", "org"]),
      status: z.string(),
      ownerUserId: z.string(),
      ownerName: z.string().nullable(),
      boundBy: z.string(),
      boundByName: z.string().nullable(),
      boundAt: z.string(),
    })
    .nullable(),
  /** The last revoked binding of the slot (shown as "Revoked … because …"), when unbound. */
  revoked: z
    .object({
      connectionTitle: z.string().nullable(),
      revokedAt: z.string(),
      revokedByName: z.string().nullable(),
      reason: z.string().nullable(),
    })
    .nullable(),
});
export type AutomationConnectionView = z.infer<typeof automationConnectionViewSchema>;

const bindingOutput = z.object({
  id: z.string(),
  pausedReason: z.string().nullable(),
  connections: z.array(automationConnectionViewSchema),
});

const slotSchema = z
  .string()
  .regex(/^[a-z][a-zA-Z0-9]{0,39}$/)
  .describe("The connection id the automation declares (`connections[].id`)");

async function loadAutomationRow(ctx: HandlerContext, id: string) {
  const row = await ctx.db
    .selectFrom("core_automations")
    .select(["id", "label", "spec", "paused_reason", "removed_at"])
    .where("id", "=", id)
    .executeTakeFirst();
  const spec = row ? parseSpec(row.spec) : null;
  if (!row || !spec) throw new NotFoundError("automation", id);
  if (row.removed_at) {
    throw new ValidationError(`${id} was removed from its extension`, { id });
  }
  return { row, spec };
}

/** The declared slots of an automation with their bindings, for automation.get and these ops. */
export async function connectionViews(
  ctx: Pick<HandlerContext, "db">,
  automationId: string,
  declared: readonly { id: string; gatekeeper: string; purpose: string }[],
  preloaded?: readonly AutomationBinding[],
): Promise<AutomationConnectionView[]> {
  if (!declared.length) return [];
  const bindings = preloaded ?? (await loadBindings(ctx.db, [automationId]));
  const connectionIds = [...new Set(bindings.map((b) => b.connectionId))];
  const connections = connectionIds.length
    ? await ctx.db
        .selectFrom("core_integration_connection")
        .select(["id", "title", "scope", "status", "owner_user_id"])
        .where("id", "in", jsonList(connectionIds))
        .execute()
    : [];
  const userIds = [
    ...new Set([
      ...bindings.flatMap((b) => [b.boundBy, b.revokedBy].filter((v): v is string => !!v)),
      ...connections.map((c) => c.owner_user_id),
    ]),
  ];
  const users = userIds.length
    ? await ctx.db
        .selectFrom("core_user")
        .select(["id", "name"])
        .where("id", "in", jsonList(userIds))
        .execute()
    : [];
  const name = (id: string | null) => (id ? (users.find((u) => u.id === id)?.name ?? null) : null);
  return declared.map((d) => {
    const live = bindings.find((b) => b.slot === d.id && b.revokedAt === null);
    const last = bindings.find((b) => b.slot === d.id && b.revokedAt !== null);
    const connection = live ? connections.find((c) => c.id === live.connectionId) : undefined;
    return {
      slot: d.id,
      gatekeeper: d.gatekeeper,
      purpose: d.purpose,
      binding:
        live && connection
          ? {
              connectionId: connection.id,
              connectionTitle: connection.title,
              scope: connection.scope,
              status: connection.status,
              ownerUserId: connection.owner_user_id,
              ownerName: name(connection.owner_user_id),
              boundBy: live.boundBy,
              boundByName: name(live.boundBy),
              boundAt: live.boundAt,
            }
          : null,
      revoked:
        !live && last?.revokedAt
          ? {
              connectionTitle: connections.find((c) => c.id === last.connectionId)?.title ?? null,
              revokedAt: last.revokedAt,
              revokedByName: name(last.revokedBy),
              reason: last.revokeReason,
            }
          : null,
    };
  });
}

/** The connection, when this person may let an automation use it. */
async function bindable(ctx: HandlerContext, connectionId: string) {
  const connection = await ctx.db
    .selectFrom("core_integration_connection")
    .select(["id", "vendor", "scope", "owner_user_id", "status", "title"])
    .where("id", "=", connectionId)
    .executeTakeFirst();
  if (!connection) throw new NotFoundError("connection", connectionId);
  if (connection.scope === "personal" && connection.owner_user_id !== ctx.user.id) {
    throw new ForbiddenError("You can bind only your own personal connections", {
      connectionId: connection.id,
    });
  }
  if (connection.scope === "org" && !roleHasPermission(ctx.user.role, "integrations:manage")) {
    throw new ForbiddenError("Only an admin can bind an org connection to an automation", {
      connectionId: connection.id,
    });
  }
  if (connection.status !== "active") {
    throw new ConflictError(`${connection.title} is ${connection.status}; reconnect it first`, {
      connectionId: connection.id,
    });
  }
  return connection;
}

/**
 * Binds `slots` of one automation to the connection, and lets it run once nothing is unbound. One
 * stopped by a revoked connection stays stopped, unless `resume`: an admin's yes to all of them.
 */
function bindSlots(
  ctx: HandlerContext,
  {
    row,
    spec,
  }: {
    row: { id: string; paused_reason: string | null };
    spec: Parameters<typeof unboundSlots>[0];
  },
  slots: readonly { id: string; gatekeeper: string; purpose: string }[],
  connection: { id: string },
  before: readonly AutomationBinding[],
  resume = false,
): { bindings: AutomationBinding[]; pausedReason: string | null } {
  const consent = {
    connection_id: connection.id,
    bound_by: ctx.user.id,
    bound_at: ctx.now,
    revoked_at: null,
    revoked_by: null,
    revoke_reason: null,
  };
  const change: { was: Record<string, string | null>; is: Record<string, string> } = {
    was: {},
    is: {},
  };
  let bindings = [...before];
  for (const slot of slots) {
    const previous = before.find((b) => b.slot === slot.id);
    const asked = { gatekeeper: slot.gatekeeper, purpose: slot.purpose };
    ctx.write(
      ctx.db
        .insertInto("core_automation_binding")
        .values({ automation_id: row.id, slot: slot.id, ...asked, ...consent })
        .onConflict((oc) =>
          oc.columns(["automation_id", "slot"]).doUpdateSet({ ...asked, ...consent }),
        ),
    );
    bindings = [
      ...bindings.filter((b) => b.slot !== slot.id),
      {
        automationId: row.id,
        slot: slot.id,
        ...asked,
        connectionId: connection.id,
        boundBy: ctx.user.id,
        boundAt: ctx.now,
        revokedAt: null,
        revokedBy: null,
        revokeReason: null,
      },
    ];
    change.was[`connection:${slot.id}`] =
      previous && previous.revokedAt === null ? previous.connectionId : null;
    change.is[`connection:${slot.id}`] = connection.id;
  }
  let pausedReason = row.paused_reason;
  const lifts = resume
    ? waitsForConnections(pausedReason)
    : pausedReason === WAITING_FOR_CONNECTIONS;
  if (lifts && !unboundSlots(spec, bindings).length) {
    ctx.write(
      ctx.db
        .updateTable("core_automations")
        .set({ paused_reason: null, paused_at: null, updated_at: ctx.now })
        .where("id", "=", row.id)
        .where("paused_reason", "=", pausedReason),
    );
    pausedReason = null;
  }
  ctx.recordChange({
    object: "automation",
    id: row.id,
    action: "update",
    before: change.was,
    after: change.is,
  });
  return { bindings, pausedReason };
}

export const automationBindConnection = defineOperation({
  name: "automation.bindConnection",
  description:
    "Bind one connection an automation declares (its `connections[].id`) to a connection: one " +
    "you own, or an org connection (admins). This is your consent that the automation's steps " +
    "use it as the connection's owner; it is recorded and can be withdrawn. Binding the last " +
    "declared connection lets a waiting automation run. People only.",
  input: z.object({ id: automationIdSchema, slot: slotSchema, connectionId: z.string().max(64) }),
  output: bindingOutput,
  permission: "records:write",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const { row, spec } = await loadAutomationRow(ctx, input.id);
    const declared = declaredConnections(spec);
    const slot = declared.find((c) => c.id === input.slot);
    if (!slot) {
      throw new ValidationError(
        `${input.id} declares no connection “${input.slot}” (it declares ${
          declared.map((c) => c.id).join(", ") || "none"
        })`,
        { field: "slot" },
      );
    }
    const connection = await bindable(ctx, input.connectionId);
    if (!connectionServes(connection.vendor, slot.gatekeeper)) {
      throw new ValidationError(
        `“${slot.id}” needs a ${slot.gatekeeper} connection; ${connection.title} is ${connection.vendor}`,
        { field: "connectionId" },
      );
    }
    const before = await loadBindings(ctx.db, [row.id]);
    const { bindings, pausedReason } = bindSlots(ctx, { row, spec }, [slot], connection, before);
    return {
      id: row.id,
      pausedReason,
      connections: await connectionViews(ctx, row.id, declared, bindings),
    };
  },
});

export const automationBindConnections = defineOperation({
  name: "automation.bindConnections",
  description:
    "Let several automations use one org connection in a single consent: each one named gets the " +
    "connection for every slot of its kind that has none (the business's own address for every email " +
    "waiting for one), and one left with nothing unbound runs again. Slots already bound are left " +
    "alone. Pass the automations the person was shown (`routineMail.get`'s `unconnected`). Each " +
    "consent is recorded on its automation and can be withdrawn there. Admins only. People only.",
  input: z.object({
    connectionId: z.string().max(64),
    ids: z.array(automationIdSchema).min(1).max(200),
  }),
  output: z.object({
    bound: z.array(z.string()).describe("The automations that got the connection"),
  }),
  permission: "integrations:manage",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const connection = await bindable(ctx, input.connectionId);
    if (connection.scope !== "org") {
      throw new ValidationError("Only an org connection can be given to several automations", {
        field: "connectionId",
      });
    }
    const ids = [...new Set(input.ids)];
    const rows = await ctx.db
      .selectFrom("core_automations")
      .select(["id", "spec", "paused_reason"])
      .where("id", "in", jsonList(ids))
      .where("removed_at", "is", null)
      .orderBy("id")
      .execute();
    const missing = ids.find((id) => !rows.some((row) => row.id === id));
    if (missing) throw new NotFoundError("automation", missing);
    const all = await loadBindings(ctx.db, ids);
    const bound: string[] = [];
    for (const row of rows) {
      const spec = parseSpec(row.spec);
      if (!spec) continue;
      const before = all.filter((b) => b.automationId === row.id);
      const slots = unboundSlots(spec, before).filter((slot) =>
        connectionServes(connection.vendor, slot.gatekeeper),
      );
      if (!slots.length) continue;
      bindSlots(ctx, { row, spec }, slots, connection, before, true);
      bound.push(row.id);
    }
    return { bound };
  },
});

export const automationUnbindConnection = defineOperation({
  name: "automation.unbindConnection",
  description:
    "Withdraw the consent that lets an automation use a connection (revoke one binding). The " +
    "automation waits for connections until someone binds another, and the admins are told. " +
    "The person who bound it, the connection's owner or an admin. People only.",
  input: z.object({ id: automationIdSchema, slot: slotSchema }),
  output: bindingOutput,
  permission: "records:write",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const { row, spec } = await loadAutomationRow(ctx, input.id);
    const before = await loadBindings(ctx.db, [row.id]);
    const live = before.find((b) => b.slot === input.slot && b.revokedAt === null);
    if (!live) throw new NotFoundError("binding", `${input.id}:${input.slot}`);
    const connection = await ctx.db
      .selectFrom("core_integration_connection")
      .select(["owner_user_id", "title"])
      .where("id", "=", live.connectionId)
      .executeTakeFirst();
    const admin = roleHasPermission(ctx.user.role, "integrations:manage");
    if (live.boundBy !== ctx.user.id && connection?.owner_user_id !== ctx.user.id && !admin) {
      throw new ForbiddenError(
        "Only the person who bound it, the connection's owner or an admin can revoke it",
      );
    }
    const reason = `${ctx.user.name} revoked ${connection?.title ?? "the connection"}`;
    ctx.write(
      ctx.db
        .updateTable("core_automation_binding")
        .set({ revoked_at: ctx.now, revoked_by: ctx.user.id, revoke_reason: reason })
        .where("automation_id", "=", row.id)
        .where("slot", "=", input.slot)
        .where("revoked_at", "is", null),
      ctx.db
        .updateTable("core_automations")
        .set({ paused_reason: WAITING_FOR_CONNECTIONS, paused_at: ctx.now, updated_at: ctx.now })
        .where("id", "=", row.id)
        .where("paused_reason", "is", null),
    );
    const plan = await notifyStatements(
      ctx.db,
      {
        to: [{ role: "admin" }],
        type: "automation.paused",
        title: `“${inProductWords(row.label)}” is waiting for a connection`,
        body: `${reason}. Bind another connection on the automation page.`,
        link: { kind: "automation", automationId: row.id },
        dedupeKey: `unbound:${row.id}:${input.slot}:${ctx.now}`,
        source: { actor: "human", userId: ctx.user.id, automationId: row.id },
      },
      ctx.now,
    );
    ctx.write(...plan.statements);
    ctx.recordChange({
      object: "automation",
      id: row.id,
      action: "update",
      before: { [`connection:${input.slot}`]: live.connectionId },
      after: { [`connection:${input.slot}`]: null },
    });
    const bindings = before.map((b) =>
      b.slot === input.slot && b.revokedAt === null
        ? { ...b, revokedAt: ctx.now, revokedBy: ctx.user.id, revokeReason: reason }
        : b,
    );
    return {
      id: row.id,
      pausedReason: row.paused_reason ?? WAITING_FOR_CONNECTIONS,
      connections: await connectionViews(ctx, row.id, declaredConnections(spec), bindings),
    };
  },
});

const deactivateOutput = z.object({
  id: z.string(),
  deactivatedAt: z.string().nullable(),
  /** Automations paused because they used one of the person's connections. */
  pausedAutomations: z.array(z.string()),
  /**
   * Their roster (stage 45, ADR 0624): the future shifts and the patterns cleared (each now has
   * nobody on it) and their open offers cancelled.
   */
  roster: z.object({
    shifts: z.number().int(),
    patterns: z.number().int(),
    offers: z.number().int(),
  }),
});

const NO_ROSTER = { shifts: 0, patterns: 0, offers: 0 };

export const userDeactivate = defineOperation({
  name: "user.deactivate",
  description:
    "Deactivate a person who left: they can no longer sign in or act, and every automation " +
    "bound to one of their connections is paused (its binding revoked) with a notice to the " +
    "admins. Admins only; people only. You cannot deactivate yourself or the last admin. Someone " +
    "on future shifts or regular patterns is refused with their count (rule deactivate_confirm) " +
    "and the list: pass confirm with that count and they are taken off each (now with nobody on " +
    "it), their open offers are cancelled and the rosterers are told. Past shifts keep them.",
  input: z.object({
    id: z.string().min(1).max(64).describe("User id (usr_…)"),
    confirm: z
      .number()
      .int()
      .min(0)
      .optional()
      .describe("Their future shifts and patterns, as the refusal counted them"),
  }),
  output: deactivateOutput,
  permission: "users:manage",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const user = await ctx.db
      .selectFrom("core_user")
      .select(["id", "name", "role", "kind", "deactivated_at"])
      .where("id", "=", input.id)
      .executeTakeFirst();
    if (user?.kind !== "human") throw new NotFoundError("user", input.id);
    if (user.id === ctx.user.id) throw new ConflictError("You cannot deactivate yourself");
    if (user.deactivated_at) {
      return {
        id: user.id,
        deactivatedAt: user.deactivated_at,
        pausedAutomations: [],
        roster: NO_ROSTER,
      };
    }
    if (user.role === "admin") {
      const other = await ctx.db
        .selectFrom("core_user")
        .select("id")
        .where("role", "=", "admin")
        .where("id", "<>", user.id)
        .where("deactivated_at", "is", null)
        .executeTakeFirst();
      if (!other) throw new ConflictError("The last admin cannot be deactivated");
    }
    ctx.write(
      ctx.db
        .updateTable("core_user")
        .set({ deactivated_at: ctx.now, updated_at: ctx.now })
        .where("id", "=", user.id),
      // Their sessions end now: the browser's and every device's (ADR 0455), so reactivating
      // the account does not bring an old phone's session back.
      ctx.db.deleteFrom("core_session").where("user_id", "=", user.id),
      ctx.db.deleteFrom("core_device_session").where("user_id", "=", user.id),
      // Their calendar feed (stage 45 step 5, ADR 0628): its address answers as a missing path
      // from this batch on, and stays dead if they are reactivated.
      revokeFeed(ctx.db, user.id),
    );
    // Their future shifts and patterns, confirmed by count (stage 45, ADR 0624).
    const roster = await leaveRoster(ctx, user.id, input.confirm);
    const plan = await revokeBindingsPlan(
      ctx.db,
      { ownerUserId: user.id },
      { reason: `${user.name} was deactivated`, by: ctx.user.id, now: ctx.now },
    );
    ctx.write(...plan.statements);
    ctx.recordChange({
      object: "user",
      id: user.id,
      action: "update",
      before: { deactivatedAt: null },
      after: { deactivatedAt: ctx.now },
    });
    return {
      id: user.id,
      deactivatedAt: ctx.now,
      pausedAutomations: plan.automationIds,
      roster,
    };
  },
});

export const userReactivate = defineOperation({
  name: "user.reactivate",
  description:
    "Let a deactivated person sign in again. Bindings revoked when they were deactivated stay " +
    "revoked: automations need their connections bound again. Admins only; people only.",
  input: z.object({ id: z.string().min(1).max(64) }),
  output: deactivateOutput,
  permission: "users:manage",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const user = await ctx.db
      .selectFrom("core_user")
      .select(["id", "deactivated_at"])
      .where("id", "=", input.id)
      .executeTakeFirst();
    if (!user) throw new NotFoundError("user", input.id);
    if (user.deactivated_at) {
      ctx.write(
        ctx.db
          .updateTable("core_user")
          .set({ deactivated_at: null, updated_at: ctx.now })
          .where("id", "=", user.id),
        // Reactivating brings no calendar feed back (ADR 0628): one made while they were
        // deactivated, by a rotate that raced the deactivation, goes too.
        revokeFeed(ctx.db, user.id),
      );
      ctx.recordChange({
        object: "user",
        id: user.id,
        action: "update",
        before: { deactivatedAt: user.deactivated_at },
        after: { deactivatedAt: null },
      });
    }
    return { id: user.id, deactivatedAt: null, pausedAutomations: [], roster: NO_ROSTER };
  },
});

/** Pause reasons the UI explains with a "bind a connection" action. */
export function waitsForConnections(pausedReason: string | null): boolean {
  return (
    pausedReason === WAITING_FOR_CONNECTIONS ||
    (pausedReason?.startsWith(CONNECTION_REVOKED_PREFIX) ?? false)
  );
}

/** Used by automation.enable: refuses while a declared connection is unbound. */
export async function assertConnectionsBound(
  ctx: Pick<HandlerContext, "db">,
  automationId: string,
  spec: Parameters<typeof unboundSlots>[0],
): Promise<void> {
  if (!declaredConnections(spec).length) return;
  const missing = unboundSlots(spec, await loadBindings(ctx.db, [automationId]));
  if (missing.length) {
    throw new ConflictError(
      `Bind ${missing.map((m) => `“${m.id}”`).join(", ")} before enabling ${automationId}`,
      { slots: missing.map((m) => m.id) },
    );
  }
}

export const automationBindingOperations = [
  automationBindConnection,
  automationBindConnections,
  automationUnbindConnection,
  userDeactivate,
  userReactivate,
] as const;
