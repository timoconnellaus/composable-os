// buildExtension's import rules: the same as the type check's (src/resolve.ts).

import { transform } from "sucrase";
import { describe, expect, it } from "vitest";
import { buildExtension, SDK_SPECIFIER } from "../src/build.ts";

describe("buildExtension", () => {
  it("resolves an own file named with .js to its .ts, as the type check does", () => {
    const built = buildExtension(
      {
        "index.ts": 'import { b } from "./util.js";\nexport default b;',
        "util.ts": "export const b = 2;",
      },
      transform,
    );
    expect(built.ok).toBe(true);
    if (built.ok) expect(built.modules["index.js"]).toContain('from "./util.js"');
  });

  it("reads the SDK's words from their own path as the one SDK, and no other of its paths", () => {
    const from = (path: string) =>
      buildExtension(
        { "index.ts": `import { packWords } from "${path}";\nexport default packWords;` },
        transform,
      );
    const words = from("@composable-os/sdk/messages");
    expect(words.ok).toBe(true);
    if (words.ok) expect(words.modules["index.js"]).toContain(`from "${SDK_SPECIFIER}"`);
    expect(from("@composable-os/sdk/testing").ok).toBe(false);
  });

  it("resolves a nested file and refuses one outside the extension", () => {
    const built = buildExtension(
      {
        "index.ts": 'import { a } from "./lib";\nimport { x } from "../x";\nexport default a + x;',
        "lib/index.ts": 'export { a } from "../tools/a.ts";',
        "tools/a.ts": "export const a = 1;",
      },
      transform,
    );
    expect(built.ok).toBe(false);
    if (!built.ok) {
      expect(built.issues).toEqual([
        {
          code: "import",
          path: "index.ts",
          message: 'Cannot import "../x": not a file of this extension',
        },
      ]);
    }
  });
});
