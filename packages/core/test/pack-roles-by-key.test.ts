// ADR 0990: a pack role is named by its key. Bookings' `coach` and Programs' `coach` are one role:
// an admin sees one role, called what the product calls its staff (these tests name no product, so
// "Staff member"), a holder gets both packs' parts added up whichever pack's spelling it
// holds, and each part's limits hold on that pack's tools alone. Each pack alone still gives only
// its own part. And the release never presents one label for two different roles (UI rule U13).
import { jsonColumn } from "@composable-os/db";
import { toManifest } from "@composable-os/sdk";
import { sql } from "kysely";
import { beforeAll, describe, expect, it } from "vitest";
import {
  type ActingUser,
  type AnyOperation,
  checkManifest,
  coreRegistry,
  declaringParts,
  invoke,
  loadStaffRights,
  packRoleLabelClashes,
  packRoleReaches,
  roleLimitsFor,
  roleLooksAfterFor,
  rolePartProblems,
  samePackRole,
} from "../src/index.ts";
import { mustReadIncludes } from "../src/records/acknowledge.ts";
import { rawSql } from "./database.ts";
import { context, createUser, db } from "./helpers.ts";
import { releasePackExtensions, releasePackTools } from "./release-packs.ts";

const NOW = new Date().toISOString();
const manifests = releasePackExtensions.map((e) => toManifest(e));
const manifestOf = (id: string) => {
  const m = manifests.find((x) => x.id === id);
  if (!m) throw new Error(`no pack ${id}`);
  return m;
};
const tool = (name: string): AnyOperation => {
  const op = releasePackTools.find((o) => o.name === name);
  if (!op) throw new Error(`no tool ${name}`);
  return op;
};
const core = (name: string): AnyOperation => {
  const op = coreRegistry.get(name);
  if (!op) throw new Error(`no operation ${name}`);
  return op;
};

let owner: ActingUser;

async function install(id: string, status = "active") {
  await rawSql.run("DELETE FROM core_extensions WHERE id = ?", id);
  await db.query
    .insertInto("core_extensions")
    .values({
      id,
      source: "shipped",
      status,
      version: manifestOf(id).version,
      commit_oid: "test",
      manifest: JSON.stringify(manifestOf(id)),
      user_id: owner.id,
      installed_at: NOW,
      updated_at: NOW,
    } as never)
    .execute();
}

async function holding(packRole: string): Promise<ActingUser> {
  const user = await createUser("viewer");
  await rawSql.run("UPDATE core_user SET pack_role = ? WHERE id = ?", packRole, user.id);
  return user;
}

const rightsOf = async (user: ActingUser) => loadStaffRights(db.query, user.id);

beforeAll(async () => {
  owner = await createUser("admin");
  for (const id of ["bookings", "programs", "ticketing", "rostering", "shop"]) await install(id);
});

describe("the release's roles (U13: one word, one meaning)", () => {
  it("no two different roles share a label, and a key shared by packs has one label", () => {
    expect(packRoleLabelClashes(manifests)).toEqual([]);
    // The coach is a key four packs share, and the stockroom is the shop's and the Stock pack's
    // (one person counts both); the door and the team are their pack's own.
    const declaring = (key: string) =>
      manifests.filter((m) => Object.hasOwn(m.roles ?? {}, key)).map((m) => m.id);
    expect(declaring("staffmember")).toEqual([
      "bookings",
      "community",
      "levels",
      "programs",
      "rostering",
    ]);
    expect(declaring("stockroom")).toEqual(["shop", "stockkeeping"]);
    for (const key of ["door", "team"]) expect(declaring(key)).toHaveLength(1);
  });

  it("finds a label used for two different roles, and one role under two labels", () => {
    const role = (label: string) => ({ label });
    expect(
      packRoleLabelClashes([
        { id: "a", roles: { coach: role("Coach") } },
        { id: "b", roles: { trainer: role("coach ") } },
      ]),
    ).toEqual([
      expect.stringMatching(/"Coach" names two different roles, coach \(a\) and trainer \(b\)/),
    ]);
    expect(
      packRoleLabelClashes([
        { id: "a", roles: { coach: role("Coach") } },
        { id: "b", roles: { coach: role("Trainer") } },
      ]),
    ).toEqual([expect.stringMatching(/The role coach is one role across a, b/)]);
    // The same key under the same label: one role, no problem.
    expect(
      packRoleLabelClashes([
        { id: "a", roles: { coach: role("Coach") } },
        { id: "b", roles: { coach: role("Coach") } },
      ]),
    ).toEqual([]);
  });
});

describe("one role per key", () => {
  it("an admin is offered one staff member role, from every pack declaring it, described by each", async () => {
    const out = await invoke("user.packRoles", {}, context(owner));
    const coaches = out.items.filter((r) => r.label === "Staff member");
    expect(coaches).toHaveLength(1);
    const coach = coaches[0];
    expect(coach).toMatchObject({
      name: "bookings.staffmember",
      packs: ["bookings", "programs", "rostering"],
    });
    expect(coach?.permissions).toEqual([
      "bookings:staffmember",
      "programs:coach",
      // Assigning a program to a client they look after (ADR 1001).
      "programs:assign",
      // Adding to the exercise bank in bulk (ADR 1270).
      "programs:bank",
      "rostering:team",
    ]);
    expect(coach?.read).toEqual([
      "bookings.class",
      "programs.assignment",
      "programs.session",
      // The exercise bank, read whole (ADR 1001: it adds to it and changes nothing there).
      "programs.exercise",
      // Progressions, read whole as the bank is (stage 93 step 2, ADR 1270).
      "programs.progression",
      // Phases and warm-ups, read whole by the class builder (stage 93 step 21, ADR 1300).
      "programs.phase",
      "programs.warmup",
      "programs.test",
      "programs.bodynumber",
      // What a client is asked for, and whether each was sent: never an answer (stage 176, ADR 2364).
      "programs.update",
      "programs.updatedue",
    ]);
    expect(coach?.description).toMatch(/^Classes: .* Clients: .* Shifts: /);
    // Every label is listed once.
    const labels = out.items.map((r) => r.label);
    expect(new Set(labels).size).toBe(labels.length);
    expect(labels).toEqual(expect.arrayContaining(["Door", "Stockroom", "Rostered team"]));
  });

  it("is given as either pack's spelling and stored as it is listed", async () => {
    const user = await createUser("member");
    const out = await invoke(
      "user.setPackRole",
      { id: user.id, role: "programs.staffmember" },
      context(owner),
    );
    expect(out.packRole).toBe("bookings.staffmember");
    const row = await rawSql.first<{ pack_role: string }>(
      "SELECT pack_role FROM core_user WHERE id = ?",
      user.id,
    );
    expect(row?.pack_role).toBe("bookings.staffmember");
    // A pack that does not declare the key is no spelling of it.
    await expect(
      invoke("user.setPackRole", { id: user.id, role: "ticketing.staffmember" }, context(owner)),
    ).rejects.toMatchObject({ code: "invalid_input" });
  });

  it("a holder of either spelling has both parts, each limited on its own pack's tools", async () => {
    for (const name of ["bookings.staffmember", "programs.staffmember"]) {
      const { packRole } = await rightsOf(await holding(name));
      expect(packRole?.name).toBe(name);
      expect(packRole?.label).toBe("Staff member");
      expect(packRole?.parts?.map((p) => p.extension)).toEqual([
        "bookings",
        "programs",
        "rostering",
      ]);
      if (!packRole) throw new Error("no role");
      for (const op of ["x.bookings.roster", "x.bookings.markAttended", "x.programs.logAdd"]) {
        expect(packRoleReaches(packRole, tool(op)), op).toBe(true);
      }
      // A coach books someone in (stage 79 step 12), and shifts are theirs (Rostering's part).
      for (const op of ["x.bookings.bookFor", "x.bookings.findPeople", "x.rostering.mine"]) {
        expect(packRoleReaches(packRole, tool(op)), op).toBe(true);
      }
      // Not the desk's cancelling or moving, not a builder's.
      for (const op of ["x.bookings.cancelFor", "x.bookings.move", "x.programs.programSave"]) {
        expect(packRoleReaches(packRole, tool(op)), op).toBe(false);
      }
    }
    const user = await holding("programs.staffmember");
    const rights = await rightsOf(user);
    // Bookings' tools: today's classes, and not held to the clients Programs' part looks after.
    expect(roleLimitsFor(rights, tool("x.bookings.roster"))).toHaveProperty("bookings.class");
    expect(roleLooksAfterFor(rights, tool("x.bookings.roster"), user.id)).toBeUndefined();
    // Programs' tools: the clients it looks after, and no limit to today.
    expect(roleLimitsFor(rights, tool("x.programs.logAdd"))).toBeUndefined();
    expect(roleLooksAfterFor(rights, tool("x.programs.logAdd"), user.id)?.reach).toHaveProperty(
      "programs.session",
    );
    // A record read holds every part's limits, each on its own pack's objects.
    expect(roleLimitsFor(rights, core("record.list"))).toHaveProperty("bookings.class");
    expect(roleLooksAfterFor(rights, core("record.list"), user.id)?.reach).toHaveProperty(
      "programs.assignment",
    );
    // Another pack's tool every staff account may call (Rostering's, ADR 0652): no looks-after.
    const other = releasePackTools.find((o) => o.name.startsWith("x.rostering."));
    if (other) expect(roleLooksAfterFor(rights, other, user.id)).toBeUndefined();
  });

  it("each pack alone gives its own part, and the role holds while either is installed", async () => {
    const bookings = await holding("bookings.staffmember");
    await install("programs", "disabled");
    try {
      const { packRole } = await rightsOf(bookings);
      expect(packRole?.parts?.map((p) => p.extension)).toEqual(["bookings", "rostering"]);
      expect(packRole?.permissions).toEqual(["bookings:staffmember", "rostering:team"]);
      expect(packRole && packRoleReaches(packRole, tool("x.programs.logAdd"))).toBe(false);
      const offered = await invoke("user.packRoles", {}, context(owner));
      expect(offered.items.find((r) => r.label === "Staff member")).toMatchObject({
        name: "bookings.staffmember",
        packs: ["bookings", "rostering"],
      });
    } finally {
      await install("programs");
    }
    await install("bookings", "disabled");
    try {
      // Bookings' spelling, Bookings off: Programs' part, and nothing of Bookings.
      const { packRole } = await rightsOf(bookings);
      expect(packRole?.permissions).toEqual([
        "programs:coach",
        "programs:assign",
        "programs:bank",
        "rostering:team",
      ]);
      expect(packRole && packRoleReaches(packRole, tool("x.bookings.roster"))).toBe(false);
      const offered = await invoke("user.packRoles", {}, context(owner));
      expect(offered.items.find((r) => r.label === "Staff member")?.name).toBe(
        "programs.staffmember",
      );
    } finally {
      await install("bookings");
    }
    // None installed: it holds nothing (fail closed).
    await install("bookings", "disabled");
    await install("programs", "disabled");
    await install("rostering", "disabled");
    try {
      const { packRole } = await rightsOf(bookings);
      expect(packRole?.permissions).toEqual([]);
      expect(packRole?.read).toEqual([]);
    } finally {
      await install("bookings");
      await install("programs");
      await install("rostering");
    }
  });

  it("other roles are as they were: the door, the stockroom, the rostered team", async () => {
    const door = (await rightsOf(await holding("ticketing.door"))).packRole;
    expect(door).toMatchObject({ label: "Door", permissions: ["ticketing:checkin"] });
    expect(door?.parts?.map((p) => p.extension)).toEqual(["ticketing"]);
    const stock = (await rightsOf(await holding("shop.stockroom"))).packRole;
    expect(stock).toMatchObject({ label: "Stockroom", permissions: ["shop:stock"] });
    const team = (await rightsOf(await holding("rostering.team"))).packRole;
    expect(team).toMatchObject({ label: "Rostered team", permissions: ["rostering:team"] });
    // Anyone's basics (stage 79 step 12) is the coach's alone: a part declares it.
    const coach = (await rightsOf(await holding("bookings.staffmember"))).packRole;
    expect(coach?.people).toBe("basics");
    for (const name of ["person.find", "person.basics"]) {
      const op = { name } as AnyOperation;
      expect([name, coach && packRoleReaches(coach, op)]).toEqual([name, true]);
      for (const role of [door, stock, team]) {
        expect([name, role?.name, role && packRoleReaches(role, op)]).toEqual([
          name,
          role?.name,
          false,
        ]);
      }
    }
  });

  it("names the same role by key wherever a stored name is compared (must read)", () => {
    expect(samePackRole("programs.staffmember", "bookings.staffmember")).toBe(true);
    expect(samePackRole("bookings.staffmember", "ticketing.door")).toBe(false);
    expect(samePackRole("member", "member")).toBe(false);
    const account = {
      id: "usr_x",
      name: "X",
      email: "x@example.com",
      role: "viewer",
      packRole: "programs.staffmember",
      grants: [],
    };
    expect(mustReadIncludes({ everyone: false, roles: ["bookings.staffmember"] }, account)).toBe(
      true,
    );
    expect(mustReadIncludes({ everyone: false, roles: ["ticketing.door"] }, account)).toBe(false);
  });
});

describe("a part never widens another part (review of #571, M1)", () => {
  const coach = (extra: Record<string, unknown> = {}) => ({ label: "Coach", ...extra });

  it("refuses a part whose pack's tools reach what another part of the role limits", () => {
    const problems = rolePartProblems([
      { id: "b", roles: { coach: coach({ today: { "b.class": "startsAt" } }) } },
      { id: "p", roles: { coach: coach() }, permissions: { read: ["b.class"] } },
    ]);
    expect(problems.map((p) => [p.pack, p.path])).toEqual([
      ["p", "roles.coach"],
      ["b", "roles.coach"],
    ]);
    expect(problems[0]?.message).toMatch(/p's tools may reach b\.class, which b's part/);
    // Another role's pack reaching it, or reaching an object the part does not limit: fine.
    expect(
      rolePartProblems([
        { id: "b", roles: { coach: coach({ today: { "b.class": "startsAt" } }) } },
        { id: "p", roles: { trainer: { label: "Trainer" } }, permissions: { read: ["b.class"] } },
      ]),
    ).toEqual([]);
    expect(
      rolePartProblems([
        { id: "b", roles: { coach: coach({ today: { "b.class": "startsAt" } }) } },
        { id: "p", roles: { coach: coach() }, permissions: { read: ["b.classtype"] } },
      ]),
    ).toEqual([]);
  });

  it("a today limit on changes alone is passed by a write, not by a read (issue #909)", () => {
    const changes = { "b.class": { at: "startsAt", only: "changes" } };
    expect(
      rolePartProblems([
        { id: "b", roles: { coach: coach({ today: changes }) } },
        { id: "p", roles: { coach: coach() }, permissions: { read: ["b.class"] } },
      ]),
    ).toEqual([]);
    expect(
      rolePartProblems([
        { id: "b", roles: { coach: coach({ today: changes }) } },
        { id: "p", roles: { coach: coach() }, permissions: { write: ["b.class"] } },
      ]).map((p) => [p.pack, p.path]),
    ).toEqual([
      ["p", "roles.coach"],
      ["b", "roles.coach"],
    ]);
  });

  it("the release's packs pass, permissions included", () => {
    expect(rolePartProblems(manifests)).toEqual([]);
  });

  it("the check refuses such a pack against what is installed and the packs beside it", async () => {
    const programs = manifestOf("programs");
    const widened = {
      ...programs,
      permissions: {
        ...programs.permissions,
        // Bookings limits a coach's changes to a class to today's: a write passes it.
        write: [...programs.permissions.write, "bookings.class"],
      },
    };
    const { issues } = await checkManifest(db.query, "programs", widened, NOW, {
      source: "shipped",
    });
    expect(issues).toContainEqual(
      expect.objectContaining({
        path: "roles.staffmember",
        message: expect.stringMatching(/programs's tools may reach bookings\.class/),
      }),
    );
    // Two different roles under one label, with a pack beside it (cos ext check's peers).
    const { issues: labels } = await checkManifest(db.query, "programs", programs, NOW, {
      source: "shipped",
      peers: [{ id: "other", roles: { trainer: { label: "Staff member" } } }],
    });
    expect(labels).toContainEqual(
      expect.objectContaining({
        path: "roles.staffmember.label",
        message: expect.stringMatching(/U13/),
      }),
    );
  });
});

describe("the role's read (review of #571, L3)", () => {
  it("reads only what the role is held by, not whole manifests", async () => {
    const { rows } = await sql<{ declared: unknown }>`
      SELECT (${declaringParts(sql`${"staffmember"}`)}) AS declared
    `.execute(db.query);
    const parts = jsonColumn<{ id: string }[]>(rows[0]?.declared ?? "[]");
    const declared = JSON.stringify(parts);
    expect(parts.map((p) => p.id).sort()).toEqual(["bookings", "programs", "rostering"]);
    // The two manifests are well over 150 KB together; this is their roles and teams.
    expect(declared.length).toBeLessThan(20_000);
    // What the looks-after limit needs is there: Programs' assignment says who looks after whom.
    const user = await holding("programs.staffmember");
    const teams = (await rightsOf(user)).packRole?.looksAfter?.teams ?? [];
    expect(teams).toContainEqual(
      expect.objectContaining({
        object: "programs.assignment",
        person: "person",
        staff: ["coach"],
        live: expect.objectContaining({ field: expect.any(String) }),
      }),
    );
  });
});
