// POST /api/build/chat/stop (stage 87): stop the builder's running turn.

import { createFileRoute } from "@tanstack/react-router";
import { handleBuildStop } from "../../../server/build/http.ts";
import { requestEnv } from "../../../server/request-env.ts";

export const Route = createFileRoute("/api/build/chat/stop")({
  server: {
    handlers: {
      POST: ({ request, context }) =>
        handleBuildStop(request, requestEnv(), context.principal ?? null),
    },
  },
});
