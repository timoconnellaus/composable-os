// Server functions behind sign-in: system status for the shell and the stage 0 smoke test.

import { ForbiddenError, resolveActingUser } from "@composable-os/core";
import { createCrmDb } from "@composable-os/db";
import { createServerFn } from "@tanstack/react-start";
import { getHealth } from "./health.ts";
import { requestEnv } from "./request-env.ts";
import { runner } from "./runner.ts";

export const getSystemHealth = createServerFn({ method: "GET" }).handler(async () =>
  getHealth(requestEnv()),
);

/**
 * Starts cos-runner's hello-world Workflow through the RUNNER service binding: an admin's only
 * (stage 47 review), since it starts work on the runner.
 */
export const startHelloWorkflow = createServerFn({ method: "POST" })
  .validator((input: { name: string }) => ({ name: String(input.name).slice(0, 100) }))
  .handler(async ({ data, context }) => {
    const principal = context.principal;
    const user = principal
      ? await resolveActingUser(createCrmDb(requestEnv().DB), principal)
      : null;
    if (user?.role !== "admin") throw new ForbiddenError("Only an admin starts the hello workflow");
    // A plain copy of the RPC result: the stub's own `Disposable` is not serializable (it shows in
    // the types once a module that imports `pg`, and so Node's types, is in the program).
    const { id } = await runner(requestEnv()).startHelloWorkflow(data.name);
    return { id };
  });

export const getHelloWorkflowStatus = createServerFn({ method: "GET" })
  .validator((input: { id: string }) => ({ id: String(input.id) }))
  .handler(async ({ data }) => {
    const { id, status, output, error } = await runner(requestEnv()).helloWorkflowStatus(data.id);
    return { id, status, output, error };
  });
