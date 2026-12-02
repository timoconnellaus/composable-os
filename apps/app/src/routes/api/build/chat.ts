// GET /api/build/chat (stage 87, ADR 1090): the business's builder chat, its running turn and the
// messages waiting for it. The Build page reads it on open and while another admin is building.

import { createFileRoute } from "@tanstack/react-router";
import { handleBuildChat } from "../../../server/build/http.ts";
import { requestEnv } from "../../../server/request-env.ts";

export const Route = createFileRoute("/api/build/chat")({
  server: {
    handlers: {
      GET: ({ context }) => handleBuildChat(requestEnv(), context.principal ?? null),
    },
  },
});
