// GET /api/build/chat/stream?after=N (stage 87): resume the builder's running turn's events.

import { createFileRoute } from "@tanstack/react-router";
import { handleBuildStream } from "../../../server/build/http.ts";
import { requestEnv } from "../../../server/request-env.ts";

export const Route = createFileRoute("/api/build/chat/stream")({
  server: {
    handlers: {
      GET: ({ request, context }) =>
        handleBuildStream(
          requestEnv(),
          context.principal ?? null,
          Number.parseInt(new URL(request.url).searchParams.get("after") ?? "0", 10),
        ),
    },
  },
});
