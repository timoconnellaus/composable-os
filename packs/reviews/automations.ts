// The Reviews pack's automations (stage 54, step 4, first part).
//
// - askAfterClasses: the gym's moment (decision 1), only with Bookings (`onlyWith`, ADR 0812).
// - askByHand: staff ask a Person, or a selection from a list.
// - unhappyAnswer: tells the admins and makes a follow-up task; neither carries any words.
// - reviewsWaiting: a daily count of reviews waiting for a person to approve them.
//
// Sending the ask, its reminder and its expiry come with the ask's email, which needs a personal
// link the host does not yet make for a review (docs/overview.md, "What is built").
import { defineAutomation } from "@composable-os/sdk";
import { ASK, makeAsk, REVIEW, settings } from "./tools.ts";

const BOOKING = "bookings.booking";
const CLASS_TYPE = "bookings.classtype";

interface HostRecord {
  id: string;
  values: Record<string, unknown>;
}

const num = (value: unknown) => (typeof value === "number" ? value : null);

export const askAfterClasses = defineAutomation({
  label: "Ask after a number of classes",
  description:
    "When a {term:customer} is marked as attended for the class that brings them to the number in " +
    "Settings (the 10th unless changed; 0 turns it off), asks them for a review about that " +
    "class type. A child is never asked, and nobody is asked twice within the cool-down.",
  onlyWith: ["bookings"],
  trigger: { type: "fieldChanged", object: BOOKING, field: "state", to: "attended" },
  steps: [
    {
      name: "count",
      label: "Count the classes they have attended",
      reads: [BOOKING],
      calls: ["extensionSettings.list"],
    },
    { name: "isTheNumber", kind: "condition", label: "Is this the class that counts?" },
    {
      name: "ask",
      label: "Ask them for a review",
      reads: ["person", ASK, CLASS_TYPE],
      calls: ["agreement.person", "extensionSettings.list"],
      writes: [{ object: ASK, action: "create", count: 1 }],
    },
  ],
  async run(event, step, ctx) {
    const personId = event.record?.data?.person;
    const classTypeId = event.record?.data?.classType;
    if (typeof personId !== "string") return { skipped: "no person" };
    const counted = await step.do("count", async () => {
      const after = num((await settings(ctx)).askAfterClasses) ?? 10;
      if (after <= 0) return { after, attended: 0 };
      const { items } = await ctx.ops.call<{ items: HostRecord[] }>("record.list", {
        object: BOOKING,
        filter: {
          and: [
            { field: "person", op: "eq", value: personId },
            { field: "state", op: "eq", value: "attended" },
          ],
        },
        // One past the number is enough to know it was passed.
        limit: after + 1,
      });
      return { after, attended: items.length };
    });
    // Exactly the Nth: the eleventh class asks nobody.
    if (counted.after <= 0 || counted.attended !== counted.after) return { asked: false };
    return step.do("ask", async () => {
      let about: string | null = null;
      if (typeof classTypeId === "string") {
        const type = await ctx.ops.call<HostRecord>("record.get", {
          object: CLASS_TYPE,
          id: classTypeId,
        });
        about = typeof type.values.name === "string" ? type.values.name : null;
      }
      const result = await makeAsk(ctx, { personId, moment: "classes", about });
      return "askId" in result ? { asked: true } : { asked: false, why: result.refused };
    });
  },
});

export const askByHand = defineAutomation({
  label: "Ask for a review",
  description:
    "Asks the Person, or each Person selected on a list, for a review. A child is never " +
    "asked, and nobody with an ask they have not answered, or asked within the cool-down.",
  trigger: { type: "manual", object: "person", label: "Ask for a review", bulk: true },
  steps: [
    {
      name: "ask",
      label: "Ask them for a review",
      reads: ["person", ASK],
      calls: ["agreement.person", "extensionSettings.list"],
      writes: [{ object: ASK, action: "create", count: 1 }],
    },
  ],
  async run(event, step, ctx) {
    const personId = event.record?.id;
    if (!personId) return { skipped: "no person" };
    return step.do("ask", async () => {
      const result = await makeAsk(ctx, { personId, moment: "by_hand" });
      return "askId" in result ? { asked: true } : { asked: false, why: result.refused };
    });
  },
});

export const unhappyAnswer = defineAutomation({
  label: "Follow up an unhappy review",
  description:
    "When a review comes in at or below the rating in Settings (3 stars unless changed), tells " +
    "the admins and makes a task to follow it up, linked to the Person. Neither says what the " +
    "review or the private feedback said.",
  trigger: { type: "record", object: REVIEW, on: ["created"] },
  steps: [
    { name: "isUnhappy", kind: "condition", label: "Is the rating low?" },
    {
      name: "followUp",
      label: "Tell the admins and make a follow-up task",
      calls: ["extensionSettings.list"],
      writes: [{ object: "task", action: "create", count: 1, titles: ["Follow up a review"] }],
      notifies: [{ to: "admins", message: "A review needs a follow-up" }],
    },
  ],
  async run(event, step, ctx) {
    const rating = num(event.record?.data?.rating);
    const personId = event.record?.data?.person;
    if (rating === null) return { skipped: "no rating" };
    return step.do("followUp", async () => {
      const threshold = num((await settings(ctx)).unhappyAtOrBelow) ?? 3;
      if (rating > threshold) return { followedUp: false };
      await ctx.ops.call("task.create", {
        title: "Follow up a review",
        assigneeId: null,
        ...(typeof personId === "string" ? { links: [{ object: "person", id: personId }] } : {}),
      });
      await ctx.notify("admins", {
        title: "A review needs a follow-up",
        body: "Someone left a low rating. A task to follow it up is in Tasks.",
        link: "record",
      });
      return { followedUp: true };
    });
  },
});

export const reviewsWaiting = defineAutomation({
  label: "Tell of reviews waiting to be approved",
  description:
    "Every morning, tells the admins how many reviews their authors agreed to show are waiting " +
    "for a person to approve them. Says nothing when none are.",
  trigger: { type: "schedule", cron: "0 8 * * *" },
  steps: [
    {
      name: "count",
      label: "Count the reviews waiting",
      reads: [REVIEW],
      notifies: [{ to: "admins", message: "Reviews are waiting to be approved" }],
    },
  ],
  async run(_event, step, ctx) {
    return step.do("count", async () => {
      const { items } = await ctx.ops.call<{ items: HostRecord[] }>("record.list", {
        object: REVIEW,
        filter: {
          and: [
            { field: "state", op: "eq", value: "consented" },
            { field: "publishState", op: "in", value: ["draft", "unpublished"] },
          ],
        },
        limit: 100,
      });
      if (!items.length) return { waiting: 0 };
      const many = items.length === 100 ? "100 or more reviews are" : null;
      const words = many ?? (items.length === 1 ? "1 review is" : `${items.length} reviews are`);
      await ctx.notify("admins", {
        title: "Reviews are waiting to be approved",
        body: `${words} waiting for a person to approve. Nothing is shown until then.`,
      });
      return { waiting: items.length };
    });
  },
});

export const reviewsAutomations = { askAfterClasses, askByHand, unhappyAnswer, reviewsWaiting };
