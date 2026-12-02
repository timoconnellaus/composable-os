// build.usage (stage 87 step 7, ADR 1090): the builder's model use this month against the
// business's allowance, for Build's menu. Read only. The allowance is the operator's (a registry
// setting over the host definition's default) and no operation writes it: a business cannot raise
// it (build/monthly-limit.ts).
import { z } from "zod";
import { parseRoleLayer, type ResolvedRole, resolveRoles } from "../ai/roles.ts";
import { buildMonthlyLimit, readBuildUsage } from "../build/monthly-limit.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { loadAiSettings } from "../settings.ts";

/** The `build` role as the deployment runs it: the model runner's, else the layers resolved. */
export async function buildRoleOf(
  ctx: Pick<HandlerContext, "models" | "aiEnv" | "db">,
): Promise<ResolvedRole> {
  if (ctx.models?.roles) return (await ctx.models.roles()).build;
  const admin = (await loadAiSettings(ctx.db)).roles;
  return resolveRoles({ deploy: parseRoleLayer(ctx.aiEnv?.AI_MODEL_ROLES), admin }).build;
}

export const buildUsageOutput = z.object({
  month: z.string().describe("The calendar month counted, YYYY-MM (UTC)"),
  usedUsd: z
    .number()
    .describe("What the builder's model use cost this month, in US dollars, at peak rates"),
  limitUsd: z
    .number()
    .nullable()
    .describe("This month's allowance in US dollars, set by the operator; null: no limit"),
  leftUsd: z.number().nullable().describe("What is left of the allowance; null: no limit"),
  share: z.number().nullable().describe("Used over allowance (1 or more at the limit)"),
  state: z
    .enum(["open", "nearly", "reached"])
    .describe("nearly: 80% or more used; reached: the builder takes no turn until startsAgainOn"),
  startsAgainOn: z.string().describe("The first day of next month (UTC), YYYY-MM-DD"),
  source: z
    .enum(["operator", "host", "none"])
    .describe("Where the allowance comes from: the operator's setting, the host's default, none"),
});

export const buildUsage = defineOperation({
  name: "build.usage",
  description:
    "The builder's model use this month and the business's monthly allowance (admins): what it " +
    "has cost in US dollars, the limit, what is left, and when it starts again. At the limit the " +
    "builder takes no turn until the month turns; the draft, the preview, Undo, Publish and " +
    "History keep working. The allowance is set by the operator, never by the business. Read-only.",
  input: z.object({}),
  output: buildUsageOutput,
  permission: "extensions:manage",
  risk: "read",
  actors: ["human", "assistant"],
  async handler(_input, ctx) {
    const role = await buildRoleOf(ctx);
    return readBuildUsage(ctx.db, role, buildMonthlyLimit(ctx.aiEnv), new Date(ctx.now));
  },
});

export const buildUsageOperations = [buildUsage] as const;
