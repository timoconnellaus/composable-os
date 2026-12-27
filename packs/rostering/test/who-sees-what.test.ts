// Who gets which of Rostering's screens, and what the pack may ask of the host. A screen shows in
// the admin only to someone who holds the tools it opens (stage 47, ADR 0660), so the tools a
// screen names decide who sees it: a cleaner sees the roster and their own screens and never pay;
// only whoever rosters sees others' time off and the timesheets; only whoever handles pay sees
// pay. And every host operation a tool calls must be one the pack declares, or the host refuses
// the call when a person uses the tool.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import rostering from "../index.ts";

const dir = join(dirname(fileURLToPath(import.meta.url)), "..");

interface Tool {
  permission?: string | string[];
  humanOnly?: boolean;
  risk?: string;
}
interface Screen {
  label: string;
  block: string;
  export: string;
  opens: string[];
}
const tools = rostering.tools as unknown as Record<string, Tool>;
const screens = rostering.screens as unknown as Record<string, Screen>;

interface Block {
  operations: string[];
  files: string[];
  dependsOn: string[];
}
/** A block's manifest, or null when the pack has no such block (a shared `ui-*` part). */
function readBlock(id: string): Block | null {
  const file = join(dir, "blocks", id, "block.json");
  if (!existsSync(file)) return null;
  const block = JSON.parse(readFileSync(file, "utf8")) as Partial<Block>;
  return {
    operations: block.operations ?? [],
    files: block.files ?? [],
    dependsOn: block.dependsOn ?? [],
  };
}

const TEAM = ["rostering:team", "rostering:roster"];
/** The permissions that let someone use a tool. */
const holders = (tool: string): string[] => [tools[tool]?.permission ?? []].flat();

const TEAMS_SCREENS = ["roster", "myShifts", "offers", "myTimeOff", "myCalendar", "myCertificates"];
const ROSTERERS_SCREENS = [
  "home",
  "patterns",
  "qualifications",
  "timeOff",
  "settings",
  "checklists",
  "hours",
  "certificates",
];

describe("who sees which screen", () => {
  it("every screen is one of the team's, the rosterers' or pay's", () => {
    expect(Object.keys(screens).sort()).toEqual(
      [...TEAMS_SCREENS, ...ROSTERERS_SCREENS, "certificateSetup", "pay"].sort(),
    );
  });

  it("every screen opens tools the pack has", () => {
    for (const [name, screen] of Object.entries(screens)) {
      expect(screen.opens.length, name).toBeGreaterThan(0);
      for (const tool of screen.opens) expect(tools[tool], `${name} opens ${tool}`).toBeDefined();
    }
  });

  it("the rostered team (a cleaner with no other access) holds every tool of the team's screens", () => {
    for (const name of TEAMS_SCREENS) {
      for (const tool of screens[name]?.opens ?? []) {
        expect(holders(tool), `${name} opens ${tool}`).toEqual(TEAM);
      }
    }
  });

  it("the rosterers' screens need the rosterers' permission for every tool: the team never sees them", () => {
    for (const name of ROSTERERS_SCREENS) {
      for (const tool of screens[name]?.opens ?? []) {
        expect(holders(tool), `${name} opens ${tool}`).toEqual(["rostering:manage"]);
      }
    }
  });

  it("what is asked for is set up by whoever rosters, though the team may read it", () => {
    expect(screens.certificateSetup?.opens).toContain("certificateSave");
    expect(holders("certificateSave")).toEqual(["rostering:manage"]);
    expect(holders("certificatesAsked")).toEqual(TEAM);
  });

  it("a certificate's dates, number and file are a person's at the screen, never an assistant's", () => {
    for (const tool of [
      "certificatesTeam",
      "certificatesPerson",
      "certificateHold",
      "certificateCheck",
      "certificateShow",
      "certificateDrop",
    ]) {
      expect(tools[tool]?.humanOnly, tool).toBe(true);
    }
  });

  it("pay needs the pay permission, and its tools are a person's at the screen", () => {
    for (const tool of screens.pay?.opens ?? []) {
      expect(holders(tool), tool).toEqual(["rostering:pay"]);
      expect(tools[tool]?.humanOnly, tool).toBe(true);
    }
  });

  it("the rosterers' and pay's permissions are held by admins and by grant only", () => {
    expect(rostering.restricted).toEqual(["rostering:manage", "rostering:pay"]);
    for (const role of Object.values(rostering.roles ?? {})) {
      expect(role.permissions).toEqual(["rostering:team"]);
      // No record reads: the team role works only through the tools.
      expect(role.read).toEqual([]);
    }
  });

  it("every screen's block is in the pack, and exports what the screen names", () => {
    for (const [name, screen] of Object.entries(screens)) {
      const block = readBlock(screen.block);
      expect(block, `${name}: ${screen.block}`).not.toBeNull();
      const sources = (block?.files ?? [])
        .filter((file) => file.endsWith(".tsx"))
        .map((file) => readFileSync(join(dir, "blocks", screen.block, file), "utf8"))
        .join("\n");
      expect(sources, `${name}: ${screen.export}`).toMatch(
        new RegExp(`export function ${screen.export}\\b`),
      );
    }
  });

  it("a screen's block asks the host for the tools that gate it, itself or through a block it builds on", () => {
    const operationsOf = (id: string, seen = new Set<string>()): string[] => {
      if (seen.has(id)) return [];
      seen.add(id);
      const block = readBlock(id);
      if (!block) return [];
      return [
        ...block.operations,
        ...block.dependsOn.flatMap((dependency) => operationsOf(dependency, seen)),
      ];
    };
    for (const [name, screen] of Object.entries(screens)) {
      // Team settings adds duties through the records, and is gated as the rosterers' screens are.
      if (name === "settings") continue;
      const asked = operationsOf(screen.block);
      for (const tool of screen.opens) {
        expect(asked, `${name} (${screen.block}) is gated by ${tool}`).toContain(
          `x.rostering.${tool}`,
        );
      }
    }
  });

  it("no block asks for a tool the pack does not have", () => {
    const ids = readdirSync(join(dir, "blocks")).filter((id) => readBlock(id));
    expect(ids.length).toBeGreaterThan(15);
    for (const id of ids) {
      for (const operation of readBlock(id)?.operations ?? []) {
        const tool = operation.match(/^x\.rostering\.(.+)$/)?.[1];
        if (tool) expect(tools[tool], `${id} asks for ${operation}`).toBeDefined();
      }
    }
  });
});

describe("what the pack may ask of the host", () => {
  // Every file with tools. A pack reads and writes its own objects' records without asking (the
  // day-off reasons, in hours-tools.ts), so those calls are not operations it declares.
  const source = ["tools.ts", "hours-tools.ts", "certificate-tools.ts"]
    .map((file) => readFileSync(join(dir, file), "utf8"))
    .join("\n");
  const called = [
    ...new Set([...source.matchAll(/ops\.call(?:<[^(]*>)?\(\s*"([^"]+)"/g)].map((m) => m[1])),
  ].filter((name) => !name?.startsWith("record."));
  const declared: readonly string[] = rostering.permissions?.operations ?? [];

  it("every operation a tool calls is declared, so the host lets the call through", () => {
    expect(called.length).toBeGreaterThan(0);
    expect(called.filter((name) => !declared.includes(name as string))).toEqual([]);
  });

  it("declares nothing it does not call", () => {
    expect(declared.filter((name) => !called.includes(name))).toEqual([]);
  });

  it("asks only for the roster's and the checklists' operations: no records, people or settings", () => {
    for (const name of declared) expect(name).toMatch(/^(staffing|checklist)\./);
  });

  it("every tool names who may use it", () => {
    for (const [name, tool] of Object.entries(tools)) {
      expect(holders(name).length, name).toBeGreaterThan(0);
      expect(["read", "write", "destructive", "external"], name).toContain(tool.risk);
    }
  });
});
