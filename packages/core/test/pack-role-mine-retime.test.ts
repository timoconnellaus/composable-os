// ADR 1840: the one move of a record's time a role held to its own records may make. A fixture
// pack's crew role names a tool that may retime a crew place it reaches. A call carrying the
// limit from inside that tool's run (the pack's own code, called by the holder as a person)
// moves the place's times, recorded as the holder's; every other way
// of writing a field that decides the reach stays refused: no tool, another tool, another
// account's place, who is named or the state, a time gone by or too far ahead, a move not
// recorded or recorded as someone else's. The declaration's checks refuse what the host could
// not hold.
import { validateManifest } from "@composable-os/sdk";
import { beforeAll, describe, expect, it } from "vitest";
import {
  type ActingUser,
  coreRegistry,
  invokeByName,
  loadStaffRights,
  type MineLimit,
  roleMineFor,
} from "../src/index.ts";
import { rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, unique } from "./helpers.ts";

const ext = extId("retime");
const PLACE = `${ext}.place`;
const ROLE = `${ext}.crew`;
const MOVE = "move";
const DAY = 86_400_000;

const tool = (extra: Record<string, unknown> = {}) => ({
  description: "Fixture: moves a crew place the caller is on.",
  inputSchema: { type: "object", properties: {} },
  outputSchema: { type: "object", properties: {} },
  risk: "write",
  permission: `${ext}:crew`,
  humanOnly: true,
  ...extra,
});

const source = {
  permissionsDeclared: undefined,
  tools: { move: tool(), other: tool() },
  objects: {
    place: {
      label: "Crew place",
      plural: "Crew places",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name", required: true },
        staff: { type: "user", label: "Staff", personApproves: true },
        starts: { type: "datetime", label: "Starts", personApproves: true },
        ends: { type: "datetime", label: "Ends", personApproves: true },
        movedBy: { type: "user", label: "Moved by", readOnly: true },
        movedAt: { type: "datetime", label: "Moved", readOnly: true },
        state: {
          type: "select",
          label: "State",
          personApproves: true,
          options: [
            { value: "booked", label: "Booked" },
            { value: "cancelled", label: "Cancelled" },
          ],
        },
      },
      states: {
        field: "state",
        initial: "booked",
        moves: [
          { from: "booked", to: "cancelled", by: ["staff"] },
          { from: "cancelled", to: "booked", by: ["staff"] },
        ],
      },
    },
  },
  roles: {
    crew: {
      label: "Crew",
      description: "Fixture: reaches its own crew places, and may move one.",
      permissions: [`${ext}:crew`],
      read: [PLACE],
      mine: {
        [PLACE]: {
          through: PLACE,
          who: "staff",
          live: ["booked"],
          within: { from: "starts", to: "ends", days: 7 },
          retime: { tools: ["move"], by: "movedBy", at: "movedAt", aheadDays: 21 },
        },
      },
    },
  },
};
const m = manifest(ext, source as never);

let admin: ActingUser;
let crew: ActingUser;
let other: ActingUser;
let member: ActingUser;
let mine: string;
let theirs: string;

const at = (days: number) => new Date(Date.now() + days * DAY).toISOString();
const place = async (who: ActingUser) =>
  (
    (await invokeByName(
      "record.create",
      {
        object: PLACE,
        values: { name: unique("place"), staff: who.id, starts: at(1), ends: at(1.05) },
      },
      context(admin),
    )) as { id: string }
  ).id;

async function limitOf(user: ActingUser): Promise<MineLimit> {
  const op = coreRegistry.get("record.get");
  if (!op) throw new Error("record.get");
  const limit = roleMineFor(await loadStaffRights(db.query, user.id), op, user.id);
  if (!limit) throw new Error("no limit");
  return limit;
}
interface Run {
  tool?: string | null;
  extension?: string;
  humanOnly?: boolean;
  account?: string;
  actor?: string;
}
/** A call carrying the crew account's limit from inside a tool's run, as the runtime marks it. */
const inTool = async (run: Run) =>
  context(member, {
    roleMine: await limitOf(crew),
    ...(run.tool === null
      ? {}
      : {
          actor: "extension",
          extension: {
            id: run.extension ?? ext,
            // Every caller may write the object, so a refusal here is the limit's own.
            permissions: {
              read: [PLACE],
              write: [PLACE],
              operations: ["extensionSettings.list"],
              modules: ["ops"],
            },
            tool: {
              name: run.tool ?? MOVE,
              humanOnly: run.humanOnly ?? true,
              permission: `${ext}:crew`,
              calledBy: { account: run.account ?? crew.id, actor: run.actor ?? "human" },
            },
          },
        }),
  } as never);
const update = async (run: Run, id: string, values: Record<string, unknown>): Promise<unknown> =>
  invokeByName("record.update", { object: PLACE, id, values }, await inTool(run));
const THE_TOOL: Run = {};
const moved = (days: number, by = crew.id) => ({
  starts: at(days),
  ends: at(days + 0.05),
  movedBy: by,
  movedAt: new Date().toISOString(),
});
const refusedAs = { code: "forbidden", details: { rule: "role_mine" } };

beforeAll(async () => {
  expect(validateManifest(m).issues).toEqual([]);
  admin = await createUser("admin");
  crew = await createUser("member");
  other = await createUser("member");
  member = await createUser("member");
  await reconcile(m);
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', '1.0.0', 'c1', ?, ?, ?, ?)",
    ext,
    JSON.stringify(m),
    admin.id,
    now,
    now,
  );
  for (const user of [crew, other]) {
    await rawSql.run("UPDATE core_user SET pack_role = ? WHERE id = ?", ROLE, user.id);
  }
  mine = await place(crew);
  theirs = await place(other);
});

describe("the named tool's run", () => {
  it("moves a place its holder reaches, recorded as theirs", async () => {
    const out = (await update(THE_TOOL, mine, moved(3))) as { values: Record<string, unknown> };
    expect(out.values.movedBy).toBe(crew.id);
    expect(Date.parse(String(out.values.starts))).toBeGreaterThan(Date.now() + 2 * DAY);
  });

  it("finds no place of another account's", async () => {
    await expect(update(THE_TOOL, theirs, moved(3))).rejects.toMatchObject({ code: "not_found" });
  });

  it("is refused a time gone by, one too far ahead, or one that is no time", async () => {
    for (const values of [
      moved(-1),
      moved(22),
      { ...moved(3), starts: "soon" },
      { ...moved(3), ends: null },
      { ...moved(3), ends: at(30) },
    ]) {
      await expect(update(THE_TOOL, mine, values), JSON.stringify(values)).rejects.toMatchObject(
        refusedAs,
      );
    }
  });

  it("is refused a move not recorded, or recorded as someone else's", async () => {
    const { movedBy: _by, ...unsigned } = moved(3);
    const { movedAt: _at, ...undated } = moved(3);
    for (const values of [unsigned, undated, moved(3, other.id), { ...moved(3), movedAt: "x" }]) {
      await expect(update(THE_TOOL, mine, values), JSON.stringify(values)).rejects.toMatchObject(
        refusedAs,
      );
    }
  });

  it("still changes nothing else that decides the reach: who is named, the state", async () => {
    for (const values of [
      { ...moved(3), staff: other.id },
      { ...moved(3), state: "cancelled" },
      { staff: other.id },
    ]) {
      await expect(update(THE_TOOL, mine, values), JSON.stringify(values)).rejects.toMatchObject(
        refusedAs,
      );
    }
  });
});

describe("every other way stays refused", () => {
  it("no tool, another tool, another pack, a tool not a person's own, another caller, an AI", async () => {
    const runs: Run[] = [
      { tool: null },
      { tool: "other" },
      { extension: "elsewhere" },
      { humanOnly: false },
      { account: other.id },
      { actor: "assistant" },
      { actor: "automation" },
    ];
    for (const run of runs) {
      await expect(update(run, mine, moved(3)), JSON.stringify(run)).rejects.toMatchObject(
        run.extension ? { code: "forbidden" } : refusedAs,
      );
    }
  });

  it("the account's own call is the role's, which writes no record", async () => {
    await expect(
      invokeByName("record.update", { object: PLACE, id: mine, values: moved(3) }, context(crew)),
    ).rejects.toMatchObject({ code: "forbidden" });
  });
});

describe("the pack's own settings", () => {
  const settings = async (run: Run, extension: string) =>
    invokeByName("extensionSettings.list", { extension }, await inTool(run));

  it("are read by the pack's own tool, and by nothing else under the limit", async () => {
    await expect(settings(THE_TOOL, ext)).resolves.toMatchObject({ items: expect.any(Array) });
    for (const [run, asked] of [
      [{ tool: null }, ext],
      [THE_TOOL, "jobs"],
      [{ extension: "elsewhere" }, ext],
    ] as [Run, string][]) {
      await expect(settings(run, asked), JSON.stringify([run, asked])).rejects.toMatchObject({
        code: "forbidden",
      });
    }
  });
});

describe("the declaration", () => {
  const issues = (change: (copy: typeof source) => void) => {
    const copy = structuredClone(source);
    change(copy);
    return validateManifest(manifest(ext, copy as never)).issues.map(
      (i) => `${i.path}: ${i.message}`,
    );
  };
  const retime = (copy: typeof source) =>
    copy.roles.crew.mine[PLACE]?.retime as never as {
      tools: string[];
      by: string;
      at: string;
    };

  it("refuses a tool that is not a person's own write under the role's permission", () => {
    const cases: [(copy: typeof source) => void, RegExp][] = [
      [(c) => void retime(c).tools.push("nope"), /is not a tool of this extension/],
      [
        (c) => {
          delete (c.tools.move as { humanOnly?: boolean }).humanOnly;
        },
        /a person's own write/,
      ],
      [(c) => void Object.assign(c.tools.move, { risk: "read" }), /a person's own write/],
      [(c) => void Object.assign(c.tools.move, { permission: `${ext}:office` }), /a person's own/],
      [(c) => void Object.assign(retime(c), { by: "staff" }), /read-only user field/],
      [(c) => void Object.assign(retime(c), { at: "starts" }), /read-only datetime field/],
      [(c) => void Object.assign(retime(c), { by: "name" }), /read-only user field/],
    ];
    for (const [change, message] of cases) {
      expect(issues(change).join("\n"), String(message)).toMatch(message);
    }
  });

  it("refuses it on a reach with no window", () => {
    expect(
      issues((c) => {
        const reach = c.roles.crew.mine[PLACE] as Record<string, unknown>;
        delete reach.within;
      }).join("\n"),
    ).toMatch(/Only an object whose datetimes are the reach's window is moved/);
  });
});
