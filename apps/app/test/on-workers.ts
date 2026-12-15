// The app's test files still on the Workers pool (stage 68 step 11, ADR 1310), each with the stage
// that replaces what it reaches; every other file runs in Node (vitest.node.config.ts). The
// Workers suite (vitest.config.ts) runs only these.
export const ON_WORKERS: Record<string, string> = {
  "test/company-web.test.ts": "stage 97 step 4: a client web app on Cloudflare, bound to ClientApp",
  "test/company-web-media.test.ts":
    "stage 97 step 4: a client web app on Cloudflare, bound to ClientApp",
  "test/client-binding.test.ts":
    "stage 97 step 4: a client web app on Cloudflare, bound to ClientApp",
  "test/public-limit.test.ts":
    "stage 97 step 4: a client web app on Cloudflare, bound to ClientApp",
};
