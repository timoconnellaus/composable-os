// Every relative import in a Worker's modules must name another module of the same upload, by the
// name it is uploaded under and of the type its extension says. Cloudflare resolves a specifier
// against the importing module's own name (index.js imports "./generated/checker.txt", not
// "../generated/checker.txt"), and refuses the whole version when one does not resolve (10021,
// "Invalid module specifier"). Wrangler keeps an import as written when the config sets
// find_additional_modules, so an import made from a file deeper than the entry's folder ships a
// specifier no module answers: 0.1.0-beta.22's runner failed its upgrade that way.
//
// Checked where the modules are made (the release build, scripts/release/build-release.ts, and
// cos-runner's bundle budget), before anything reaches Cloudflare.
import { extname, posix } from "node:path";
import type { ManifestModule } from "@composable-os/release";
import { init, parse } from "es-module-lexer";

/** A module's type from its extension, as wrangler's default rules and the release name them. */
export const MODULE_TYPES: Record<string, ManifestModule["type"]> = {
  ".js": "esm",
  ".mjs": "esm",
  ".txt": "text",
  ".svg": "text",
  ".html": "text",
  ".sql": "text",
  ".wasm": "wasm",
  ".bin": "data",
};

export interface UploadedModule {
  name: string;
  type: ManifestModule["type"];
  bytes: Uint8Array;
}

/**
 * The problems with a Worker's relative imports: a specifier that leaves the Worker's root, names
 * no uploaded module, or names one of another type than its extension says. Empty when every
 * import resolves. Bare specifiers (cloudflare:, node:, a package left external) are not checked.
 */
export async function moduleImportProblems(modules: readonly UploadedModule[]): Promise<string[]> {
  await init;
  const byName = new Map(modules.map((m) => [m.name, m]));
  const problems: string[] = [];
  for (const module of modules) {
    if (module.type !== "esm") continue;
    const [imports] = parse(new TextDecoder().decode(module.bytes), module.name);
    for (const { specifier } of imports) {
      if (!specifier || !(specifier.startsWith("./") || specifier.startsWith("../"))) continue;
      const target = posix.normalize(posix.join(posix.dirname(module.name), specifier));
      const at = `${module.name} imports "${specifier}"`;
      if (target.startsWith("../")) {
        problems.push(`${at}, outside the Worker's modules`);
        continue;
      }
      const found = byName.get(target);
      if (!found) {
        problems.push(`${at}, but no module is named ${target}`);
        continue;
      }
      const expected = MODULE_TYPES[extname(target)];
      if (expected && found.type !== expected)
        problems.push(`${at}, a ${found.type} module where its name says ${expected}`);
    }
  }
  return problems;
}
