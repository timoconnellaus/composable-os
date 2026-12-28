// What the Shop tells people by itself (stage 185): something sold out is back, an order is ready to
// collect, something hired is late. Each is a routine message (routine-mail.ts): the host decides who
// gets it and on which channels.
import { type AutomationEvent, defineAutomation, type ExtensionContext } from "@composable-os/sdk";
import { LOAN } from "./hire.ts";
import { type HostRecord, text } from "./read.ts";
import { SHIPMENT } from "./tools.ts";

const MAIL = {
  id: "mail",
  gatekeeper: "email-send",
  purpose: "Tell {term:customers} about their orders and what they hired",
} as const;

const WANTED = "shop.wanted";

/** Sends one message about a record, while it is still in the state that caused it. */
async function tell(
  event: AutomationEvent,
  ctx: ExtensionContext,
  object: string,
  state: string,
  kind: string,
  valuesOf: (record: HostRecord) => Record<string, string> = () => ({}),
) {
  const id = event.record?.id;
  if (!id) return { sent: 0 };
  const record = await ctx.ops.call<HostRecord>("record.get", { object, id });
  if (record.values.state !== state) return { sent: 0 };
  const values = valuesOf(record);
  return { sent: (await ctx.routineMail.send({ kind, record: id, values })).sent };
}

export const toldBackInStock = defineAutomation({
  label: "Tell people it is back in stock",
  description:
    "When something sold out is back, tells each {term:customer} who asked. Routine message: Back in " +
    "stock.",
  trigger: { type: "fieldChanged", object: WANTED, field: "state", to: "told" },
  connections: [MAIL],
  steps: [{ name: "tell", label: "Tell the {term:customer}", reads: [WANTED] }],
  run: (event, step, ctx) => step.do("tell", () => tell(event, ctx, WANTED, "told", "backInStock")),
});

export const orderReady = defineAutomation({
  label: "Tell people their order is ready",
  description:
    "When staff mark an order ready to collect, tells whoever bought it. Routine message: Ready to " +
    "collect.",
  trigger: { type: "fieldChanged", object: SHIPMENT, field: "state", to: "ready" },
  connections: [MAIL],
  steps: [{ name: "tell", label: "Tell the buyer", reads: [SHIPMENT] }],
  run: (event, step, ctx) =>
    step.do("tell", async () => {
      const id = event.record?.id;
      const record = id
        ? await ctx.ops.call<HostRecord>("record.get", { object: SHIPMENT, id })
        : null;
      // A guest's order has nobody on file to tell: staff have their address on the order.
      if (!text(record?.values.buyer)) return { sent: 0 };
      return tell(event, ctx, SHIPMENT, "ready", "readyToCollect");
    }),
});

export const hireLate = defineAutomation({
  label: "Ask for something hired back",
  description:
    "When something hired is an hour late, asks whoever has it to bring it back. Once for each time " +
    "it is due. Routine message: Hire not given back.",
  trigger: { type: "fieldChanged", object: LOAN, field: "state", to: "late" },
  connections: [MAIL],
  steps: [
    { name: "tell", label: "Tell the {term:customer}", reads: [LOAN] },
    {
      name: "remember",
      label: "Remember they were told",
      writes: [{ object: LOAN, action: "update" }],
    },
  ],
  async run(event, step, ctx) {
    const id = event.record?.id;
    if (!id) return { sent: 0 };
    const sent = await step.do("tell", async () => {
      const { values } = await ctx.ops.call<HostRecord>("record.get", { object: LOAN, id });
      const [told, due] = [text(values.toldAt), text(values.due)];
      // Given back by mistake and undone: they were told already.
      if (told && due && Date.parse(told) >= Date.parse(due)) return 0;
      return (
        await tell(event, ctx, LOAN, "late", "hireLate", (r) => ({ when: String(r.values.due) }))
      ).sent;
    });
    if (sent) {
      await step.do("remember", async () => {
        const toldAt = new Date().toISOString();
        await ctx.ops.call("record.update", { object: LOAN, id, values: { toldAt } });
        return null;
      });
    }
    return { sent };
  },
});

export const shopAutomations = { toldBackInStock, orderReady, hireLate };
