#!/usr/bin/env node
// `pnpm run deploy`: deployed a single client's cos-app and cos-runner to the Cloudflare account
// wrangler was logged in to, from their wrangler.jsonc files. Since stage 68 (ADR 1310) the app
// and the runner run on Node and are never Cloudflare Workers: their wrangler.jsonc became
// wrangler.test.jsonc, a test-only config for the parts stages 69 to 97 replace, and stage 70
// deploys them on AWS. The app and the runner were all this script deployed, so it now only says
// so, before it reads or changes anything. Stage 97 step 4 deletes it.
//
// Usage: pnpm run deploy [-- --dry-run]
console.error(
  "scripts/deploy.mjs: the app and the runner are not Cloudflare Workers since stage 68 (they run " +
    "on Node, ADR 1310), so there is nothing here to deploy. They deploy to AWS from stage 70 " +
    "(docs/stages/70-deploy-to-aws.md). The gatekeepers and the fleet's Workers are deployed from " +
    "a release (`cos fleet install`, `cos fleet upgrade`).",
);
process.exitCode = 1;
