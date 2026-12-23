// Jobs' automations (stage 104 step 18, ADR 1850). A customer accepting a job's quote is the host's
// to record: it marks the job accepted and approves the quoted lines as they accept (`quoted`).
// What that means for the job's stage is the business's own pipeline, so it is done here, after.
import { defineAutomation, type ExtensionContext } from "@composable-os/sdk";
import { type HostRecord, JOB, num, STAGE, text } from "./tools.ts";

/** The next stage of an open job's pipeline that a job enters only once it is accepted. */
async function acceptedStage(ctx: ExtensionContext, job: HostRecord): Promise<string | null> {
  const pipeline = text(job.values.pipeline);
  if (!pipeline || text(job.values.status) !== "open") return null;
  const page = await ctx.ops.call<{ items: HostRecord[] }>("record.list", {
    object: STAGE,
    filter: { field: "pipeline", op: "eq", value: pipeline },
    sort: { field: "position", direction: "asc" },
    limit: 100,
  });
  const position = (stage: HostRecord) => num(stage.values.position) ?? 0;
  const now = page.items.find((s) => s.id === text(job.values.stage));
  const next = page.items
    .filter((s) => position(s) > (now ? position(now) : 0))
    .sort((a, b) => position(a) - position(b))
    .find(
      (s) =>
        Array.isArray(s.values.requiredFields) && s.values.requiredFields.includes("acceptedAt"),
    );
  return next && text(next.values.type) === "open" ? next.id : null;
}

export const quoteAccepted = defineAutomation({
  label: "Move a job on when its quote is accepted",
  description:
    "When a customer accepts a job's quote, moves the job to the next stage of its pipeline that " +
    "needs the job accepted. A job already past it, or no longer open, stays where it is.",
  trigger: { type: "fieldChanged", object: JOB, field: "acceptedAt", from: null },
  conditions: { field: "acceptedBy", op: "eq", value: "quote" },
  rails: { debounceSeconds: 0 },
  steps: [
    {
      name: "move",
      label: "Move the job to its Accepted stage",
      reads: [JOB, STAGE],
      writes: [{ object: JOB, action: "update" }],
    },
  ],
  async run(event, step, ctx) {
    const id = event.record?.id;
    if (!id) return { skipped: "no job" };
    return step.do("move", async () => {
      const job = await ctx.ops.call<HostRecord>("record.get", { object: JOB, id });
      const stage = await acceptedStage(ctx, job);
      if (!stage) return { moved: false };
      await ctx.ops.call("record.update", { object: JOB, id, values: { stage } });
      return { moved: true };
    });
  },
});

export const jobAutomations = { quoteAccepted };
