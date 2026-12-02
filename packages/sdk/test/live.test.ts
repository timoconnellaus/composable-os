// Live topics in the contract (stage 83 step 1, ADR 1030): an object declares which fields are
// topics (a relation to one record or a user field), a read tool declares `live: true` and names
// what it read with `ctx.live.watch`. That only a shipped pack declares live fields is the host's
// check (core's install), as for device roles.
import { describe, expect, it } from "vitest";
import { defineExtension, defineTool, toManifest, validateManifest, z } from "../src/index.ts";
import { createTestHost } from "../src/testing.ts";

function pack(live: readonly string[] | undefined, tools: Record<string, unknown> = {}) {
  return defineExtension({
    id: "gym",
    version: "1.0.0",
    contractVersion: 1,
    permissions: { read: ["person"], write: [], operations: [], modules: ["ops"] },
    objects: {
      session: {
        label: "Session",
        plural: "Sessions",
        role: "setup",
        titleField: "title",
        fields: {
          title: { type: "text", label: "Title" },
          person: { type: "relation", label: "Person", to: "person" },
          coach: { type: "user", label: "Coach" },
          people: { type: "relation", label: "People", to: "person", many: true },
          note: { type: "text", label: "Note" },
        },
        ...(live ? { live } : {}),
      },
    },
    tools: tools as never,
  });
}

const issues = (live: readonly string[] | undefined, tools: Record<string, unknown> = {}) =>
  validateManifest(toManifest(pack(live, tools))).issues.map((i) => `${i.path}: ${i.message}`);

const read = (extra: Record<string, unknown> = {}) =>
  defineTool({
    description: "Fixture: a person's sessions for today.",
    input: z.object({ personId: z.string() }),
    output: z.object({ ok: z.boolean() }),
    risk: "read",
    handler: (input, ctx) => {
      ctx.live.watch("gym.session", "person", input.personId);
      return { ok: true };
    },
    ...extra,
  });

describe("live fields on an object (ADR 1030)", () => {
  it("a relation to one record and a user field are topics, and the manifest carries them", () => {
    expect(issues(["person", "coach"])).toEqual([]);
    expect(toManifest(pack(["person"])).objects.session?.live).toEqual(["person"]);
  });

  it("anything else is refused, and a field is named once", () => {
    expect(issues(["note"])).toContain(
      'objects.session.live.0: "note" must be a relation field (one record) or a user field of session',
    );
    expect(issues(["people"])).toContain(
      'objects.session.live.0: "people" must be a relation field (one record) or a user field of session',
    );
    expect(issues(["missing"])).toContain(
      'objects.session.live.0: "missing" must be a relation field (one record) or a user field of session',
    );
    expect(issues(["person", "person"])).toContain(
      "objects.session.live: A live field is named once",
    );
  });
});

describe("a live read tool (ADR 1030)", () => {
  it("is a read", () => {
    expect(issues(["person"], { today: read({ live: true }) })).toEqual([]);
    expect(issues(["person"], { today: read({ live: true, risk: "write" }) })).toContain(
      "tools.today.live: A live tool is a read (risk read): it names what it read",
    );
    expect(toManifest(pack(["person"], { today: read({ live: true }) })).tools.today?.live).toBe(
      true,
    );
  });

  it("the test host checks what it watches as the host does", async () => {
    const good = createTestHost(pack(["person"], { today: read({ live: true }) }));
    await good.runTool("today", { personId: "per_1" });
    expect(good.watched).toEqual([["gym.session", "person", "per_1"]]);

    const undeclaredTool = createTestHost(pack(["person"], { today: read() }));
    await expect(undeclaredTool.runTool("today", { personId: "per_1" })).rejects.toThrow(
      "today watched gym.session.person but does not declare live: true",
    );

    const undeclaredField = createTestHost(pack(["coach"], { today: read({ live: true }) }));
    await expect(undeclaredField.runTool("today", { personId: "per_1" })).rejects.toThrow(
      "today watched gym.session.person, which gym.session does not declare in live",
    );
  });
});
