// The customer's quote page (stage 35 step 8, ADR 1640; public, no sign-in): the quote its emailed
// link's token opens. While it can be decided the customer accepts it, agreeing to the business's
// quote terms with a typed name or a drawn signature (the shared agree part), or declines it.
// Once accepted the page offers the deposit invoice to pay, on the payment provider's own page.
// A record page, narrow (ADR 1316).

import { Alert, AlertDescription } from "@composable-os/ui/components/alert";
import { Button } from "@composable-os/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@composable-os/ui/components/card";
import { Field, FieldError, FieldLabel } from "@composable-os/ui/components/field";
import { Textarea } from "@composable-os/ui/components/textarea";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Agree } from "../../../../blocks/web-agree/agree.tsx";
import {
  DocumentPaper,
  day,
  PayCard,
  PublicFrame,
  PublicState,
  taxWord,
  usePayingWait,
  useWaitPoll,
} from "../components/customer-document/customer-document.tsx";
import {
  type GuestQuote,
  guestAcceptQuote,
  guestDeclineQuote,
  guestQuote,
} from "../lib/guest-api.ts";
import { formatMoney } from "../lib/money.ts";

export const Route = createFileRoute("/quote/$id")({
  validateSearch: (search: Record<string, unknown>): { token?: string } =>
    typeof search.token === "string" && search.token ? { token: search.token } : {},
  // The token is in the address: never sent on to another site, never listed by a search engine.
  head: () => ({
    meta: [
      { name: "robots", content: "noindex" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: CustomerQuotePage,
});

function CustomerQuotePage() {
  const { id } = Route.useParams();
  const { token } = Route.useSearch();
  const quote = useQuery({
    queryKey: ["guestQuote", id, token],
    enabled: Boolean(token),
    queryFn: () => guestQuote({ data: { quoteId: id, token: token ?? "" } }),
    retry: false,
  });
  const result = quote.data;
  const deposit = result?.ok ? result.data.depositInvoice : null;
  const wait = usePayingWait(deposit?.id ?? null, deposit?.money.paid ?? null);
  useWaitPoll(wait.poll, quote.refetch);

  if (!token || (result && !result.ok && result.error.code === "not_found")) {
    return <PublicState title="Your quote" state="invalid" />;
  }
  if (quote.isPending) return <PublicState title="Your quote" state="loading" />;
  if (quote.isError || !result) return <PublicState title="Your quote" state="failed" />;
  if (!result.ok) {
    return <PublicState title="Your quote" state="failed" message={result.error.message} />;
  }
  return (
    <QuoteView
      quote={result.data}
      token={token}
      waiting={wait.waiting}
      notYet={wait.notYet}
      onLeaving={wait.leaving}
      onDecided={() => quote.refetch()}
    />
  );
}

function QuoteView({
  quote,
  token,
  waiting,
  notYet,
  onLeaving,
  onDecided,
}: {
  quote: GuestQuote;
  token: string;
  waiting: boolean;
  notYet: boolean;
  onLeaving: (invoiceId: string, paid: number) => void;
  onDecided: () => unknown;
}) {
  const money = (amount: number) => formatMoney(amount, quote.currency);
  const withTax = quote.taxTotal > 0 ? ` including ${taxWord(quote)}` : "";
  const deposit = quote.depositInvoice;
  const sub =
    quote.state === "accepted"
      ? `You accepted this quote on ${day(quote.acceptedAt)}`
      : quote.state === "declined"
        ? `You declined this quote on ${day(quote.declinedAt)}`
        : quote.state === "expired"
          ? `This quote ran out on ${day(quote.validUntil)}`
          : `${money(quote.total)}${withTax}${
              quote.validUntil ? ` · valid until ${day(quote.validUntil)}` : ""
            }`;
  const paper = (
    <DocumentPaper
      doc={quote}
      kind="Quote"
      under={[
        quote.number,
        quote.state === "accepted" ? `accepted ${day(quote.acceptedAt)}` : day(quote.sentAt),
      ]
        .filter(Boolean)
        .join(" · ")}
      forLabel="Quote for"
      facts={quote.validUntil ? [["Valid until", day(quote.validUntil)]] : []}
      after={
        quote.deposit.amount > 0 ? [["Deposit when you accept", money(quote.deposit.amount)]] : []
      }
    />
  );
  return (
    <PublicFrame
      business={quote.business.name}
      title={`Quote ${quote.number ?? ""}`.trim()}
      sub={<span data-testid="document-status">{sub}</span>}
    >
      {quote.state === "expired" && (
        <Alert data-testid="quote-expired">
          <AlertDescription>
            This quote can no longer be accepted. Ask {quote.business.name} for a new one.
          </AlertDescription>
        </Alert>
      )}
      {deposit && deposit.money.balance > 0 && (
        <PayCard
          title="Pay the deposit"
          doc={quote}
          invoice={{
            id: deposit.id,
            number: deposit.number,
            balance: deposit.money.balance,
            paid: deposit.money.paid,
          }}
          sums={[
            [`Quote total${withTax ? `,${withTax}` : ""}`, money(quote.total)],
            [
              `Deposit due now${deposit.number ? ` on invoice ${deposit.number}` : ""}`,
              money(deposit.money.balance),
              true,
            ],
          ]}
          payOnline={quote.payOnline}
          token={token}
          quoteId={quote.id}
          waiting={waiting}
          notYet={notYet}
          onLeaving={onLeaving}
        />
      )}
      {deposit && deposit.money.balance === 0 && deposit.money.paid > 0 && (
        <Alert data-testid="deposit-paid">
          <AlertDescription>
            Your deposit of {money(deposit.money.paid)} is paid. Thank you.
          </AlertDescription>
        </Alert>
      )}
      {paper}
      {quote.canDecide && <Decide quote={quote} token={token} onDecided={onDecided} />}
    </PublicFrame>
  );
}

/** Accept (agreeing to the quote terms) or decline, once. */
function Decide({
  quote,
  token,
  onDecided,
}: {
  quote: GuestQuote;
  token: string;
  onDecided: () => unknown;
}) {
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const money = (amount: number) => formatMoney(amount, quote.currency);
  const terms = quote.terms[0];

  async function decline() {
    setBusy(true);
    setError(null);
    const result = await guestDeclineQuote({
      data: { quoteId: quote.id, token, ...(reason.trim() ? { reason: reason.trim() } : {}) },
    }).catch(() => null);
    setBusy(false);
    if (!result?.ok) {
      setError(result?.error.message ?? "Could not decline the quote. Try again in a moment.");
      // Decided meanwhile (in another tab, or withdrawn): show what it is now.
      if (result && result.error.code === "not_found") onDecided();
      return;
    }
    onDecided();
  }

  if (declining) {
    return (
      <Card data-testid="quote-decline">
        <CardHeader>
          <CardTitle>Decline this quote</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <Field className="grid gap-2">
            <FieldLabel htmlFor="decline-reason">
              Why, for {quote.business.name} (optional)
            </FieldLabel>
            <Textarea
              id="decline-reason"
              value={reason}
              maxLength={1000}
              onChange={(e) => setReason(e.target.value)}
            />
          </Field>
          {error && <FieldError>{error}</FieldError>}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => setDeclining(false)}
            >
              Back
            </Button>
            <Button type="button" variant="destructive" disabled={busy} onClick={decline}>
              {busy ? "Declining…" : "Decline quote"}
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card data-testid="quote-accept">
      <CardHeader>
        <CardTitle>Accept this quote</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        {quote.deposit.amount > 0 && (
          <span className="text-sm text-muted-foreground">
            A deposit of {money(quote.deposit.amount)} is due when you accept. The rest is invoiced
            later.
          </span>
        )}
        {terms ? (
          <Agree
            key={terms.id}
            version={terms as Parameters<typeof Agree>[0]["version"]}
            submitLabel="Accept quote"
            secondary={{ label: "Decline", onClick: () => setDeclining(true) }}
            onAgree={async (input) => {
              const result = await guestAcceptQuote({
                data: {
                  quoteId: quote.id,
                  token,
                  versionId: input.versionId,
                  typedName: input.typedName,
                  ...(input.signature ? { signature: input.signature } : {}),
                },
              });
              if (!result.ok) {
                // Accepted or withdrawn meanwhile: show what it is now, never accept twice.
                if (result.error.code === "not_found") {
                  onDecided();
                  throw new Error("This quote has changed. Look at it again.");
                }
                throw new Error(result.error.message);
              }
              onDecided();
            }}
          />
        ) : (
          <FieldError>
            This quote cannot be accepted online yet. Ask {quote.business.name} about it.
          </FieldError>
        )}
      </CardContent>
    </Card>
  );
}
