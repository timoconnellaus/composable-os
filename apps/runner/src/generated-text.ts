// The runner's Text modules (scripts/bundle.mjs writes them into generated/), each a module of its
// own in the upload. With find_additional_modules on (wrangler.jsonc), wrangler names each by its
// path under src/ and keeps its import as written, and Cloudflare resolves that specifier from
// the main module (index.js). So they are imported here, at src/'s top, where the specifier is
// the module's name; imported from a folder below (src/executor/), the specifier would be
// "../generated/…" and the upload is refused (0.1.0-beta.22's upgrade, 10021). Import them from
// this file, never from generated/ directly. The release and the bundle budget check every
// relative import against the modules uploaded (scripts/release/module-imports.ts).
import CHECKER from "./generated/checker.txt";
import SDK_BUNDLE from "./generated/sdk-bundle.txt";
import SHIPPED_TEXT from "./generated/shipped.txt";

export { CHECKER, SDK_BUNDLE, SHIPPED_TEXT };
