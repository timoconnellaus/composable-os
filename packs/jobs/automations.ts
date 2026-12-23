// Jobs' automations (stage 104 step 18, ADR 1850). A customer accepting a job's quote is the host's
// to record: it marks the job accepted and approves the quoted lines as they accept (`quoted`).
// What that means for the job's stage is the business's own pipeline, so it is done here, after.
import { defineAutomation, type ExtensionContext, OpsCallError } from "@composable-os/sdk";
import { type HostRecord, JOB, num, STAGE, text } from "./tools.ts";

/**
 * Whether the host refused the move because the office moved the job a moment before, or because
 * the stage needs something else first (its site). Any other refusal is a fault, and fails the run.
 */
function leftToOffice(error: unknown): error is OpsCallError {
  if (!(error instanceof OpsCallError)) return false;
  const { rule, reason } = (error.details ?? {}) as { rule?: unknown; reason?: unknown };
  return (
    rule === "stage_required_fields" || reason === "not_in_position" || reason === "moved_meanwhile"
  );
}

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
  const at = text(job.values.stage);
  const now = page.items.find((s) => s.id === at);
  // In a stage since put in the Trash: how far along it is cannot be told, so the office moves it.
  if (at && !now) return null;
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
      const from = text(job.values.stage);
      try {
        await ctx.ops.call("record.update", {
          object: JOB,
          id,
          values: { stage },
          ...(from ? { from } : {}),
        });
      } catch (error) {
        // The job is accepted all the same, and the move is the office's.
        if (leftToOffice(error)) return { moved: false, reason: error.message };
        throw error;
      }
      return { moved: true };
    });
  },
});

export const jobAutomations = { quoteAccepted };
