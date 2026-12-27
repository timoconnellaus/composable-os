// `ctx.together` in a pack's own tests (ADR 2601): all of a unit's saves or none, as the host in
// whose process a proved pack runs, and refused where the pack would run in the sandbox.
import { describe, expect, it } from "vitest";
import { defineExtension, defineTool, z } from "../src/index.ts";
import { createTestHost } from "../src/testing.ts";

const extension = defineExtension({
  id: "boxes",
  version: "1.0.0",
  contractVersion: 1,
  label: "Boxes",
  permissions: { modules: ["ops"], operations: [], read: [], write: [] },
  objects: {
    box: {
      label: "Box",
      plural: "Boxes",
      titleField: "name",
      fields: { name: { type: "text", label: "Name", required: true } },
    },
  },
  tools: {
    pack: defineTool({
      description: "Makes one box for each name, all or none.",
      risk: "write",
      input: z.object({ names: z.array(z.string()), fail: z.enum(["throw", "save"]).optional() }),
      output: z.object({ made: z.number() }),
      async handler({ names, fail }, ctx) {
        const made = await ctx.together(async (ops) => {
          for (const name of names) {
            await ops.call("record.create", { object: "boxes.box", values: { name } });
          }
          if (fail === "throw") throw new Error("changed its mind");
          if (fail === "save") {
            await ops
              .call("record.update", { object: "boxes.box", id: "none", values: { name: "x" } })
              .catch(() => undefined);
          }
          return names.length;
        });
        return { made };
      },
    }),
  },
});

const boxes = (host: ReturnType<typeof createTestHost>) => [
  ...(host.records.get("boxes.box")?.values() ?? []),
];

describe("ctx.together in a test host", () => {
  it("keeps every save when the work finishes", async () => {
    const host = createTestHost(extension);
    expect(await host.runTool("pack", { names: ["a", "b"] })).toEqual({ made: 2 });
    expect(boxes(host)).toHaveLength(2);
  });

  it("puts every record back when the code throws, or a save failed though it was caught", async () => {
    const host = createTestHost(extension);
    await host.runTool("pack", { names: ["first"] });
    await expect(host.runTool("pack", { names: ["a"], fail: "throw" })).rejects.toThrow(
      "changed its mind",
    );
    await expect(host.runTool("pack", { names: ["a"], fail: "save" })).rejects.toThrow();
    expect(boxes(host)).toMatchObject([{ name: "first" }]);
  });

  it("is refused as in the sandbox, saving nothing", async () => {
    const host = createTestHost(extension, { together: false });
    await expect(host.runTool("pack", { names: ["a"] })).rejects.toThrow(/runs in the sandbox/);
    expect(boxes(host)).toHaveLength(0);
  });
});
