// Screen views (stage 83 step 4, ADRs 1030 and 1032; ADR 0781's note of 2026-12-09): what the
// contract checks of a declaration. A view is a web block of the pack and a read tool of the pack
// open to `device` only; `selfSelect` (the screen chooses it from its remote) only on a view whose
// read names no person. That only a shipped pack declares views is the host's check.
import { describe, expect, it } from "vitest";
import { defineExtension, defineTool, toManifest, validateManifest, z } from "../src/index.ts";

const read = (input: z.ZodType = z.object({}), output: z.ZodType = z.object({})) =>
  defineTool({
    description: "Fixture: what a screen on the wall reads.",
    input,
    output,
    risk: "read",
    audiences: ["device"],
    permission: "wall:screen",
    handler: () => ({}),
  });

function pack(views: Record<string, unknown>, tools: Record<string, unknown> = {}) {
  return defineExtension({
    id: "wall",
    version: "1.0.0",
    contractVersion: 1,
    tools: {
      board: read(),
      classProgram: read(z.object({ classTypeId: z.string(), block: z.number().int().optional() })),
      client: read(z.object({ personId: z.string() })),
      roster: read(z.object({ classId: z.string() }), z.object({ members: z.array(z.string()) })),
      staffList: defineTool({
        description: "Fixture: a staff read of the same pack.",
        input: z.object({}),
        output: z.object({}),
        risk: "read",
        handler: () => ({}),
      }),
      ...tools,
    } as never,
    screenViews: views as never,
  });
}

const issues = (views: Record<string, unknown>, tools: Record<string, unknown> = {}) =>
  validateManifest(toManifest(pack(views, tools))).issues.map((i) => `${i.path}: ${i.message}`);

describe("screen views (ADR 1032)", () => {
  it("a good declaration passes, and the manifest carries it", () => {
    const views = {
      board: {
        label: "Board",
        block: "wall-board",
        export: "BoardView",
        read: "board",
        selfSelect: true,
      },
      classProgram: {
        label: "Class program",
        block: "wall-class",
        export: "ClassView",
        read: "classProgram",
        selfSelect: true,
      },
      client: { label: "One client", block: "wall-client", export: "ClientView", read: "client" },
    };
    expect(issues(views)).toEqual([]);
    expect(toManifest(pack(views)).screenViews).toEqual(views);
    expect(toManifest(pack({}))).not.toHaveProperty("screenViews");
  });

  it("refuses selfSelect on a view whose read names a person, in its input or its output", () => {
    expect(
      issues({
        client: {
          label: "Client",
          block: "wall-client",
          export: "ClientView",
          read: "client",
          selfSelect: true,
        },
      }),
    ).toContain(
      "screenViews.client.selfSelect: A screen chooses for itself only a view about no one person; tools.client names a person (input personId): leave selfSelect out, so staff put it on a screen",
    );
    expect(
      issues({
        roster: {
          label: "Roster",
          block: "wall-roster",
          export: "RosterView",
          read: "roster",
          selfSelect: true,
        },
      }),
    ).toContain(
      "screenViews.roster.selfSelect: A screen chooses for itself only a view about no one person; tools.roster names a person (output members): leave selfSelect out, so staff put it on a screen",
    );
    // Without selfSelect the same views pass: staff put them on a screen.
    expect(
      issues({
        client: { label: "Client", block: "wall-client", export: "ClientView", read: "client" },
        roster: { label: "Roster", block: "wall-roster", export: "RosterView", read: "roster" },
      }),
    ).toEqual([]);
  });

  it("runs a view over another only when the screen may choose it itself (stage 83 step 5)", () => {
    const timer = { label: "Timer", block: "wall-board", export: "BoardView", read: "board" };
    expect(issues({ timer: { ...timer, selfSelect: true, over: true } })).toEqual([]);
    expect(
      toManifest(pack({ timer: { ...timer, selfSelect: true, over: true } })).screenViews?.timer,
    ).toMatchObject({
      over: true,
    });
    expect(issues({ timer: { ...timer, over: true } })).toContain(
      "screenViews.timer.over: A view runs over another only when the screen may choose it itself: add selfSelect",
    );
  });

  it("holds the read to a device-only read of this pack, and the block to a web block of it", () => {
    expect(
      issues({ a: { label: "A", block: "wall-a", export: "AView", read: "staffList" } }),
    ).toContain("screenViews.a.read: A screen view's read is open to device only: tools.staffList");
    expect(
      issues({ a: { label: "A", block: "wall-a", export: "AView", read: "nothing" } }),
    ).toContain('screenViews.a.read: "nothing" must be a tool of this pack');
    expect(
      issues({ a: { label: "A", block: "other-a", export: "AView", read: "board" } }),
    ).toContain(
      'screenViews.a.block: "other-a" must be a web block of this pack (wall-<name>, never a native one or another pack\'s)',
    );
    expect(issues({ a: { label: "A", block: "wall-native-a", read: "board" } })).toHaveLength(1);
    const write = defineTool({
      description: "Fixture: a write a screen may not make.",
      input: z.object({}),
      output: z.object({}),
      risk: "write",
      audiences: ["device"],
      permission: "wall:screen",
      handler: () => ({}),
    });
    expect(
      issues({ a: { label: "A", block: "wall-a", export: "AView", read: "write" } }, { write }),
    ).toContain("screenViews.a.read: A screen view's read is a read (risk read)");
  });

  it("a view's read needs no device role: its permission is held by the screens showing it", () => {
    const views = {
      board: { label: "Board", block: "wall-board", export: "BoardView", read: "board" },
    };
    expect(issues(views).filter((i) => i.includes("No device role"))).toEqual([]);
  });
});

describe("a screen's page (stage 83 step 5)", () => {
  const withPage = (screenPage: unknown) =>
    defineExtension({
      id: "wall",
      version: "1.0.0",
      contractVersion: 1,
      screenPage: screenPage as never,
    });
  const pageIssues = (screenPage: unknown) =>
    validateManifest(toManifest(withPage(screenPage))).issues.map((i) => `${i.path}: ${i.message}`);

  it("carries a web block of the pack and its component", () => {
    expect(pageIssues({ block: "wall-tv", export: "ScreenPage" })).toEqual([]);
    expect(toManifest(withPage({ block: "wall-tv", export: "ScreenPage" })).screenPage).toEqual({
      block: "wall-tv",
      export: "ScreenPage",
    });
  });

  it("refuses another pack's block, a native one and a name that is not a component", () => {
    expect(pageIssues({ block: "other-tv", export: "ScreenPage" })).toContain(
      `screenPage.block: "other-tv" must be a web block of this pack (wall-<name>, never a native one or another pack's)`,
    );
    expect(pageIssues({ block: "wall-native-tv", export: "ScreenPage" }).length).toBe(1);
    expect(pageIssues({ block: "wall-tv", export: "screenPage" })).toContain(
      `screenPage.export: "screenPage" must be the name of a component (PascalCase)`,
    );
  });
});
