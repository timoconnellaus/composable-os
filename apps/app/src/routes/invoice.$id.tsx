// The customer's invoice page (stage 35 step 8, ADR 1640; public, no sign-in): the invoice its
// emailed link's token opens, what is owed on it, and a Pay button that sends the customer to the
// payment provider's own page. Coming back from there marks nothing paid: the page asks again
// until the provider's confirmation has changed the invoice. A record page, narrow (ADR 1316).

import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  DocumentPaper,
  day,
  PayCard,
  PublicFrame,
  PublicState,
  usePayingWait,
  useWaitPoll,
} from "../components/customer-document/customer-document.tsx";
import { type GuestInvoice, guestInvoice } from "../lib/guest-api.ts";
import { formatMoney } from "../lib/money.ts";

export const Route = createFileRoute("/invoice/$id")({
  validateSearch: (search: Record<string, unknown>): { token?: string } =>
    typeof search.token === "string" && search.token ? { token: search.token } : {},
  // The token is in the address: never sent on to another site, never listed by a search engine.
  head: () => ({
    meta: [
      { name: "robots", content: "noindex" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: CustomerInvoicePage,
});

function CustomerInvoicePage() {
  const { id } = Route.useParams();
  const { token } = Route.useSearch();
  const invoice = useQuery({
    queryKey: ["guestInvoice", id, token],
    enabled: Boolean(token),
    queryFn: () => guestInvoice({ data: { id, token: token ?? "" } }),
    retry: false,
  });
  const result = invoice.data;
  const wait = usePayingWait(id, result?.ok ? result.data.money.paid : null);
  const refetch = invoice.refetch;
  // While waiting for the provider, ask again every two seconds.
  useWaitPoll(wait.poll, refetch);

  if (!token || (result && !result.ok && result.error.code === "not_found")) {
    return <PublicState title="Your invoice" state="invalid" />;
  }
  if (invoice.isPending) return <PublicState title="Your invoice" state="loading" />;
  if (invoice.isError || !result) return <PublicState title="Your invoice" state="failed" />;
  if (!result.ok) {
    return <PublicState title="Your invoice" state="failed" message={result.error.message} />;
  }
  return (
    <InvoiceView
      invoice={result.data}
      token={token}
      waiting={wait.waiting}
      notYet={wait.notYet}
      onLeaving={wait.leaving}
    />
  );
}

function InvoiceView({
  invoice,
  token,
  waiting,
  notYet,
  onLeaving,
}: {
  invoice: GuestInvoice;
  token: string;
  waiting: boolean;
  notYet: boolean;
  onLeaving: (invoiceId: string, paid: number) => void;
}) {
  const money = (amount: number) => formatMoney(amount, invoice.currency);
  const { paid, credited, balance } = invoice.money;
  const owing = balance > 0;
  const sub = owing
    ? invoice.dueOn
      ? `${money(balance)} due ${day(invoice.dueOn)}`
      : `${money(balance)} to pay`
    : invoice.state === "credited"
      ? "This invoice was credited. Nothing is owed."
      : "Paid in full. Thank you.";
  const after: [string, string, boolean?][] = [
    ...(paid > 0 ? ([["Paid", money(-paid)]] as [string, string][]) : []),
    ...(credited > 0 ? ([["Credited", money(-credited)]] as [string, string][]) : []),
    ...(paid > 0 || credited > 0
      ? ([["Amount due", money(balance), true]] as [string, string, boolean][])
      : []),
  ];
  return (
    <PublicFrame
      business={invoice.business.name}
      title={`Invoice ${invoice.number ?? ""}`.trim()}
      sub={<span data-testid="document-status">{sub}</span>}
    >
      {owing && (
        <PayCard
          title="Pay this invoice"
          doc={invoice}
          invoice={{ id: invoice.id, number: invoice.number, balance, paid }}
          sums={[
            ["Total", money(invoice.total)],
            ...(paid > 0 ? ([["Paid", money(-paid)]] as [string, string][]) : []),
            ...(credited > 0 ? ([["Credited", money(-credited)]] as [string, string][]) : []),
            ["Amount due", money(balance), true],
          ]}
          payOnline={invoice.payOnline}
          token={token}
          waiting={waiting}
          notYet={notYet}
          onLeaving={onLeaving}
        />
      )}
      <DocumentPaper
        doc={invoice}
        kind="Invoice"
        under={[invoice.number, day(invoice.issuedOn)].filter(Boolean).join(" · ")}
        forLabel="Bill to"
        facts={[
          ...(invoice.dueOn ? ([["Due", day(invoice.dueOn)]] as [string, string][]) : []),
          ...(invoice.quote?.number
            ? ([
                [
                  "Quote",
                  invoice.quote.acceptedAt
                    ? `${invoice.quote.number}\nAccepted ${day(invoice.quote.acceptedAt)}`
                    : invoice.quote.number,
                ],
              ] as [string, string][])
            : []),
        ]}
        after={after}
      />
    </PublicFrame>
  );
}
