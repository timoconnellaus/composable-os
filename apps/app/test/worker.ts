// Minimal entry for the Workers test pool. The real entry is TanStack Start's server entry.
// It exports the ClientApp entrypoint the company-web fixture binds to.
import { ClientApp as HostClientApp } from "../src/server/http/bound.ts";
import { boundTestEnv } from "./bound-env.ts";

/**
 * cos-app's ClientApp entrypoint (stage 24), which the company-web fixture Worker binds to: the
 * real class, given the tests' env (customer sign-in on, codes kept for the tests).
 */
export class ClientApp extends HostClientApp {
  constructor(ctx: ExecutionContext, env: Env) {
    super(ctx, boundTestEnv(env) as unknown as Env);
  }
}

export default {
  fetch: () => new Response("test worker"),
} satisfies ExportedHandler<Env>;
