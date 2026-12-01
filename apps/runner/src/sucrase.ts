// sucrase, which transpiles extension source, Code Mode scripts and producers, as a module of its
// own, loaded on first use. scripts/bundle.mjs prebuilds it into generated/sucrase.js and
// wrangler.jsonc's rule keeps that file a separate ES module, so the main module neither carries
// nor parses it at startup (about 380 KiB of it, shipped). The import must stay here, at src/'s
// top: wrangler keeps an additional module's specifier as written, relative to the main module.

export const loadSucrase = (): Promise<typeof import("./generated/sucrase.js")> =>
  import("./generated/sucrase.js");
