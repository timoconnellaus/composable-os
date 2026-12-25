// Equipment's automations (stage 59). Step 5: a member's report tells the staff at once (decision
// 3): the item's keeper, or the admins when it has none, with the item's location by its name. A
// member's report takes nothing out of use; a person on the staff reads it and decides. The notices for overdue maintenance, warranties
// and renewals are step 6's, below; a staff report's notice and the Task per maintenance are still to come.
import { defineAutomation, type ExtensionContext } from "@composable-os/sdk";
import { FAULT, ITEM, MAINTENANCE } from "./tools.ts";

/** A location's name, from the Location field's options; its value when the option is gone. */
async function locationName(ctx: ExtensionContext, value: unknown): Promise<string | null> {
  if (typeof value !== "string" || !value) return null;
  const { items } = await ctx.ops.call<{
    items: { field: string; options: { value: string; label: string }[] }[];
  }>("fieldOptions.list", { object: ITEM });
  const options = items.find((f) => f.field === "location")?.options ?? [];
  return options.find((o) => o.value === value)?.label ?? value;
}

const SEVERITY_WORDS: Record<string, string> = {
  safety_risk: "Safety risk",
  not_working: "Not working",
  worn: "Worn or cosmetic",
};

export const memberReport = defineAutomation({
  label: "Tell of a {term:customer}'s report",
  description:
    "When a signed-in {term:customer} reports a fault, tells the item's keeper, or the admins when it has " +
    "none, at once. A safety risk says so first. Nothing is taken out of service: a person " +
    "decides.",
  trigger: { type: "record", object: FAULT, on: ["created"] },
  conditions: { field: "reporter", op: "is_not_null" },
  steps: [
    {
      name: "tell",
      label: "Tell the keeper, or the admins",
      reads: [ITEM],
      calls: ["fieldOptions.list"],
      notifies: [{ to: "admins", message: "A {term:customer} reported a fault: {record}" }],
    },
  ],
  async run(event, step, ctx) {
    const fault = event.record;
    const itemId = fault?.data?.item;
    if (!fault || typeof itemId !== "string") return { skipped: "no fault" };
    return step.do("tell", async () => {
      const item = await ctx.ops.call<{ values: Record<string, unknown> }>("record.get", {
        object: ITEM,
        id: itemId,
      });
      const keeper = item.values.keeper;
      const severity = String(fault.data?.severity ?? "");
      const words = SEVERITY_WORDS[severity] ?? "A fault";
      const name = typeof item.values.name === "string" ? item.values.name : "an item";
      const location = await locationName(ctx, item.values.location);
      await ctx.notify(typeof keeper === "string" && keeper ? { userId: keeper } : "admins", {
        title:
          severity === "safety_risk"
            ? `Safety risk reported by a {term:customer}: ${name}`
            : `A {term:customer} reported a fault: ${name}`,
        body: `${words}${location ? `, ${location}` : ""}: ${String(fault.data?.description ?? "")}`.slice(
          0,
          1000,
        ),
        link: "record",
      });
      return { told: true };
    });
  },
});

// Step 6's notices (decided times: overdue a day after it was due by; warranties and renewals 30
// days ahead). Each tells people in the app; nothing is moved, closed or sent to a member.

export const maintenanceOverdue = defineAutomation({
  label: "Tell of overdue maintenance",
  description:
    "A day after a maintenance was due by, when it is still due, tells whoever does it and the " +
    "admins.",
  trigger: { type: "dateRelative", object: MAINTENANCE, field: "dueBy", minutesAfter: 1440 },
  conditions: { field: "state", op: "eq", value: "due" },
  steps: [
    {
      name: "tell",
      label: "Tell its person and the admins",
      notifies: [
        { to: { field: "assignee" }, message: "Overdue: {record}" },
        { to: "admins", message: "Overdue: {record}" },
      ],
    },
  ],
  async run(event, step, ctx) {
    const assigned = typeof event.record?.data?.assignee === "string";
    return step.do("tell", async () => {
      const notice = {
        title: "Overdue: {record}",
        body: "It was due by yesterday and is not finished. Finish it, or a manager closes it.",
        link: "record" as const,
      };
      if (assigned) await ctx.notify({ field: "assignee" }, notice);
      await ctx.notify("admins", notice);
      return { told: true };
    });
  },
});

export const warrantyEnding = defineAutomation({
  label: "Tell of a warranty ending",
  description: "30 days before an item's warranty ends, tells the admins. Not for a retired item.",
  trigger: { type: "dateRelative", object: ITEM, field: "warrantyUntil", offsetDays: -30 },
  conditions: { field: "state", op: "neq", value: "retired" },
  steps: [
    {
      name: "tell",
      label: "Tell the admins",
      notifies: [{ to: "admins", message: "Warranty ends in 30 days: {record}" }],
    },
  ],
  async run(_event, step, ctx) {
    return step.do("tell", async () => {
      await ctx.notify("admins", {
        title: "Warranty ends in 30 days: {record}",
        body: "Report anything wrong with it to the supplier before then.",
        link: "record",
      });
      return { told: true };
    });
  },
});

export const renewalDue = defineAutomation({
  label: "Tell of a renewal due",
  description:
    "30 days before an item's renewal date (a van's registration), tells its keeper, or the " +
    "admins when it has none. Not for a retired item.",
  trigger: { type: "dateRelative", object: ITEM, field: "renewalDue", offsetDays: -30 },
  conditions: { field: "state", op: "neq", value: "retired" },
  steps: [
    {
      name: "tell",
      label: "Tell the keeper, or the admins",
      notifies: [
        { to: { field: "keeper" }, message: "Renewal due in 30 days: {record}" },
        { to: "admins", message: "Renewal due in 30 days: {record}" },
      ],
    },
  ],
  async run(event, step, ctx) {
    const keeper = event.record?.data?.keeper;
    return step.do("tell", async () => {
      await ctx.notify(typeof keeper === "string" && keeper ? { field: "keeper" } : "admins", {
        title: "Renewal due in 30 days: {record}",
        body: "Renew it before the date on its page.",
        link: "record",
      });
      return { told: true };
    });
  },
});

export const equipmentAutomations = {
  memberReport,
  maintenanceOverdue,
  warrantyEnding,
  renewalDue,
};
