// Stage 47 (ADR 0660): `screens.mine`, the screens of the installed shipped packs the caller may
// open in the admin, from the real packs' declarations. A screen is listed when its pack is
// installed, active and shipped and the caller passes the pipeline's own check for every tool it
// names (`staffAuthority`); for anyone but a person it is empty, and a customer is told no such
// operation exists. Pack roles reach this one core read and nothing more (a registry walk). It
// reads two statements whatever is installed.
import { screenGateFingerprint, toManifest } from "@composable-os/sdk";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import {
  type ActingUser,
  type AnyOperation,
  checkManifest,
  coreRegistry,
  defineOperation,
  type HeldPackRole,
  invoke,
  invokeByName,
  loadPackRole,
  PACK_ROLE_CHATS,
  PACK_ROLE_CORE_READS,
  PACK_ROLE_OWN_FILE,
  PACK_ROLE_READS,
  PACK_ROLE_TEXTS,
  PACK_ROLE_UPLOADS,
  PACK_ROLE_WRITES,
  packRoleReaches,
  personMayCall,
  setBuiltScreens,
} from "../src/index.ts";
import { screensMine } from "../src/operations/screens.ts";
import { meterDatabase, rawSql } from "./database.ts";
import { context, createUser, db } from "./helpers.ts";
import { releasePackExtensions, releasePackTools } from "./release-packs.ts";

const NOW = new Date().toISOString();
const manifests = releasePackExtensions.map((e) => toManifest(e));
const manifestOf = (id: string) => {
  const m = manifests.find((x) => x.id === id);
  if (!m) throw new Error(`no pack ${id}`);
  return m;
};

async function install(id: string, status = "active", source: "shipped" | "runtime" = "shipped") {
  await rawSql.run("DELETE FROM core_extensions WHERE id = ?", id);
  await db.query
    .insertInto("core_extensions")
    .values({
      id,
      source,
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

async function account(
  role: "admin" | "member" | "viewer",
  packRole?: string,
  grants: string[] = [],
): Promise<ActingUser> {
  const user = await createUser(role);
  await rawSql.run(
    "UPDATE core_user SET pack_role = ?, granted_permissions = ? WHERE id = ?",
    packRole ?? null,
    grants.length ? JSON.stringify(grants) : null,
    user.id,
  );
  return user;
}

async function mine(
  user: ActingUser,
  actor: "human" | "assistant" | "mcp" | "automation" = "human",
) {
  const out = await invoke("screens.mine", {}, context(user, { actor }));
  return out.screens.map((s) => `${s.pack}/${s.key}`).sort();
}

// Who has a room, each day, and what is to pay (stage 158): the desk's, not a coach's.
const ROOM_DAY = "bookings/roomDay";
// Today's classes (stage 96 step 7) is for whoever reads the day.
/** What Bookings gives whoever works its classes; and with them, whoever sets the classes up. */
const CLASSES = [
  "bookings/classList",
  "bookings/desk",
  // What a coach's own page says about them (stage 186).
  "bookings/myPage",
  // A coach's own one to ones (stage 152).
  "bookings/oneToOnes",
  // Late cancels and no-shows, all and one person's (stage 164): the desk's, as letting off is.
  "bookings/personMisses",
  "bookings/toSort",
  ROOM_DAY,
  "bookings/timetable",
  "bookings/today",
  // Who is due a review with the signed-in coach (stage 174).
  "bookings/todayReviews",
];
// Who has asked for a place (stage 157), on Today: whoever holds the desk, a coach only when granted it.
const ASKS = "bookings/asks";
/** Who has a class every week, on the class and on the person, and a person's coach: the desk's. */
const WEEKLY = [
  "bookings/personCoach",
  "bookings/classWeekly",
  "bookings/personMakeUps",
  "bookings/personWeekly",
];
// One to ones to cover, and what was asked about a coach (stage 174): whoever runs the one to ones.
const ONE_TO_ONE_DESK = ["bookings/coachAsks", "bookings/cover", "bookings/todayCover"];
// On Today (stage 173): who has stopped coming, the desk's; and classes with too few people, whose
// two answers are for whoever may cancel a class.
const STOPPED = "bookings/stopped";
const BOOKINGS = [
  ...CLASSES,
  ...WEEKLY,
  "bookings/small",
  STOPPED,
  ASKS,
  ...ONE_TO_ONE_DESK,
  "bookings/classTypeRules",
  // The words on a coach's page, checked by whoever may change their profile (stage 186).
  "bookings/coachWords",
  "bookings/settings",
].sort();
// What one to ones there are, their lengths and prices (stage 152): whoever may change records,
// never a coach.
const ONE_TO_ONE_SETUP = "bookings/oneToOneSetup";
// House rules, gear and good to know (stage 179): the same people.
const BRING_SETUP = "bookings/bringSetup";
// The rooms members book, their hours and prices (stage 158): the same people.
const ROOM_SETUP = "bookings/roomSetup";
// A coach has the classes, without the desk's day of rooms and its late cancels.
const DESK_ONLY = ["bookings/personMisses", "bookings/toSort", ROOM_DAY];
const COACHED = CLASSES.filter((screen) => !DESK_ONLY.includes(screen));
const TEAM = [
  "rostering/myCalendar",
  // Their own certificates (stage 186).
  "rostering/myCertificates",
  "rostering/myShifts",
  "rostering/myTimeOff",
  "rostering/offers",
  "rostering/roster",
];
const ROSTERERS = [
  // What certificates are asked for, and who holds which (stage 186).
  "rostering/certificateSetup",
  "rostering/certificates",
  "rostering/checklists",
  // Team home (stage 96 step 4): what waits on whoever approves.
  "rostering/home",
  "rostering/hours",
  "rostering/patterns",
  "rostering/qualifications",
  "rostering/timeOff",
];
// Team settings: a rosterer's who may also add duties (a team account, which writes no records,
// does not see it).
const TEAM_SETTINGS = "rostering/settings";
const MEMBER_ELSE = [
  // Core's own: who's in now, and checking someone in (stage 169).
  "core/door",
  ONE_TO_ONE_SETUP,
  BRING_SETUP,
  ROOM_SETUP,
  "courses/builder",
  "memberships/holdings",
  // What a pass type needs first (stage 157), on its page.
  "memberships/passTypeNeeds",
  // The plan editor (stage 151): whoever may write a plan's record, as before it.
  "memberships/plans",
  // The memberships queue (stage 96).
  "memberships/queue",
  "programs/bank",
  "programs/builder",
  "programs/client",
  // A coach's clients, and the online programs (stage 101).
  "programs/clients",
  // The class plan and the library of blocks and sessions (stage 100).
  "programs/library",
  "programs/online",
  "programs/plan",
  // Weekly updates, and who missed a few on Today (stage 176).
  "programs/updates",
  "programs/updatesToday",
  // Who's coming to an event, on its page (stage 183): whoever may tick people in.
  "ticketing/whoIsComing",
];

let owner: ActingUser;
/** What the admin's build holds: each repository pack's gate fingerprint (screens-plugin.ts). */
const BUILT = Object.fromEntries(
  manifests.flatMap((m) => {
    const fingerprint = screenGateFingerprint(m);
    return fingerprint ? [[m.id, fingerprint]] : [];
  }),
);

beforeAll(async () => {
  setBuiltScreens(BUILT);
  owner = await createUser("admin");
  for (const id of ["programs", "bookings", "memberships", "courses", "rostering", "ticketing"]) {
    await install(id);
  }
});

describe("screens.mine (ADR 0660)", () => {
  it("an admin sees every screen of the installed packs, with its route, place and record", async () => {
    const admin = await createUser("admin");
    // Core's own Sign at the desk too (stage 44 step 6, ADR 0649): an admin holds agreements:desk.
    expect(await mine(admin)).toEqual(
      [
        ...BOOKINGS,
        ...MEMBER_ELSE,
        ...TEAM,
        ...ROSTERERS,
        TEAM_SETTINGS,
        "rostering/pay",
        "core/desk",
      ].sort(),
    );
    const { screens } = await invoke("screens.mine", {}, context(admin));
    expect(screens.find((s) => s.pack === "core" && s.key === "desk")).toEqual({
      pack: "core",
      key: "desk",
      label: "Sign at the desk",
      place: { key: "people", order: 80 },
      nav: { group: "People", order: 80 },
      onToday: null,
      onSettings: false,
      route: "/s/core/desk",
      record: null,
      writes: [],
      page: null,
    });
    expect(screens.find((s) => s.pack === "bookings" && s.key === "desk")).toEqual({
      pack: "bookings",
      key: "desk",
      label: "Front desk",
      place: { key: "bookings", order: 10 },
      nav: { group: "Bookings", order: 10 },
      onToday: null,
      onSettings: false,
      route: "/s/bookings/desk",
      record: null,
      writes: [],
      page: null,
    });
    // Suggested as a part of Today's page (ADR 1410): leading it, and in no menu.
    expect(screens.find((s) => s.pack === "bookings" && s.key === "today")).toMatchObject({
      place: null,
      onToday: { lead: true, order: 10 },
    });
    expect(screens.find((s) => s.pack === "bookings" && s.key === "desk")?.onToday).toBeNull();
    expect(screens.find((s) => s.pack === "memberships")).toMatchObject({
      place: null,
      nav: null,
      record: { object: "person", as: "personId" },
    });
    // The builder is a program's page (ADR 1260): a link to a program opens it there.
    expect(screens.find((s) => s.pack === "programs" && s.key === "builder")).toMatchObject({
      label: "Programs",
      writes: ["programs.program"],
      page: { object: "programs.program" },
    });
  });

  it("a member holds the team's and the desk's tools, never the rosterers' or pay", async () => {
    const member = await createUser("member");
    expect(await mine(member)).toEqual([...BOOKINGS, ...MEMBER_ELSE, ...TEAM].sort());
  });

  it("a viewer sees only what reads: no desk, no ticking, no pass given", async () => {
    const viewer = await createUser("viewer");
    // What reads: the day's classes, the memberships queue and the roster.
    expect(await mine(viewer)).toEqual([
      "bookings/timetable",
      "bookings/today",
      "memberships/queue",
      // Its own list, empty: nobody sends a viewer an update.
      "programs/updatesToday",
      "rostering/roster",
    ]);
  });

  it("a granted rosterer sees the rosterers' screens; only a pay holder sees Pay", async () => {
    const rosterer = await account("member", undefined, ["rostering:manage"]);
    expect(await mine(rosterer)).toEqual(
      [...BOOKINGS, ...MEMBER_ELSE, ...TEAM, ...ROSTERERS, TEAM_SETTINGS].sort(),
    );
    const payer = await account("member", undefined, ["rostering:pay"]);
    expect(await mine(payer)).toEqual(
      [...BOOKINGS, ...MEMBER_ELSE, ...TEAM, "rostering/pay"].sort(),
    );
  });

  // With Bookings, Programs and Rostering installed the coach is one role (ADR 0990): the class
  // list, the desk (booking someone in, stage 79 step 12), the client tab and their own shifts,
  // whichever pack's spelling the account holds.
  const COACH = [
    ...COACHED,
    "programs/client",
    // The bank (adding to it) and the builder (their own clients' programs), ADR 1001.
    "programs/bank",
    "programs/builder",
    // Their clients' weekly updates (stage 176).
    "programs/updates",
    "programs/updatesToday",
    ...TEAM,
  ].sort();

  it("a coach sees the class list, the desk, the client tab and their own shifts", async () => {
    const coach = await account("viewer", "bookings.staffmember");
    expect(await mine(coach)).toEqual(COACH);
    const desk = await account("viewer", "bookings.staffmember", ["bookings:desk"]);
    // The desk grant adds the day of the rooms, where money is taken and bookings are cancelled,
    // who has asked for a place, and the late cancels, where somebody is let off one.
    expect(await mine(desk)).toEqual([...COACH, ...WEEKLY, STOPPED, ASKS, ...DESK_ONLY].sort());
    // The grant removed: gone on the next ask.
    await rawSql.run("UPDATE core_user SET granted_permissions = NULL WHERE id = ?", desk.id);
    expect(await mine(desk)).toEqual(COACH);
    // A coach is rostered without a grant (Rostering's part of the role): the grant adds nothing.
    const rostered = await account("viewer", "bookings.staffmember", ["rostering:roster"]);
    expect(await mine(rostered)).toEqual(COACH);
    // A coach granted agreements:desk (core's one permission for a fixed-role account, ADR 0600
    // amended) gets core's Sign at the desk (stage 44 step 6).
    const signing = await account("viewer", "bookings.staffmember", ["agreements:desk"]);
    expect(await mine(signing)).toEqual([...COACH, "core/desk"].sort());
  });

  it("a team account sees the team's screens; granted, the rosterers'; never pay ungranted", async () => {
    const team = await account("viewer", "rostering.team");
    expect(await mine(team)).toEqual(TEAM);
    const rosterer = await account("viewer", "rostering.team", ["rostering:manage"]);
    expect(await mine(rosterer)).toEqual([...TEAM, ...ROSTERERS].sort());
    const payer = await account("viewer", "rostering.team", ["rostering:pay"]);
    expect(await mine(payer)).toEqual([...TEAM, "rostering/pay"].sort());
  });

  it("a Programs coach passes the client tab's gate only (ADR 0889); its work is in the app", async () => {
    // A tab on a Person's page, which the role never opens (it reads no Person): no bank, no
    // builder. With Bookings installed too it is the one coach (ADR 0990): the class list too.
    const coach = await account("viewer", "programs.staffmember");
    expect(await mine(coach)).toEqual(COACH);
    await install("bookings", "disabled");
    try {
      const programsPart = [
        "programs/bank",
        "programs/builder",
        "programs/client",
        "programs/updates",
        "programs/updatesToday",
        ...TEAM,
      ].sort();
      expect(await mine(coach)).toEqual(programsPart);
      // Bookings' spelling of it, held while Bookings is off: Programs' part still holds.
      expect(await mine(await account("viewer", "bookings.staffmember"))).toEqual(programsPart);
    } finally {
      await install("bookings");
    }
    await install("programs", "disabled");
    try {
      // Without Programs: the class list and the desk, their shifts, nothing of Programs.
      expect(await mine(coach)).toEqual([...COACHED, ...TEAM].sort());
    } finally {
      await install("programs");
    }
  });

  it("a door account has no screen (its work is in the app)", async () => {
    const door = await account("viewer", "ticketing.door");
    expect(await mine(door)).toEqual([]);
  });

  it("an assistant, an MCP client and an automation get nothing, even for an admin", async () => {
    const admin = await createUser("admin");
    for (const actor of ["assistant", "mcp", "automation"] as const) {
      expect(await mine(admin, actor)).toEqual([]);
    }
  });

  it("does not exist for a customer or the public", async () => {
    for (const principal of [
      { kind: "customer", customerId: "cus_screens", personId: "per_screens" },
      { kind: "public" },
    ]) {
      await expect(
        invokeByName("screens.mine", {}, { principal, db } as never),
      ).rejects.toMatchObject({ code: "unknown_operation" });
    }
  });

  it("a screen that reads another pack is listed only where that pack is installed (ADR 1385)", async () => {
    const admin = await createUser("admin");
    await install("jobs");
    // Jobs' schedule reads the roster: Rostering is installed here.
    expect(await mine(admin)).toContain("jobs/schedule");
    await install("rostering", "disabled");
    const without = await mine(admin);
    expect(without).not.toContain("jobs/schedule");
    // Its other screens need no other pack.
    expect(without).toContain("jobs/workOrders");
    await install("rostering");
    expect(await mine(admin)).toContain("jobs/schedule");
    await rawSql.run("DELETE FROM core_extensions WHERE id = 'jobs'");
  });

  it("a pack disabled, not installed or not shipped contributes nothing", async () => {
    const admin = await createUser("admin");
    await install("bookings", "disabled");
    expect((await mine(admin)).filter((s) => s.startsWith("bookings/"))).toEqual([]);
    await rawSql.run("DELETE FROM core_extensions WHERE id = 'bookings'");
    expect((await mine(admin)).filter((s) => s.startsWith("bookings/"))).toEqual([]);
    // A runtime extension's screens are ignored at run time (check and install refuse them).
    await install("bookings", "active", "runtime");
    expect((await mine(admin)).filter((s) => s.startsWith("bookings/"))).toEqual([]);
    await install("bookings");
    expect((await mine(admin)).filter((s) => s.startsWith("bookings/"))).toEqual(
      [...BOOKINGS, ONE_TO_ONE_SETUP, BRING_SETUP, ROOM_SETUP].sort(),
    );
  });

  it("says which of the packs a screen can do without are installed (ADR 1385, stage 158)", async () => {
    const admin = await createUser("admin");
    const given = async () => {
      const { screens } = await invoke("screens.mine", {}, context(admin, { actor: "human" }));
      return screens.filter((s) => s.with).map((s) => [`${s.pack}/${s.key}`, s.with]);
    };
    // The class list shows a person's level where Levels is installed (stage 173).
    const list = ["bookings/classList", []];
    expect(await given()).toEqual([list, [ROOM_SETUP, ["memberships"]]]);
    await install("memberships", "disabled");
    try {
      // Listed without it all the same: the screen leaves out what it would show of plans.
      expect(await given()).toEqual([list, [ROOM_SETUP, []]]);
    } finally {
      await install("memberships");
    }
  });

  it("reads two statements, whatever is installed (criterion 13)", async () => {
    const meter = meterDatabase();
    const coach = await account("viewer", "bookings.staffmember", ["bookings:desk"]);
    const ctx = {
      actor: "human",
      user: coach,
      principal: { kind: "staff", userId: coach.id, role: coach.role },
      db: meter.db.query,
    };
    meter.reset();
    const out = (await screensMine.handler({}, ctx as never)) as { screens: { key: string }[] };
    expect(out.screens.map((s) => s.key).sort()).toEqual(
      [...COACH, ...WEEKLY, STOPPED, ASKS, ...DESK_ONLY].map((ref) => ref.split("/")[1]).sort(),
    );
    expect(meter.statements).toBe(2);
  });
});

describe("what the admin's build holds (review of PR #303)", () => {
  it("lists nothing when the host has no admin build to show", async () => {
    const admin = await createUser("admin");
    setBuiltScreens(null);
    try {
      expect(await mine(admin)).toEqual([]);
    } finally {
      setBuiltScreens(BUILT);
    }
  });

  it("a row holding a pack's id with another manifest borrows none of its screens", async () => {
    // An org's own extension squatting Courses' id, declaring Courses' builder under Bookings'
    // tools (the review's probe): its gate fingerprint is not the build's, so nothing is listed.
    const base = JSON.parse(
      JSON.stringify(manifestOf("bookings")).replaceAll("bookings", "courses"),
    ) as ReturnType<typeof manifestOf>;
    const squat = {
      ...base,
      id: "courses",
      screens: {
        builder: {
          label: "Builder",
          block: "courses-builder",
          export: "CourseBuilder",
          opens: ["day"],
          record: { object: "courses.course", as: "courseId", tab: "content" },
        },
      },
    };
    await rawSql.run("DELETE FROM core_extensions WHERE id = 'courses'");
    await db.query
      .insertInto("core_extensions")
      .values({
        id: "courses",
        source: "shipped",
        status: "active",
        version: "9.9.9",
        commit_oid: "org",
        manifest: JSON.stringify(squat),
        user_id: owner.id,
        installed_at: NOW,
        updated_at: NOW,
      } as never)
      .execute();
    try {
      for (const role of ["viewer", "member", "admin"] as const) {
        const screens = await mine(await createUser(role));
        expect(
          screens.filter((s) => s.startsWith("courses/")),
          role,
        ).toEqual([]);
      }
    } finally {
      await install("courses");
    }
    expect(await mine(await createUser("admin"))).toContain("courses/builder");
  });

  it("one unreadable installed manifest never takes the others' screens away", async () => {
    const warn = console.warn;
    const said: string[] = [];
    console.warn = (...args: unknown[]) => {
      said.push(args.join(" "));
    };
    await rawSql.run(
      `UPDATE core_extensions SET manifest = '{"id":"memberships","screens":{"holdings":null}}' WHERE id = 'memberships'`,
    );
    try {
      const admin = await createUser("admin");
      const screens = await mine(admin);
      expect(screens.filter((s) => s.startsWith("memberships/"))).toEqual([]);
      expect(screens).toEqual(expect.arrayContaining(BOOKINGS));
      await mine(admin);
      // Said once, not on every call.
      expect(said.filter((line) => line.includes("memberships"))).toHaveLength(1);
    } finally {
      console.warn = warn;
      await install("memberships");
    }
  });

  it("a record screen is listed with its object, for staff who may use it (criterion 5)", async () => {
    const member = await createUser("member");
    const viewer = await createUser("viewer");
    const tab = (out: Awaited<ReturnType<typeof invoke<"screens.mine">>>) =>
      out.screens.find((s) => s.pack === "memberships" && s.key === "holdings");
    expect(tab(await invoke("screens.mine", {}, context(member)))).toEqual({
      pack: "memberships",
      key: "holdings",
      label: "What they hold",
      place: null,
      nav: null,
      onToday: null,
      onSettings: false,
      route: "/s/memberships/holdings",
      record: { object: "person", as: "personId", at: "tab", covers: [] },
      writes: [],
      page: null,
    });
    expect(tab(await invoke("screens.mine", {}, context(viewer)))).toBeUndefined();
    // A screen gated by a write of its object: any member, never a viewer or a pack role.
    expect(await mine(member)).toContain("courses/builder");
    expect(await mine(viewer)).not.toContain("courses/builder");
    expect(await mine(await account("viewer", "bookings.staffmember"))).not.toContain(
      "courses/builder",
    );
  });
});

describe("a gate tool's audience and actors (personMayCall)", () => {
  const staffRights = { packRole: null, grants: [] };
  const tool = (extra: Record<string, unknown>) =>
    defineOperation({
      name: "x.fixture.tool",
      description: "Fixture: a gate tool with a narrowed audience or actors.",
      input: z.object({}),
      output: z.object({}),
      permission: "records:read",
      risk: "read",
      handler: async () => ({}),
      ...extra,
    } as never) as unknown as AnyOperation;

  it("refuses a tool a person may not call, or one open only to customers", async () => {
    const admin = await createUser("admin");
    expect(personMayCall(tool({}), admin, staffRights)).toBe(true);
    expect(personMayCall(tool({ actors: ["assistant", "mcp"] }), admin, staffRights)).toBe(false);
    expect(personMayCall(tool({ audiences: ["customer"] }), admin, staffRights)).toBe(false);
    expect(personMayCall(tool({ audiences: ["staff", "customer"] }), admin, staffRights)).toBe(
      true,
    );
  });
});

describe("only a shipped pack declares screens (criterion 8)", () => {
  it("check and install refuse a runtime extension's screens; a shipped one passes", async () => {
    const shipped = { ...manifestOf("bookings"), id: "scrnrun" };
    // Its screens name bookings' blocks: renamed with the id, as a runtime copy would be.
    shipped.screens = {
      desk: { ...(manifestOf("bookings").screens?.desk as object), block: "scrnrun-desk" } as never,
    };
    const runtime = await checkManifest(db.query, "scrnrun", shipped, NOW, { source: "runtime" });
    expect(runtime.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "outside_audience", path: "screens" }),
      ]),
    );
    const asShipped = await checkManifest(db.query, "scrnrun", shipped, NOW, { source: "shipped" });
    expect(asShipped.issues.filter((i) => i.path.startsWith("screens"))).toEqual([]);
  });
});

describe("a pack role reaches screens.mine, the every-staff tools and nothing else new (registry walk)", () => {
  const everything: AnyOperation[] = [...coreRegistry.list(), ...releasePackTools];

  it.each([["bookings.staffmember"], ["rostering.team"], ["ticketing.door"]])(
    "%s reaches its tools, its reads and screens.mine",
    async (name) => {
      const user = await account("viewer", name);
      const role = (await loadPackRole(db.query, user.id)) as HeldPackRole;
      expect(role.name).toBe(name);
      const reached = everything.filter((op) => packRoleReaches(role, op)).map((op) => op.name);
      // What it reached before this stage: its pack's tools naming a permission it holds, and the
      // record reads when it reads objects.
      const before = everything
        .filter((op) =>
          op.packPermissions !== undefined
            ? op.packPermissions.some((p) => role.permissions.includes(p))
            : role.read.length > 0 && PACK_ROLE_READS.includes(op.name),
        )
        .map((op) => op.name);
      // Beside it, every pack role's own read-and-understood list and confirmations (stage 38,
      // ADR 0702).
      const own = ["ack.confirm", "ack.mine"];
      // And the published versions every staff account reads (stage 38, ADR 0701), allowed only
      // on an object that declares staff read.
      const staffReads = ["content.search", "content.staffGet", "content.staffList"];
      // And since ADR 0652, the tools a shipped pack opens to every staff account (Daily
      // checklists' today, day, tick and done: the host answers with what the account may do).
      const anyStaff = everything.filter((op) => op.packAnyStaff === true).map((op) => op.name);
      expect(anyStaff.sort()).toEqual([
        "x.dailychecks.day",
        "x.dailychecks.done",
        "x.dailychecks.tick",
        "x.dailychecks.today",
        // Knowledge's own list and confirm (ADR 0706): the host's ack.mine and ack.confirm
        // decide what is the caller's.
        "x.knowledge.confirm",
        "x.knowledge.toRead",
        // Stock's holder tools (stage 105): every staff account's, in person, each answering only
        // for a stock place the caller holds (a tradie and their van).
        "x.stockkeeping.countMine",
        "x.stockkeeping.myPlaces",
        "x.stockkeeping.myStockAt",
        "x.stockkeeping.myStocktake",
        "x.stockkeeping.myTransfers",
        "x.stockkeeping.partsToAsk",
      ]);
      // And its own Today (stage 60, ADR 0874): each item gated by what the account could
      // already call.
      const todays = ["today.get", "today.rows"];
      // And anyone's basics, for a role a part of which declares it (stage 79 step 12).
      const people = role.people === "basics" ? ["person.basics", "person.find"] : [];
      // And the texts of the People it looks after, to read only, for a role that reads basics
      // and is limited to those People (ADR 1320's amendment: the operation holds the limit).
      const texts =
        role.people === "basics" && role.looksAfter !== undefined ? PACK_ROLE_TEXTS : [];
      // And its own private chats, for a role limited to the People it looks after (stage 159,
      // ADR 2194): each operation holds the limit itself.
      const chats =
        role.people === "basics" && role.looksAfter !== undefined ? PACK_ROLE_CHATS : [];
      // And the record writes of a role that makes or changes records itself (ADR 1001).
      const writes = Object.keys(role.writes ?? {}).length ? PACK_ROLE_WRITES : [];
      // And its own files, for a role that uploads (stage 186: a photo of a certificate).
      const files = role.uploads ? [...PACK_ROLE_UPLOADS, PACK_ROLE_OWN_FILE] : [];
      expect(reached.sort()).toEqual(
        [
          ...before,
          ...files,
          ...anyStaff,
          ...PACK_ROLE_CORE_READS,
          ...own,
          ...staffReads,
          ...todays,
          ...people,
          ...texts,
          ...chats,
          ...writes,
        ].sort(),
      );
      // And no core operation but those.
      const core = reached.filter((n) => !n.startsWith("x."));
      expect(core.sort()).toEqual(
        [
          ...(role.read.length ? PACK_ROLE_READS : []),
          ...PACK_ROLE_CORE_READS,
          ...own,
          ...files,
          ...staffReads,
          ...todays,
          ...people,
          ...texts,
          ...chats,
          ...writes,
        ].sort(),
      );
      // Through the pipeline: the role's account calls it, and gets its own screens.
      await expect(invoke("screens.mine", {}, context(user))).resolves.toHaveProperty("screens");
    },
  );
});

describe("Daily checklists' screens (ADR 0651)", () => {
  beforeAll(async () => {
    await install("dailychecks");
  });
  afterAll(async () => {
    await rawSql.run("DELETE FROM core_extensions WHERE id = 'dailychecks'");
  });

  it("Today's checklists for every staff account that may write, pack roles too; the history for checklists:write only", async () => {
    const both = ["dailychecks/history", "dailychecks/today"];
    expect(
      (await mine(await createUser("admin"))).filter((s) => s.startsWith("dailychecks/")),
    ).toEqual(both);
    expect(
      (await mine(await createUser("member"))).filter((s) => s.startsWith("dailychecks/")),
    ).toEqual(["dailychecks/today"]);
    expect(
      (await mine(await account("member", undefined, ["checklists:write"]))).filter((s) =>
        s.startsWith("dailychecks/"),
      ),
    ).toEqual(both);
    // A cleaner's, a coach's or the door's account: today's, never the history.
    for (const role of ["rostering.team", "bookings.staffmember", "ticketing.door"]) {
      expect(
        (await mine(await account("viewer", role))).filter((s) => s.startsWith("dailychecks/")),
        role,
      ).toEqual(["dailychecks/today"]);
    }
    // A viewer may not tick, so the screen is not theirs; an assistant gets no screens.
    expect(
      (await mine(await createUser("viewer"))).filter((s) => s.startsWith("dailychecks/")),
    ).toEqual([]);
    expect(await mine(await createUser("admin"), "assistant")).toEqual([]);
  });
});
