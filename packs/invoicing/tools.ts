// The Invoicing tools (stage 35 step 10). They become operations x.invoicing.<tool>, run in the
// sandbox, and reach the host only through ctx.ops. Neither holds a rule: which invoices exist,
// their numbers, states, tax, what is paid and what is owed are the host's (`invoice.list`,
// `invoice.get`, `invoice.settings.get`), read with the rights of the staff account the host
// verified as the caller. A tool only gathers what one screen shows: the invoices of one tab with
// whom each bills, and one invoice as its sheet prints it.
//
// The writes are not tools. Issuing, sending and recording a payment are the host's operations
// (`invoice.issue`, `invoice.send`, `invoice.recordPayment`), called by the screen through the
// typed client as the person at it: a recorded payment is a person's own act that the host
// refuses to an extension (ADR 0733).
import { defineTool, z } from "@composable-os/sdk";

/** The three tabs of the Invoices screen, and the host's states each holds. */
export const TABS = ["toSend", "unpaid", "paid"] as const;
export type Tab = (typeof TABS)[number];
const STATES: Record<Tab, readonly string[]> = {
  toSend: ["draft"],
  unpaid: ["issued", "sent", "part_paid"],
  paid: ["paid"],
};
// Unpaid: the oldest due date first, so what is overdue leads. The others: newest first.
const SORTS: Record<Tab, { field: string; direction: "asc" | "desc" }> = {
  toSend: { field: "createdAt", direction: "desc" },
  unpaid: { field: "dueOn", direction: "asc" },
  paid: { field: "updatedAt", direction: "desc" },
};

const state = z.enum(["draft", "issued", "sent", "part_paid", "paid", "credited", "void"]);
const kind = z.enum(["standard", "deposit", "final"]);

const row = z.object({
  id: z.string(),
  number: z.string().nullable().describe("Null on a draft: it is numbered when issued"),
  state,
  kind,
  billTo: z.string().describe("The organisation billed, else the person; empty if neither reads"),
  currency: z.string(),
  total: z.number().describe("In the currency's minor unit"),
  issuedOn: z.string().nullable(),
  dueOn: z.string().nullable(),
  createdAt: z.string(),
});

interface ListItem {
  id: string;
  number: string | null;
  state: string;
  kind?: string;
  currency: string;
  personId: string | null;
  organisationId: string | null;
  total: number;
  createdAt: string;
  issuedOn?: string | null;
  dueOn?: string | null;
}

interface Named {
  items: { id: string; displayName?: string | null; name?: string | null }[];
}

type Call = <T>(operation: string, input: unknown) => Promise<T>;

/** The names of these people and organisations, by id: one read of each, never one per row. */
async function namesOf(
  call: Call,
  personIds: readonly (string | null)[],
  organisationIds: readonly (string | null)[],
): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  const ids = (list: readonly (string | null)[]) =>
    [...new Set(list.filter((id): id is string => !!id))].slice(0, 100);
  const people = ids(personIds);
  const organisations = ids(organisationIds);
  const [persons, orgs] = await Promise.all([
    people.length
      ? call<Named>("person.list", {
          filter: { field: "id", op: "in", value: people },
          fields: ["id", "displayName"],
          limit: 100,
        })
      : null,
    organisations.length
      ? call<Named>("organisation.list", {
          filter: { field: "id", op: "in", value: organisations },
          fields: ["id", "name"],
          limit: 100,
        })
      : null,
  ]);
  for (const p of persons?.items ?? []) if (p.displayName) names.set(p.id, p.displayName);
  for (const o of orgs?.items ?? []) if (o.name) names.set(o.id, o.name);
  return names;
}

export const invoices = defineTool({
  description:
    "The invoices of one tab of the Invoices screen, a page at a time: toSend (drafts, newest " +
    "first), unpaid (issued, sent or part paid, the oldest due date first) or paid (the latest " +
    "first). Each has its number (none on a draft), state, kind, whom it bills, its total in the " +
    "currency's minor unit, and its issue and due dates. Read-only.",
  input: z.object({
    tab: z.enum(TABS),
    cursor: z.string().max(1000).optional().describe("nextCursor of the page before"),
  }),
  output: z.object({ items: z.array(row), nextCursor: z.string().nullable() }),
  risk: "read",
  handler: async (input, ctx) => {
    const call: Call = (operation, body) => ctx.ops.call(operation, body);
    const page = await call<{ items: ListItem[]; nextCursor: string | null }>("invoice.list", {
      filter: { field: "state", op: "in", value: STATES[input.tab] },
      sort: SORTS[input.tab],
      limit: 50,
      ...(input.cursor ? { cursor: input.cursor } : {}),
    });
    const names = await namesOf(
      call,
      page.items.map((i) => i.personId),
      page.items.map((i) => i.organisationId),
    );
    return {
      items: page.items.map((i) => ({
        id: i.id,
        number: i.number,
        state: i.state,
        kind: i.kind ?? "standard",
        billTo:
          (i.organisationId && names.get(i.organisationId)) ||
          (i.personId && names.get(i.personId)) ||
          "",
        currency: i.currency,
        total: i.total,
        issuedOn: i.issuedOn ?? null,
        dueOn: i.dueOn ?? null,
        createdAt: i.createdAt,
      })),
      nextCursor: page.nextCursor,
    } as never;
  },
});

interface Invoice {
  id: string;
  version: number;
  state: string;
  kind: string;
  number: string | null;
  currency: string;
  taxMode: "exclusive" | "inclusive";
  billTo: {
    personId: string | null;
    organisationId: string | null;
    printed: {
      name: string | null;
      address: string | null;
      taxNumber: string | null;
      email: string | null;
    } | null;
  };
  siteAddress: string | null;
  title: string | null;
  notes: string | null;
  lines: {
    id: string;
    description: string;
    quantity: number;
    unit: string | null;
    unitPrice: number;
    net: number;
    total: number;
    source: string;
  }[];
  netTotal: number;
  taxTotal: number;
  total: number;
  taxByRate: { label: string; tax: number }[];
  issuedOn: string | null;
  dueOn: string | null;
  allowPartPayments: boolean;
  createdAt: string;
  money?: { paid: number; credited: number; balance: number } | null;
}

interface Settings {
  business: {
    legalName: string | null;
    addressLines: string[];
    taxNumber: string | null;
    taxNumberLabel: string | null;
  };
  bank: { label: string; value: string }[];
}

export const invoice = defineTool({
  description:
    "One invoice as its sheet prints it: the business's name and details, whom it bills (as " +
    "printed once issued, else the person's or organisation's name), its lines, the tax by " +
    "rate, its total, and once issued what is paid and what is owed. With the version to pass " +
    "back when issuing it, sending it or recording a payment. Amounts are in the currency's " +
    "minor unit. Read-only.",
  input: z.object({ id: z.string().min(1).max(64) }),
  output: z.object({
    id: z.string(),
    version: z.number().describe("Pass it back with a write"),
    state,
    kind,
    number: z.string().nullable(),
    currency: z.string(),
    from: z.object({
      name: z.string().nullable(),
      lines: z.array(z.string()).describe("Its tax number, then its address"),
    }),
    billTo: z.object({
      name: z.string(),
      address: z.string().nullable(),
      taxNumber: z.string().nullable(),
      email: z.string().nullable().describe("Where it is emailed, once issued"),
    }),
    siteAddress: z.string().nullable(),
    title: z.string().nullable(),
    notes: z.string().nullable(),
    lines: z.array(
      z.object({
        id: z.string(),
        description: z.string(),
        quantity: z.number(),
        unit: z.string().nullable(),
        unitPrice: z.number(),
        amount: z.number().describe("As the document's amounts are typed: with or without tax"),
        deduction: z.boolean().describe("A deposit already paid, taken off a final invoice"),
      }),
    ),
    amountsIncludeTax: z.boolean(),
    netTotal: z.number(),
    tax: z.array(z.object({ label: z.string(), amount: z.number() })),
    total: z.number(),
    issuedOn: z.string().nullable(),
    dueOn: z.string().nullable(),
    createdAt: z.string(),
    allowPartPayments: z.boolean(),
    money: z
      .object({ paid: z.number(), credited: z.number(), balance: z.number() })
      .nullable()
      .describe("Once issued: what is paid, credited and still owed"),
    bank: z.array(z.object({ label: z.string(), value: z.string() })),
  }),
  risk: "read",
  handler: async (input, ctx) => {
    const call: Call = (operation, body) => ctx.ops.call(operation, body);
    const [doc, settings] = await Promise.all([
      call<Invoice>("invoice.get", { id: input.id }),
      call<Settings>("invoice.settings.get", {}),
    ]);
    const printed = doc.billTo.printed;
    // A draft has nothing printed yet: its bill-to is named from the records it points at.
    const names = printed?.name
      ? new Map<string, string>()
      : await namesOf(call, [doc.billTo.personId], [doc.billTo.organisationId]);
    const { business } = settings;
    const inclusive = doc.taxMode === "inclusive";
    return {
      id: doc.id,
      version: doc.version,
      state: doc.state,
      kind: doc.kind,
      number: doc.number,
      currency: doc.currency,
      from: {
        name: business.legalName,
        lines: [
          ...(business.taxNumber
            ? [`${business.taxNumberLabel ?? "Tax number"} ${business.taxNumber}`]
            : []),
          ...business.addressLines,
        ],
      },
      billTo: {
        name:
          printed?.name ||
          (doc.billTo.organisationId && names.get(doc.billTo.organisationId)) ||
          (doc.billTo.personId && names.get(doc.billTo.personId)) ||
          "",
        address: printed?.address ?? null,
        taxNumber: printed?.taxNumber ?? null,
        email: printed?.email ?? null,
      },
      siteAddress: doc.siteAddress,
      title: doc.title,
      notes: doc.notes,
      lines: doc.lines.map((l) => ({
        id: l.id,
        description: l.description,
        quantity: l.quantity,
        unit: l.unit,
        unitPrice: l.unitPrice,
        amount: inclusive ? l.total : l.net,
        deduction: l.source === "deduction",
      })),
      amountsIncludeTax: inclusive,
      netTotal: doc.netTotal,
      tax: doc.taxByRate.filter((r) => r.tax !== 0).map((r) => ({ label: r.label, amount: r.tax })),
      total: doc.total,
      issuedOn: doc.issuedOn,
      dueOn: doc.dueOn,
      createdAt: doc.createdAt,
      allowPartPayments: doc.allowPartPayments,
      money: doc.money
        ? { paid: doc.money.paid, credited: doc.money.credited, balance: doc.money.balance }
        : null,
      bank: settings.bank,
    } as never;
  },
});
