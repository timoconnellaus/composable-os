// Turning extension source into sandbox modules: transpile TypeScript (sucrase: types stripped,
// ES modules kept), then check and rewrite imports. Extension code may import only its own files
// (relative paths that stay inside the extension) and `@composable-os/sdk`, whose words
// (`@composable-os/sdk/messages` and `/result-words`, for files a pack's screens read too) are the
// same module. Host modules are never imported by extension code: the fixed entry module (src/executor/worker-code.ts) wires only the declared
// ones and hands them to tools as `ctx`, so an undeclared module cannot be reached (ADR 0025).
// `node:*`, other packages, dynamic `import()` and `require` are refused here; the Dynamic
// Worker's loader refuses anything unconfigured as a second line.
import type { SourceIssue } from "@composable-os/core";
import { OLD_OPS_SPECIFIER, OPS_MODULE, OPS_SPECIFIER } from "@composable-os/sdk";
import type { transform as sucraseTransform } from "sucrase";
import { resolveOwnImport } from "./resolve.ts";

export const SDK_SPECIFIER = "cos-sdk";
/**
 * What extension code may import by name: each is the one SDK module the sandbox holds. The two
 * smaller ones are for files a pack's screens read too, which must not carry the whole SDK.
 */
export const SDK_IMPORTS: readonly string[] = [
  "@composable-os/sdk",
  "@composable-os/sdk/messages",
  "@composable-os/sdk/result-words",
];
export const MAX_FILES = 100;
/**
 * How much source one extension may have, comments included. It stops a runaway one before it is
 * transpiled and type-checked; the largest shipped pack (Bookings) is just over 1 MB. An extension
 * sent over HTTP stays under that surface's own 1 MB body (packages/core/src/http/surface.ts).
 */
export const MAX_SOURCE_BYTES = 1_500_000;

export type BuildResult =
  | { ok: true; modules: Record<string, string> }
  | { ok: false; issues: SourceIssue[] };

const SOURCE_RE = /\.(ts|js)$/;
/** An extension's tests and config: kept with its source, run by `cos ext test`, never built. */
const TEST_RE = /\.(test|config)\.(ts|js)$/;

/**
 * Whether `path` is extension source the host builds and type-checks: a .ts or .js file that is
 * not a test or config (`index.test.ts`, `vitest.config.ts`), as the release bundles a pack
 * (`readExtensionFiles`). A business's own extension keeps its tests beside its source (stage 87
 * step 3): `cos ext test` runs them, the build leaves them out.
 */
export function isExtensionSource(path: string): boolean {
  return SOURCE_RE.test(path) && !TEST_RE.test(path) && !path.endsWith(".d.ts");
}
const IMPORT_FROM_RE = /(\b(?:import|export)\b[^'"`;]*?\bfrom\s*)(["'])([^"'\n]+)\2/g;
// Not preceded by a quote: `value: "import", label: "Import"` is a string, not an import.
const BARE_IMPORT_RE = /(?<!["'`])(\bimport\s*)(["'])([^"'\n]+)\2/g;

/** Removes comments so they cannot hide `import(` (strings are left alone; fail-closed). */
function stripComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

const jsName = (path: string) => path.replace(/\.ts$/, ".js");

/** Transpiles and checks every source file. Module paths in the result end in `.js`. */
/**
 * sucrase's `transform`, passed in rather than imported: cos-runner ships sucrase as a module of
 * its own, loaded on first use (apps/runner/src/sucrase.ts), so its main module neither carries nor
 * parses it; `cos ext check` passes the package's.
 */
export type Transform = typeof sucraseTransform;

export function buildExtension(files: Record<string, string>, transform: Transform): BuildResult {
  const issues: SourceIssue[] = [];
  const paths = Object.keys(files).filter(isExtensionSource);
  if (Object.keys(files).length > MAX_FILES) {
    return {
      ok: false,
      issues: [{ code: "too_large", path: "(root)", message: `At most ${MAX_FILES} files` }],
    };
  }
  const bytes = Object.values(files).reduce((n, text) => n + text.length, 0);
  if (bytes > MAX_SOURCE_BYTES) {
    return {
      ok: false,
      issues: [{ code: "too_large", path: "(root)", message: "Source is larger than 1.5 MB" }],
    };
  }
  if (!Object.hasOwn(files, "index.ts") && !Object.hasOwn(files, "index.js")) {
    issues.push({
      code: "entry",
      path: "index.ts",
      message: "An extension needs an index.ts whose default export is defineExtension({...})",
    });
  }
  const modules: Record<string, string> = {};
  for (const path of paths) {
    let code: string;
    try {
      code = transform(files[path] as string, {
        transforms: ["typescript"],
        disableESTransforms: true,
        keepUnusedImports: false,
        filePath: path,
      }).code;
    } catch (error) {
      issues.push({
        code: "syntax",
        path,
        message: error instanceof Error ? error.message : String(error),
      });
      continue;
    }
    const scan = stripComments(code);
    if (/\bimport\s*\(/.test(scan)) {
      issues.push({
        code: "import",
        path,
        message: "Dynamic import() is not allowed in extensions",
      });
    }
    if (/\brequire\s*\(/.test(scan)) {
      issues.push({ code: "import", path, message: "require() is not available; use import" });
    }
    if (/\bimport\.meta\b/.test(scan)) {
      issues.push({ code: "import", path, message: "import.meta is not available in extensions" });
    }
    const rewrite = (_match: string, head: string, quote: string, specifier: string) => {
      if (SDK_IMPORTS.includes(specifier)) return `${head}${quote}${SDK_SPECIFIER}${quote}`;
      if (specifier.startsWith("./") || specifier.startsWith("../")) {
        const target = resolveOwnImport(path, specifier, (p) => Object.hasOwn(files, p));
        if (!target) {
          issues.push({
            code: "import",
            path,
            message: `Cannot import "${specifier}": not a file of this extension`,
          });
          return `${head}${quote}${specifier}${quote}`;
        }
        const own = jsName(path).split("/");
        own.pop();
        const up = own.map(() => "..");
        const relative = `./${[...up, jsName(target)].join("/")}`;
        return `${head}${quote}${relative}${quote}`;
      }
      issues.push({
        code: "import",
        path,
        message: specifier.startsWith("codemode:")
          ? specifier === OLD_OPS_SPECIFIER
            ? `"${specifier}" was renamed "${OPS_SPECIFIER}", and extensions do not import host modules: declare "${OPS_MODULE}" in permissions.modules and call ctx.${OPS_MODULE}`
            : `Extensions do not import host modules ("${specifier}"); declare it in permissions.modules and use ctx`
          : `Cannot import "${specifier}": extensions may import only @composable-os/sdk and their own files`,
      });
      return `${head}${quote}${specifier}${quote}`;
    };
    modules[jsName(path)] = code.replace(IMPORT_FROM_RE, rewrite).replace(BARE_IMPORT_RE, rewrite);
  }
  return issues.length ? { ok: false, issues } : { ok: true, modules };
}
