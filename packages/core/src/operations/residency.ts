// residency.get: the residency statement (ADR 1310 decision 10; stages 70 and 71). What the host
// stores stays in Sydney; the answer names every outside service that is on for this client, from
// its resolved roles and the keys the operator set. Admin-only and human-only, as Settings → AI.
import { z } from "zod";
import { resolveRoles } from "../ai/roles.ts";
import { defineOperation } from "../operation.ts";
import { videoHost } from "../records/stream.ts";
import { outsideServices, STORED_IN } from "../residency.ts";
import { loadAiSettings } from "../settings.ts";

/** A real video provider, not the fake one development and tests use. */
function videoOn(): boolean {
  const host = videoHost() as { fake?: unknown } | undefined;
  return Boolean(host && !host.fake);
}

export const residencyGet = defineOperation({
  name: "residency.get",
  description:
    "Where this business's data is (admins): everything the host stores is kept in Sydney, and " +
    "the outside services that are on are named, each with where it runs, what passes through " +
    "it and why it is on (a model role on Bedrock's US profile, a model provider whose key the " +
    "operator set, AssemblyAI for voice, the judge, Turnstile on public forms, Stream for " +
    "video). Read-only.",
  input: z.object({}),
  output: z.object({
    storedIn: z.string(),
    outside: z.array(
      z.object({
        service: z.string(),
        where: z.string(),
        carries: z.string(),
        because: z.string(),
      }),
    ),
  }),
  permission: "settings:manage",
  risk: "read",
  actors: ["human"],
  mcp: { expose: false },
  async handler(_input, ctx) {
    const roles = ctx.models?.roles
      ? await ctx.models.roles()
      : resolveRoles({ admin: (await loadAiSettings(ctx.db)).roles });
    return {
      storedIn: STORED_IN,
      outside: outsideServices({ roles, aiEnv: ctx.aiEnv ?? {}, video: videoOn() }),
    };
  },
});

export const residencyOperations = [residencyGet] as const;
