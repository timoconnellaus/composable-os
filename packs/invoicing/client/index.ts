// The Invoicing pack's headless entry (stage 35 step 10; ADR 0418): functions and hooks over the
// typed client, no markup. A client app imports it as `@composable-os/pack-invoicing/client` and
// hands it its client; the block renders what it returns.
//
// It holds no rules: an invoice's number, state, tax, what is paid and what is owed are the
// host's. A block shows the host's answer and its refusals, never works one out. The one thing
// worked out here is display: which unpaid invoices are past their due date today, to group them.
import {
  type ClientHolding,
  formatDay,
  formatMinor,
  type PackClient,
  packHooks,
  todayIn,
  type UseMutation,
  type UseQuery,
} from "@composable-os/client";
import type { z } from "@composable-os/sdk";
import type { invoice, invoices, Tab } from "../tools.ts";

export type { Tab };
export { todayIn };

type Io<T extends { input: z.ZodType; output: z.ZodType }> = {
  input: z.input<T["input"]>;
  output: z.output<T["output"]>;
};

/** How a payment taken another way was paid (the host's `invoice.recordPayment`, ADR 0733). */
export const PAID_BY = ["transfer", "cash", "cheque", "card_machine", "other"] as const;
export type PaidBy = (typeof PAID_BY)[number];

/** What happened to the email of an invoice just sent (the host's `invoice.send`). */
export interface SentEmail {
  status: "sent" | "waiting" | "not_sent";
  reason: string | null;
}

/** The operations this entry calls, as the generated client types them. */
export type InvoicingOperations = {
  "x.invoicing.invoices": { kind: "query" } & Io<typeof invoices>;
  "x.invoicing.invoice": { kind: "query" } & Io<typeof invoice>;
  // The host's own writes, called as the person at the screen. Each answers with the invoice;
  // the screen reads it again through its tool, so only what it uses of the answer is typed.
  "invoice.issue": {
    kind: "mutation";
    input: { id: string; version: number };
    output: { id: string; number: string | null };
  };
  // Stage 35 step 7: issues a draft, then emails it with its PDF. A host without it has no Send.
  "invoice.send": {
    kind: "mutation";
    input: { id: string; version: number };
    output: { id: string; number: string | null; email?: SentEmail };
  };
  "invoice.recordPayment": {
    kind: "mutation";
    input: {
      invoiceId: string;
      amount: number;
      kind: PaidBy;
      receivedOn: string;
      reference?: string;
      version: number;
    };
    output: { paymentId: string };
  };
};

type Name = keyof InvoicingOperations & string;
type In<N extends Name> = InvoicingOperations[N]["input"];
type Out<N extends Name> = InvoicingOperations[N]["output"];

export type InvoiceRow = Out<"x.invoicing.invoices">["items"][number];
export type InvoiceSheet = Out<"x.invoicing.invoice">;
export type RecordPaymentInput = In<"invoice.recordPayment">;

/** The client of every operation this entry calls (ADR 0453). */
export type InvoicingClient = PackClient<InvoicingOperations>;

// --- Plain functions (display only) --------------------------------------------------------------

export const TAB_LABELS: Record<Tab, string> = {
  toSend: "To send",
  unpaid: "Unpaid",
  paid: "Paid",
};

export const PAID_BY_LABELS: Record<PaidBy, string> = {
  transfer: "Bank transfer",
  cash: "Cash",
  cheque: "Cheque",
  card_machine: "Card machine",
  other: "Another way",
};

export const money = (minor: number, currency: string, locale?: string): string =>
  formatMinor(minor, currency, { locale });

export const dayLabel = (date: string | null, locale?: string): string =>
  date ? formatDay(date, { locale }) : "";

/** Past its due date today. Display only: the host decides what is owed and when. */
export function isOverdue(row: Pick<InvoiceRow, "dueOn" | "state">, today: string): boolean {
  return row.state !== "paid" && row.state !== "draft" && !!row.dueOn && row.dueOn < today;
}

/** A row's name: its number once issued, "Draft" before (a draft has no number). */
export function rowTitle(row: Pick<InvoiceRow, "number" | "billTo">): string {
  const who = row.billTo || "No customer yet";
  return row.number ? `${row.number} · ${who}` : who;
}

/** The line under a row's name: what kind of invoice it is and where it stands. */
export function rowLine(row: InvoiceRow, today: string, locale?: string): string {
  const kind = row.kind === "deposit" ? "Deposit" : row.kind === "final" ? "Final invoice" : null;
  const stands =
    row.state === "draft"
      ? `Draft, written ${dayLabel(row.createdAt.slice(0, 10), locale)}`
      : row.state === "paid"
        ? "Paid"
        : isOverdue(row, today)
          ? `Overdue, was due ${dayLabel(row.dueOn, locale)}`
          : row.dueOn
            ? `Due ${dayLabel(row.dueOn, locale)}`
            : "Sent";
  const part = row.state === "part_paid" ? "part paid" : null;
  return [kind, stands, part].filter(Boolean).join(" · ");
}

/** "3 hours at $150.00 an hour", "1 at $165.00": a line's quantity and price as the sheet says. */
export function lineDetail(
  line: InvoiceSheet["lines"][number],
  currency: string,
  locale?: string,
): string {
  const price = money(line.unitPrice, currency, locale);
  return line.unit
    ? `${line.quantity} ${line.unit} at ${price} each`
    : `${line.quantity} at ${price}`;
}

/** What is still owed on an issued invoice; a draft owes its total once it is sent. */
export function amountDue(sheet: InvoiceSheet): number {
  return sheet.money ? sheet.money.balance : sheet.total;
}

/** Whether a payment can be recorded: issued, and something is still owed. */
export function canRecordPayment(sheet: InvoiceSheet): boolean {
  return !!sheet.money && sheet.money.balance > 0 && sheet.state !== "void";
}

/**
 * The typed amount in the currency's minor unit, or null when it is not an amount: "1,250.50"
 * reads as 125050. Two decimal places; the host refuses an amount over what is owed.
 */
export function minorFrom(typed: string): number | null {
  const clean = typed.replace(/[,\s$]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  const minor = Math.round(Number(clean) * 100);
  return minor > 0 ? minor : null;
}

/** An amount as a person types it: 313280 reads "3132.80". */
export const typedFrom = (minor: number): string => (minor / 100).toFixed(2);

// --- Refusals -----------------------------------------------------------------------------------

const record = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" ? (value as Record<string, unknown>) : null;

/** The words for a refused read or write: the host's own where it gave any. */
export function refusalWords(error: unknown): string {
  const e = record(error);
  if (e?.name === "NetworkError") {
    return "We could not reach the business just now. Check your connection and try again.";
  }
  const details = record(e?.details);
  const inner = record(details?.details);
  const rule = details?.rule ?? inner?.rule;
  if (rule === "document_changed") {
    return "This invoice changed while you were looking at it. Open it again.";
  }
  const code = typeof details?.code === "string" ? details.code : e?.code;
  if (code === "forbidden") {
    return "You can't do that with invoices. Ask an admin to let you.";
  }
  if (code === "not_found") return "That invoice is not there any more. Refresh the page.";
  return typeof e?.message === "string" && e.message ? e.message : "That did not work. Try again.";
}

/** What to say once an invoice is sent, from what the host did with the email. */
export function sentWords(billTo: string, email: SentEmail | undefined): string {
  const who = billTo || "the customer";
  if (!email || email.status === "sent") return `Invoice sent to ${who}.`;
  if (email.status === "waiting") {
    return `The invoice has its number. Its email to ${who} waits for someone to approve it.`;
  }
  return `The invoice has its number, but its email was not sent${email.reason ? `: ${email.reason}` : "."}`;
}

// --- Hooks ---------------------------------------------------------------------------------------

export type { UseMutation, UseQuery } from "@composable-os/client";

/**
 * The operations each hook calls (ADR 0453). `useSend` is there only on a host that has
 * `invoice.send` (stage 35 step 7); the screen then sends in one step, and otherwise issues.
 */
export const INVOICING_HOOKS_CALL = {
  useInvoices: ["x.invoicing.invoices"],
  useInvoice: ["x.invoicing.invoice"],
  useIssue: ["invoice.issue"],
  useSend: ["invoice.send"],
  useRecordPayment: ["invoice.recordPayment"],
} as const;

/**
 * Hooks for a React app: `const invoicing = createInvoicingHooks({ useQuery, useMutation }, api)`.
 * `api` is the staff client the screen's user holds. The hooks it cannot back are not there.
 */
export function createInvoicingHooks<C extends ClientHolding>(
  react: { useQuery: UseQuery; useMutation: UseMutation },
  client: C,
) {
  return packHooks(client, INVOICING_HOOKS_CALL, (api: InvoicingClient) =>
    allInvoicingHooks(react, api),
  );
}

function allInvoicingHooks(
  react: { useQuery: UseQuery; useMutation: UseMutation },
  api: InvoicingClient,
) {
  const { useQuery, useMutation } = react;
  return {
    /** The invoices of one tab. */
    useInvoices(tab: Tab) {
      return useQuery(api.query("x.invoicing.invoices", { tab }));
    },
    /** One invoice as its sheet prints it. */
    useInvoice(id: string | null) {
      return useQuery({ ...api.query("x.invoicing.invoice", { id: id ?? "" }), enabled: !!id });
    },
    /** Number a draft and start its order, without an email. */
    useIssue() {
      return useMutation(api.mutation("invoice.issue"));
    },
    /** Issue a draft and email it, or email an issued one again. */
    useSend() {
      return useMutation(api.mutation("invoice.send"));
    },
    /** Record a payment taken another way: a person's own act. */
    useRecordPayment() {
      return useMutation(api.mutation("invoice.recordPayment"));
    },
  };
}

/** Every hook of this entry. A block takes the ones it calls. */
export type InvoicingHooks = ReturnType<typeof allInvoicingHooks>;
