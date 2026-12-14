// Server functions behind sign-in: system status for the shell.

import { createServerFn } from "@tanstack/react-start";
import { getHealth } from "./health.ts";
import { requestEnv } from "./request-env.ts";

export const getSystemHealth = createServerFn({ method: "GET" }).handler(async () =>
  getHealth(requestEnv()),
);
