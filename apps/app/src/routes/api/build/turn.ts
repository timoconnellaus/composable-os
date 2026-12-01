// POST /api/build/turn (stage 87, ADR 1090): a message to the business's builder; the reply
// streams back as server-sent events, or it waits for the running turn (202).

import { createFileRoute } from "@tanstack/react-router";
import { handleBuildTurn } from "../../../server/build/http.ts";
import { requestEnv } from "../../../server/request-env.ts";

export const Route = createFileRoute("/api/build/turn")({
  server: {
    handlers: {
      POST: ({ request, context }) =>
        handleBuildTurn(request, requestEnv(), context.principal ?? null),
    },
  },
});
