// TanStack Start instance. The identity middleware runs for every request: page routes, server
// routes (/api/*) and server function calls. It resolves the Principal through the deploy-time
// identity adapter (ADR 0008) and puts it on the request context. Which server function a request
// names is known only in the function middleware (`serverFnAccessMiddleware`), so that is where a
// server function is judged by its file.

import type { Principal } from "@composable-os/auth";
import { ForbiddenError } from "@composable-os/core";
import { createCsrfMiddleware, createMiddleware, createStart } from "@tanstack/react-start";
import { authorize, refusesAnonymous, refusesFixedRole, unauthorized } from "./server/identity.ts";
import { requestEnv } from "./server/request-env.ts";

export const identityMiddleware = createMiddleware({ type: "request" }).server(
  async ({ request, next, handlerType }) => {
    // Not `serverFnMeta`: TanStack Start 1.169 never sets it in a request middleware.
    const result = await authorize(request, requestEnv(), { handlerType });
    if (!result.ok) return result.response;
    // `principal` is always set, null included: it overrides any context a caller sends.
    return next({ context: { principal: result.principal } });
  },
);

/** Server functions are same-origin RPC: reject cross-site calls before anything else runs. */
const csrfMiddleware = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === "serverFn",
});

/**
 * Every server function's own check, whether it is called over HTTP or in-process while a page
 * renders. Here, unlike the request middleware, the function's file is known
 * (`serverFnMeta.filename`). A caller with no Principal calls only the functions of `*.public.ts`
 * files and is refused any other with the 401 every unauthorized request gets. An account holding
 * a pack role calls only its session's and the operations' (which the pipeline holds to its role;
 * stage 47, ADR 0660).
 */
export const serverFnAccessMiddleware = createMiddleware({ type: "function" }).server(
  async ({ next, context, serverFnMeta }) => {
    const principal = (context as unknown as { principal?: Principal | null }).principal ?? null;
    const filename = serverFnMeta?.filename;
    // A Response thrown here is the call's HTTP answer (TanStack Start's server-functions handler).
    if (refusesAnonymous(principal, filename)) throw unauthorized();
    if (await refusesFixedRole(requestEnv(), principal, filename)) {
      throw new ForbiddenError("This account's role does not reach this");
    }
    return next();
  },
);

export const startInstance = createStart(() => ({
  requestMiddleware: [csrfMiddleware, identityMiddleware],
  functionMiddleware: [serverFnAccessMiddleware],
}));
