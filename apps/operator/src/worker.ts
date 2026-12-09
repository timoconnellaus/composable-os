// The operator's Worker (stage 66 step 7, ADR 0618): `operatorFetch` from packages/db, and
// nothing else. See wrangler.jsonc and packages/db/src/operator.ts for who may call it and what
// it touches. It carries the baseline and the registry's schema (postgres-files.ts), split on the
// first call that needs them.
import { type OperatorEnv, operatorFetch } from "@composable-os/db/operator";
import { postgresFiles } from "./postgres-files.ts";

export default {
  fetch: (request: Request, env: Env) =>
    operatorFetch(request, env as unknown as OperatorEnv, {
      get postgres() {
        return postgresFiles();
      },
    }),
} satisfies ExportedHandler<Env>;
