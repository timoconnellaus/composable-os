// The Workers pool's `env`, for the suites still on it (the app's and the runner's until stage 68
// step 11; the gatekeepers and the parts stages 72 to 74 replace until their stage), in place of
// `packages/db/testing/env.ts`, the Node suites' environment: `defineWorkersTestConfig` resolves
// that module here, so the shared test helpers read one `env` on either runtime. Deleted with the
// Workers half of vitest.ts.
export { env } from "cloudflare:workers";
