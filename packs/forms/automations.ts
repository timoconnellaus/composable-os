// The Forms automations. The notice of each new submission is the host's own (the door tells the
// form's chosen person, else the admins, ADR 0720); this one adds the low-rating notice: a first
// rating at or under the form's "tell at a rating of" tells the answers' owner (assignment rules),
// or the admins when they have none.
import { type AutomationContext, type AutomationEvent, defineAutomation } from "@composable-os/sdk";
import { FORM } from "./tools.ts";

const num = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

export const lowRating = defineAutomation({
  label: "Tell of a low rating",
  description:
    "When answers arrive with a rating at or under the form's 'tell at a rating of', tells the " +
    "answers' owner, or the admins when they have none. Answers kept as spam tell nobody.",
  trigger: { type: "record", object: "forms.submission", on: ["created"] },
  conditions: {
    and: [
      { field: "rating", op: "is_not_null" },
      { field: "status", op: "neq", value: "spam" },
    ],
  },
  steps: [
    {
      name: "tell",
      label: "Tell the owner, or the admins",
      reads: [FORM],
      notifies: [
        { to: { field: "owner" }, message: "A low rating: {record}" },
        { to: "admins", message: "A low rating: {record}" },
      ],
    },
  ],
  async run(event, step, ctx) {
    const submission = event.record;
    if (!submission) return { skipped: "no submission" };
    const rating = num(submission.data?.rating);
    const formId = submission.data?.form;
    if (rating === null || typeof formId !== "string") return { skipped: "no rating" };
    return step.do("tell", async () => {
      const form = await ctx.ops.call<{ values: Record<string, unknown> }>("record.get", {
        object: FORM,
        id: formId,
      });
      const level = num(form.values.lowRating);
      if (level === null || rating > level) return { told: false };
      const owner = submission.data?.owner;
      await ctx.notify(typeof owner === "string" && owner ? { field: "owner" } : "admins", {
        title: "A low rating: {record}",
        body: `Rated ${rating}. Open the answers to see why.`,
        link: "record",
      });
      return { told: true };
    });
  },
});

/** Both ways an answer comes to be somebody's to deal with make the same task, once. */
const TASK_STEPS = [
  {
    name: "task",
    label: "Make the task",
    reads: [FORM, "task"],
    writes: [{ object: "task", action: "create", count: 1, titles: ["Answer: the form's title"] }],
  },
] as const;

async function makeAnswerTask(submission: AutomationEvent["record"], ctx: AutomationContext) {
  const formId = submission?.data?.form;
  if (!submission || typeof formId !== "string") return { made: false };
  const form = await ctx.ops.call<{ values: Record<string, unknown> }>("record.get", {
    object: FORM,
    id: formId,
  });
  if (form.values.makesTask !== true) return { made: false };
  // One marked as spam by mistake and put back has had its task already.
  const { items } = await ctx.ops.call<{ items: unknown[] }>("task.list", {
    filter: { field: "linkedRecordId", op: "eq", value: submission.id },
    limit: 1,
  });
  if (items.length) return { made: false };
  const { person } = submission.data ?? {};
  const told = form.values.notify;
  // The title names the form and nothing that was answered: a task is read by more people than
  // the answers are.
  await ctx.ops.call("task.create", {
    title: `Answer: ${String(form.values.title ?? "a form")}`,
    assigneeId: typeof told === "string" && told ? told : null,
    links: [
      { object: "forms.submission", id: submission.id },
      ...(typeof person === "string" && person ? [{ object: "person", id: person }] : []),
    ],
  });
  return { made: true };
}

export const answerTask = defineAutomation({
  label: "Make a task of an answer",
  description:
    "When answers arrive to a form set to make a task of each, makes one for whoever is told of its " +
    "answers, so it stays on their list until they mark it done. Answers kept as spam make none.",
  trigger: { type: "record", object: "forms.submission", on: ["created"] },
  conditions: { field: "status", op: "neq", value: "spam" },
  steps: TASK_STEPS,
  run: (event, step, ctx) => step.do("task", () => makeAnswerTask(event.record, ctx)),
});

export const notSpamTask = defineAutomation({
  label: "Make a task of an answer that isn't spam",
  description:
    "When a person says answers kept as spam aren't spam, makes the task their form asks for, unless " +
    "they have one.",
  trigger: {
    type: "fieldChanged",
    object: "forms.submission",
    field: "status",
    from: "spam",
    to: "new",
  },
  steps: TASK_STEPS,
  run: (event, step, ctx) => step.do("task", () => makeAnswerTask(event.record, ctx)),
});

/**
 * The email-send connection the host sends receipts from: a person binds it to the automation,
 * which is their consent to the pack's mail going out from that address (ADR 0590).
 */
const MAIL = {
  id: "mail",
  gatekeeper: "email-send",
  purpose: "Email a receipt to whoever sent answers",
} as const;

export const receipt = defineAutomation({
  label: "Send a receipt",
  description:
    "When answers arrive to a form whose receipt is on, emails whoever sent them a short " +
    "receipt naming the form. The host decides who it goes to and refuses it for answers kept " +
    "as spam, entered by staff or sent anonymously, and after three to one address in a day. " +
    "Routine email: Receipts.",
  trigger: { type: "record", object: "forms.submission", on: ["created"] },
  conditions: {
    and: [
      { field: "status", op: "eq", value: "new" },
      { field: "person", op: "is_not_null" },
    ],
  },
  connections: [MAIL],
  steps: [
    { name: "check", label: "Check the form's receipt is on", reads: [FORM] },
    { name: "send", label: "Email the receipt" },
  ],
  async run(event, step, ctx) {
    const submission = event.record;
    const formId = submission?.data?.form;
    if (!submission || typeof formId !== "string") return { skipped: "no submission" };
    const on = await step.do("check", async () => {
      const form = await ctx.ops.call<{ values: Record<string, unknown> }>("record.get", {
        object: FORM,
        id: formId,
      });
      return form.values.receipt !== false && form.values.anonymous !== true;
    });
    if (!on) return { sent: 0 };
    return step.do("send", () =>
      ctx.routineMail.send({ kind: "receipt", record: submission.id, message: "received" }),
    );
  },
});

export const formsAutomations = { lowRating, answerTask, notSpamTask, receipt };
