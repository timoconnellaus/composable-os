// Where staff work, and managers (stage 186, ADR 2461). A manager is a member of staff with a
// starting set of permissions granted at once: the day-to-day work of a location, and nothing over
// settings, plans or other staff. Each is an ordinary grant an admin sees and takes away one by one
// (ADR 0449), so what a manager may do is never decided here twice. Where an account works limits
// what it changes (user-locations.ts); nothing here changes what it sees.
//
// All three are an admin's and a person's: identity is not AI-configurable.
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import { z } from "zod";
import { ConflictError, NotFoundError, ValidationError } from "../errors.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { parseGrants } from "../pack-roles.ts";
import type { Permission } from "../principals.ts";
import { currentStaffRoles } from "../product.ts";
import { jsonList } from "../records/common.ts";
import { feedRevocations } from "../staffing/feed.ts";
import { rosterPermissions } from "../staffing/rosterers.ts";
import { locationsOf } from "../user-locations.ts";

/**
 * The core permissions a manager starts with: money back and off an order, memberships, people's
 * holds and families, the finance reports to read, checklists and the screens on the wall. Never
 * settings, prices, pay, staff accounts or health answers.
 */
export const MANAGER_GRANTS: readonly Permission[] = [
  "checklists:write",
  "finance:read",
  "orders:discount",
  "orders:refund",
  "people:hold",
  "people:link",
  "screens:control",
  "subscriptions:manage",
];

/** Everything a manager starts with: the core list, and rostering where a pack declares it. */
export async function managerGrants(db: Kysely<CoreDatabase>): Promise<string[]> {
  return [...MANAGER_GRANTS, ...(await rosterPermissions(db))];
}

/** `grants` without what being a manager gave, for an account that stops being one. */
export async function withoutManagerGrants(
  db: Kysely<CoreDatabase>,
  grants: readonly string[],
): Promise<string[]> {
  const theirs = new Set(await managerGrants(db));
  return grants.filter((g) => !theirs.has(g));
}

export async function isManager(db: Kysely<CoreDatabase>, account: string): Promise<boolean> {
  return Boolean(
    await db
      .selectFrom("core_staff_manager")
      .select("account_id")
      .where("account_id", "=", account)
      .executeTakeFirst(),
  );
}

/** The locations asked for, each once and real, or refused. */
export async function checkLocations(
  ctx: Pick<HandlerContext, "db">,
  locations: readonly string[],
  field: string,
): Promise<string[]> {
  const wanted = [...new Set(locations)].sort();
  if (!wanted.length) return [];
  const found = await ctx.db
    .selectFrom("core_location")
    .select("id")
    .where("id", "in", jsonList(wanted))
    .execute();
  const known = new Set(found.map((l) => l.id));
  const unknown = wanted.filter((id) => !known.has(id));
  if (unknown.length) {
    throw new ValidationError("No such location", { field, unknown });
  }
  return wanted;
}

const userId = z.string().min(1).max(64).describe("User id (usr_…)");

async function requireStaff(ctx: HandlerContext, id: string) {
  const row = await ctx.db
    .selectFrom("core_user")
    .select(["id", "role", "pack_role", "granted_permissions"])
    .where("id", "=", id)
    .where("kind", "=", "human")
    .executeTakeFirst();
  if (!row) throw new NotFoundError("user", id);
  return row;
}

const roleWords = z.object({ label: z.string(), description: z.string() });

export const userPlaces = defineOperation({
  name: "user.places",
  description:
    "Which staff accounts are managers, which locations each account works at, and what the " +
    "business calls each staff role. An account that isn't listed under places works " +
    "everywhere. Read-only.",
  input: z.object({}),
  output: z.object({
    managers: z.array(z.string()).describe("User ids"),
    places: z.array(z.object({ user: z.string(), locations: z.array(z.string()) })),
    managerGrants: z.array(z.string()).describe("The permissions a new manager starts with"),
    roles: z.object({
      admin: roleWords,
      manager: roleWords,
      member: roleWords,
      viewer: roleWords,
    }),
  }),
  permission: "records:read",
  risk: "read",
  mcp: { expose: false },
  async handler(_input, ctx) {
    const managers = await ctx.db
      .selectFrom("core_staff_manager")
      .select("account_id")
      .orderBy("account_id")
      .execute();
    const placed = await ctx.db
      .selectFrom("core_user_location")
      .select("account_id")
      .distinct()
      .orderBy("account_id")
      .execute();
    const places = await locationsOf(
      ctx.db,
      placed.map((p) => p.account_id),
    );
    return {
      managers: managers.map((m) => m.account_id),
      places: [...places].map(([user, locations]) => ({ user, locations })),
      managerGrants: await managerGrants(ctx.db),
      roles: currentStaffRoles(),
    };
  },
});

export const userSetManager = defineOperation({
  name: "user.setManager",
  description:
    "Make a staff account a manager, or a member again. A manager is a member who also holds the " +
    "day-to-day permissions of a location, granted at once: refunds and money off, ending and " +
    "changing memberships, holds, families, the finance reports, checklists, the wall screens and " +
    "rostering. Never settings, prices, pay or staff accounts. An admin may take any of them away " +
    "or add others afterwards (user.setPermissions). An account with a pack's fixed role, or an " +
    "admin, is changed first. Admins only, and only a human can call it.",
  input: z.object({ id: userId, manager: z.boolean() }),
  output: z.object({ id: z.string(), manager: z.boolean(), permissions: z.array(z.string()) }),
  permission: "users:manage",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const before = await requireStaff(ctx, input.id);
    const was = await isManager(ctx.db, input.id);
    const held = parseGrants(before.granted_permissions);
    if (input.manager && (before.role === "admin" || before.pack_role)) {
      throw new ConflictError(
        before.role === "admin"
          ? "An admin holds everything. Change their role to member first."
          : `This user holds the ${before.pack_role} role, which is all they may do. Remove it first.`,
        { field: "manager" },
      );
    }
    if (was === input.manager) return { id: input.id, manager: was, permissions: held };
    const permissions = (
      input.manager
        ? [...new Set([...held, ...(await managerGrants(ctx.db))])]
        : await withoutManagerGrants(ctx.db, held)
    ).sort();
    const role = input.manager ? ("member" as const) : before.role;
    ctx.write(
      ctx.db
        .updateTable("core_user")
        .set({
          role,
          granted_permissions: permissions.length ? JSON.stringify(permissions) : null,
          updated_at: ctx.now,
        })
        .where("id", "=", input.id)
        // Never an account made an admin meanwhile.
        .where("role", "=", before.role),
      input.manager
        ? ctx.db
            .insertInto("core_staff_manager")
            .values({ account_id: input.id, set_by: ctx.user.id, set_at: ctx.now })
            .onConflict((oc) => oc.column("account_id").doNothing())
        : ctx.db.deleteFrom("core_staff_manager").where("account_id", "=", input.id),
      ...(await feedRevocations(ctx.db, input.id, { role, grants: permissions })),
    );
    ctx.recordChange({
      object: "user",
      id: input.id,
      action: "update",
      before: { manager: was, role: before.role, permissions: held },
      after: { manager: input.manager, role, permissions },
    });
    return { id: input.id, manager: input.manager, permissions };
  },
});

export const userSetLocations = defineOperation({
  name: "user.setLocations",
  description:
    "Say which locations a staff account works at; an empty list is everywhere. It limits what " +
    "the account changes, whatever its role: anything at a location (a class, a room, a booking) " +
    "is changed only by someone who works there. It doesn't limit what they see. An admin works " +
    "everywhere. Admins only, and only a human can call it.",
  input: z.object({
    id: userId,
    locations: z.array(z.string().min(1).max(64)).max(100).describe("Location ids (loc_…)"),
  }),
  output: z.object({ id: z.string(), locations: z.array(z.string()) }),
  permission: "users:manage",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const user = await requireStaff(ctx, input.id);
    const locations = await checkLocations(ctx, input.locations, "locations");
    if (locations.length && user.role === "admin") {
      throw new ConflictError("An admin works everywhere. Change their role first.", {
        field: "locations",
      });
    }
    const before = (await locationsOf(ctx.db, [input.id])).get(input.id) ?? [];
    ctx.write(ctx.db.deleteFrom("core_user_location").where("account_id", "=", input.id));
    if (locations.length) {
      ctx.write(
        ctx.db.insertInto("core_user_location").values(
          locations.map((location) => ({
            account_id: input.id,
            location_id: location,
            set_by: ctx.user.id,
            set_at: ctx.now,
          })),
        ),
      );
    }
    ctx.recordChange({
      object: "user",
      id: input.id,
      action: "update",
      before: { locations: before },
      after: { locations },
    });
    return { id: input.id, locations };
  },
});

export const userPlaceOperations = [userPlaces, userSetManager, userSetLocations] as const;
