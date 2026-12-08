#!/usr/bin/env node
// Does `PUT /accounts/{id}/workflows/{name}` need a workers.dev subdomain on the account (COS-18,
// example 10)? The deploy makes that call for every Workflow (packages/release/src/deploy.ts, the
// Workflows step), and a custom-domain install creates no subdomain. Only an account WITHOUT a
// workers.dev subdomain can answer, so this refuses to run on one that has one.
//
// It uploads a throwaway Worker `cos-probe-workflow-<random>` with one Workflow class, creates its
// Workflow, reports what Cloudflare answered, and deletes both whatever happened. Nothing else in
// the account is touched.
//
// Usage: CLOUDFLARE_ACCOUNT_ID=… CLOUDFLARE_API_TOKEN=… node scripts/release/probe-workflow-subdomain.ts
//   exit 0: the Workflow was created without a subdomain (none needed)
//   exit 1: Cloudflare refused it (the error is printed)
//   exit 2: the account has a subdomain, or the credentials are missing: nothing was tried
import { CloudflareApiError, CloudflareClient } from "@composable-os/release";

const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const token = process.env.CLOUDFLARE_API_TOKEN;
if (!accountId || !token) {
  console.error("Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN.");
  process.exit(2);
}
const api = new CloudflareClient({ token });
const subdomain = await api.workersSubdomain(accountId);
if (subdomain) {
  console.error(
    `This account has the workers.dev subdomain ${subdomain}.workers.dev, so it cannot show whether one is needed. Run it on an account without one.`,
  );
  process.exit(2);
}

const suffix = Math.random().toString(36).slice(2, 8);
const script = `cos-probe-workflow-${suffix}`;
const workflow = `cos-probe-flow-${suffix}`;
const source = `import { WorkflowEntrypoint } from "cloudflare:workers";
export class ProbeFlow extends WorkflowEntrypoint { async run() { return "ok"; } }
export default { fetch() { return new Response("probe"); } };
`;
let code = 1;
try {
  await api.putScript(
    accountId,
    script,
    {
      main_module: "index.js",
      compatibility_date: "2026-11-01",
      bindings: [
        { type: "workflow", name: "FLOW", workflow_name: workflow, class_name: "ProbeFlow" },
      ],
    },
    [{ name: "index.js", type: "esm", bytes: new TextEncoder().encode(source) }],
  );
  try {
    await api.putWorkflow(accountId, workflow, { class_name: "ProbeFlow", script_name: script });
    const listed = (await api.listWorkflows(accountId)).some((w) => w.name === workflow);
    console.log(
      `No workers.dev subdomain, and the Workflow was created (listed: ${listed}): none is needed.`,
    );
    code = listed ? 0 : 1;
  } catch (error) {
    const detail =
      error instanceof CloudflareApiError ? `HTTP ${error.status} ${error.message}` : String(error);
    console.log(`No workers.dev subdomain, and Cloudflare refused the Workflow: ${detail}`);
  }
} finally {
  await api.deleteWorkflow(accountId, workflow).catch(() => {});
  await api.deleteScript(accountId, script).catch(() => {});
  console.log(`Cleaned up ${script} and ${workflow}.`);
}
process.exit(code);
