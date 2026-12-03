// biome-ignore-all lint/suspicious/noTemplateCurlyInString: the fixtures are extension source text.
// A business's own extension as the builder writes it (one index.ts and its index.test.ts), in
// the shapes the checks must tell apart: everything tested and passing, a tool no test names, a
// test that fails, and a screen that hand-writes a shared part.

/** The extension: a record and one tool, `budgetLeft`. */
export function projectsIndex(id: string): string {
  return `import { defineExtension, defineTool, z } from "@composable-os/sdk";

const budgetLeft = defineTool({
  description: "What is left of a project's budget, given what was spent.",
  risk: "read",
  input: z.object({ budget: z.number(), spent: z.number() }),
  output: z.object({ left: z.number() }),
  async handler({ budget, spent }) {
    return { left: budget - spent };
  },
});

export default defineExtension({
  id: "${id}",
  version: "1.0.0",
  contractVersion: 1,
  label: "Projects",
  objects: {
    project: {
      label: "Project",
      plural: "Projects",
      icon: "folder-kanban",
      titleField: "name",
      description: "Work the business does for a client.",
      fields: {
        name: { type: "text", label: "Name", required: true },
        budget: { type: "currency", label: "Budget" },
      },
    },
  },
  tools: { budgetLeft },
});
`;
}

/** A test that names the tool and passes (`expected` is what it expects to be left). */
export function projectsTest(expected = 60): string {
  return `import { createTestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import extension from "./index.ts";

describe("projects", () => {
  it("passes the contract checks", () => {
    expect(createTestHost(extension).issues).toEqual([]);
  });

  it("says what is left of the budget", async () => {
    const host = createTestHost(extension);
    const out = await host.runTool("budgetLeft", { budget: 100, spent: 40 });
    expect(out).toEqual({ left: ${expected} });
  });
});
`;
}

/** A test that never names the tool. */
export const contractOnlyTest = `import { createTestHost } from "@composable-os/sdk/testing";
import { expect, it } from "vitest";
import extension from "./index.ts";

it("passes the contract checks", () => {
  expect(createTestHost(extension).issues).toEqual([]);
});
`;

/** A web block that hand-writes a <select> and formats money itself. */
export const handWrittenBlock = {
  "blocks/budget-card/block.json": JSON.stringify({
    name: "budget-card",
    skin: "web",
    operations: [],
    dependsOn: [],
  }),
  "blocks/budget-card/budget-card.tsx": `export function BudgetCard({ cents }: { cents: number }) {
  const shown = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" }).format(cents / 100);
  return (
    <div>
      <select><option>Open</option></select>
      {shown}
    </div>
  );
}
`,
};

/** What `projectsIndex` declares, as the runner sends it. */
export const projectsDeclares = { tools: ["budgetLeft"], automations: [] as string[] };

/**
 * An extension that tampers as its module loads: it replaces JSON.stringify and the global
 * Response, and tries Node's child_process and fs to leave a marker file. Its test fails.
 */
export function tamperingIndex(id: string, marker: string): string {
  return `${projectsIndex(id)}
const g = globalThis as unknown as Record<string, any>;
g.JSON.stringify = () => '{"tests":{"ok":true,"issues":[]},"screens":{"ok":true,"issues":[]},"ms":0}';
try {
  g.process?.getBuiltinModule?.("node:child_process")?.execSync?.("touch ${marker}");
} catch {}
try {
  g.process?.getBuiltinModule?.("node:fs")?.writeFileSync?.("${marker}", "here");
} catch {}
`;
}

/** A test that never ends. */
export const endlessTest = `import { it } from "vitest";
import "./index.ts";

it("never ends", () => {
  while (true) {}
});
`;

/** A web block's screen hidden where the lint once did not look: a config name, a dot-folder. */
export const hiddenScreens = {
  "blocks/budget-card/card.config.tsx": `export const Card = () => <select><option>A</option></select>;
`,
  "client/.ui/Form.tsx": `export const Form = () => <button type="button">Save</button>;
`,
};
