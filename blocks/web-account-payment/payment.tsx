// Payment method (stage 48), for the web: the card the signed-in customer pays their
// subscriptions with is kept by the payment provider, and changed on the provider's page, with
// their past invoices (subscription.portal). One button for every subscription they pay. The shell
// shows this section only to someone who pays one; the host refuses the page to anyone else.
// Above it, their next payments with every amount on each (`owing.get`, stage 160), so nothing on
// a payment is a surprise.
import { type AccountHooks, accountErrorWords, nextPaymentWords } from "@composable-os/client";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { FieldError } from "../ui-field/field.tsx";

export function PaymentMethod({
  account,
  returnUrl,
}: {
  account: Pick<AccountHooks, "useBillingPortal"> & Partial<Pick<AccountHooks, "useOwing">>;
  /** Where the provider's page's back link goes (one of the host's listed origins). */
  returnUrl: string;
}) {
  const portal = account.useBillingPortal();
  const next = account.useOwing?.().data?.next ?? [];
  const [problem, setProblem] = useState<string | null>(null);

  async function open() {
    setProblem(null);
    try {
      // The provider's page opens on its own: it cannot be put in a frame.
      const opened = await portal.mutateAsync({ returnUrl });
      window.location.assign(opened.url);
    } catch (e) {
      setProblem(accountErrorWords(e));
    }
  }

  return (
    <div className="grid gap-3">
      {next.map((payment) => (
        <p key={payment.subscriptionId} className="font-medium" data-cos="part:next-payment">
          {nextPaymentWords(payment, next.length > 1)}
        </p>
      ))}
      <p className="text-sm">
        Your card is kept by the payment provider. Change it, or see your past invoices, on their
        page.
      </p>
      <div>
        <Button type="button" disabled={portal.isPending} onClick={() => void open()}>
          Change card and see invoices
        </Button>
      </div>
      {problem ? <FieldError>{problem}</FieldError> : null}
    </div>
  );
}
