// The dependencies that import the Workers' modules (`cloudflare:workers` and the like), which
// only the aliases to the stand-ins in src/node answer, so Vite must load them itself rather than
// leave them to Node: `pnpm dev` (vite.config.ts, `ssr.noExternal`) and the Node suite
// (vitest.node.config.ts, `server.deps.inline`). Each goes with the part of stages 69 to 74 that
// replaces what uses it.
export const IMPORT_CLOUDFLARE = [
  "agents",
  "@cloudflare/workers-oauth-provider",
  "@cloudflare/computer",
  "@cloudflare/containers",
  "capnweb",
];
