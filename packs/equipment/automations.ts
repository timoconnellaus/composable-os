// Equipment's automations (stage 59). Step 5: a member's report tells the staff at once (decision
// 3): the item's keeper, or the admins when it has none, with the item's location by its name. A
// member's report takes nothing out of use; a person on the staff reads it and decides. The notices for staff reports, overdue maintenance
// and warranties are step 6's.
import { defineAutomation, type ExtensionContext } from "@composable-os/sdk";
import { FAULT, ITEM } from "./tools.ts";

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
  label: "Tell of a member's report",
  description:
    "When a signed-in member reports a fault, tells the item's keeper, or the admins when it has " +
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
      notifies: [{ to: "admins", message: "A member reported a fault: {record}" }],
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
            ? `Safety risk reported by a member: ${name}`
            : `A member reported a fault: ${name}`,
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

export const equipmentAutomations = { memberReport };
