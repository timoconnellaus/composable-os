// The runner's entry for its Workers test pool (the products and two-client suites), and the module
// `wrangler types` reads from (stage 68 step 7): the runner's main module is gone with its lazy
// shells (ADR 1230's dated note), and the Node host starts the runner in process (`startRunner`).
// The suites on the pool start it here, with the pool's environment. No class is bound: the
// integration host and the fake gatekeeper went in stage 73 step 9.
import { env } from "cloudflare:workers";
import Runner, { startRunner } from "../src/runner.ts";

startRunner(env as unknown as Env);

export default Runner;
