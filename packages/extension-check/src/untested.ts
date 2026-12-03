// The rule `cos ext test` checks before it runs an extension's tests (ADR 0405): every tool and
// every automation the extension declares is named in a test file. Runtime-neutral: the cos
// command reads the names from the manifest it evaluates (node/test.ts); the checks sandbox
// (apps/checks) is sent them by the runner, which evaluated the manifest under Worker Loader, so
// the sandbox never runs an extension's code outside workerd.

/** The names an extension's manifest declares that its tests must name. */
export interface DeclaredNames {
  tools: readonly string[];
  automations: readonly string[];
}

/** The names of a manifest's tools and automations. */
export function declaredNames(manifest: unknown): DeclaredNames {
  const m = (manifest ?? {}) as { tools?: unknown; automations?: unknown };
  const keys = (value: unknown) =>
    value && typeof value === "object" ? Object.keys(value as object) : [];
  return { tools: keys(m.tools), automations: keys(m.automations) };
}

function escaped(name: string): string {
  return name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Each declared name no test file mentions, as `tool <name>` or `automation <name>`. */
export function missingTests(declared: DeclaredNames, tests: string): string[] {
  const missing: string[] = [];
  for (const [kind, names] of [
    ["tool", declared.tools],
    ["automation", declared.automations],
  ] as const) {
    for (const name of names) {
      if (!new RegExp(`["'\`]${escaped(name)}["'\`]`).test(tests)) missing.push(`${kind} ${name}`);
    }
  }
  return missing;
}

/** Whether a path is a test file (`*.test.ts` or `*.test.js`). */
export function isTestFile(path: string): boolean {
  return /\.test\.(ts|js)$/.test(path);
}
