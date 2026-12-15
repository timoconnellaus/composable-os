// The packages we vendor from cloudflare/cloudflare-os and what each takes from upstream (stage 73
// step 9 deleted the interface, the kit, mcp-shared, the logger and the gatekeepers no product
// uses, ADR 1310 decision 29; what is left is the configurator authoring API and inbound mail's
// types and configurator). Shared by
// scripts/vendor-gatekeepers.mjs (which copies them) and scripts/upstream-sync-check.mjs (which
// reports upstream changes since the recorded commit).

export const UPSTREAM_REPO = "https://github.com/cloudflare/cloudflare-os.git";

/**
 * What each package takes. `dirs` are replaced wholesale (minus `keep`, which holds local files
 * such as shims); `files` map an upstream path (relative to the upstream root) to a package path.
 */
export const PACKAGES = [
  {
    target: "packages/gatekeeper-configurator-ui",
    upstream: "packages/configurator-ui",
    dirs: [],
    files: [
      ["packages/configurator-ui/src/index.ts", "src/index.ts"],
      ["packages/configurator-ui/src/runtime/options.ts", "src/runtime/options.ts"],
      ["packages/configurator-ui/src/runtime/options.test.ts", "src/runtime/options.test.ts"],
    ],
  },
  {
    target: "packages/gatekeeper-email",
    upstream: "packages/gatekeeper-email",
    dirs: ["src"],
    // Since stage 73 step 6 mail arrives through SES and the connections process: the README and
    // src/mailbox.ts and src/parse.ts are ours. A sync brings back upstream's Worker
    // (src/email.ts, src/observability.ts): delete them again (UPSTREAM.md).
    files: [],
    keep: ["src/generated", "src/mailbox.ts", "src/parse.ts"],
  },
];
