// Orders (stage 48), for the web: the one list of the signed-in customer's orders, newest first,
// each with its state, its lines, tax, deposit, what was paid, what is still to pay and by when,
// and what was refunded. Every figure is the host's, in the currency's minor unit, shown in the
// order's currency (my.list on `order` and `orderLine`, through the seam: their own orders only,
// never a child's). A paid order's receipt is the payment provider's email until the host has a
// receipt document (stage 35): then `receiptUrl` is set and the row links to it.
//
// An order waiting for payment, or with the rest of a deposit to pay, has a pay button (with
// `useCheckoutOrder` and `returnUrl` given): it asks the host for the provider's page for this
// order (order.checkout, their own order only) and goes there. With the credit hooks given (`credit`), the
// shared step comes first: their credit and a gift card, and what is left for the card. The host says what is charged, and
// only the provider's confirmation, never coming back, marks it paid. Each row's id is
// `account-order-<id>`, so Needs your attention opens at it.
import {
  type AccountHooks,
  type AccountOrder,
  accountDay,
  accountErrorWords,
  followableUrl,
  formatMinor,
  ORDERS_PAGE,
  orderMoney,
  orderStateWords,
  payWords,
  RECEIPT_EMAILED_WORDS,
  showsPay,
  showsReceiptNote,
} from "@composable-os/client";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { type PayHooks, PayOrder } from "../web-pay/pay.tsx";

type Hooks = Pick<AccountHooks, "useOrders"> & Partial<Pick<AccountHooks, "useCheckoutOrder">>;

export function YourOrders({
  account,
  credit,
  returnUrl,
}: {
  account: Hooks;
  /** For credit and gift cards, used before the card (`createCreditHooks`). */
  credit?: PayHooks | undefined;
  /** Where the provider's payment page sends the customer back to: the account page. */
  returnUrl?: string;
}) {
  // One entry per page shown: the first page, then each older page asked for.
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined]);
  return (
    <div className="grid gap-3">
      {cursors.map((cursor, i) => (
        <OrdersPage
          key={cursor ?? "first"}
          account={account}
          credit={credit}
          cursor={cursor}
          first={i === 0}
          last={i === cursors.length - 1}
          onMore={(next) => setCursors([...cursors, next])}
          returnUrl={returnUrl}
        />
      ))}
    </div>
  );
}

function OrdersPage({
  account,
  credit,
  cursor,
  first,
  last,
  onMore,
  returnUrl,
}: {
  account: Hooks;
  credit: PayHooks | undefined;
  cursor: string | undefined;
  first: boolean;
  last: boolean;
  onMore: (cursor: string) => void;
  returnUrl?: string;
}) {
  const page = account.useOrders(cursor);
  if (page.isPending) return <PageSkeleton inPage shape="list" label="your orders" />;
  if (page.error || !page.data) return <FieldError>We could not load your orders.</FieldError>;
  const { orders, nextCursor } = page.data;
  if (first && !orders.length) {
    return <p className="text-muted-foreground text-sm">You have no orders yet.</p>;
  }
  return (
    <>
      <ul className="grid gap-3" aria-label={first ? "Your orders" : "Older orders"}>
        {orders.map((order) => (
          <OrderRow
            key={order.id}
            order={order}
            account={account}
            credit={credit}
            returnUrl={returnUrl}
          />
        ))}
      </ul>
      {last && nextCursor ? (
        <Button type="button" variant="outline" onClick={() => onMore(nextCursor)}>
          {`Show ${ORDERS_PAGE} older orders`}
        </Button>
      ) : null}
    </>
  );
}

function OrderRow({
  order,
  account,
  credit,
  returnUrl,
}: {
  order: AccountOrder;
  account: Hooks;
  credit: PayHooks | undefined;
  returnUrl?: string;
}) {
  return (
    <li
      className="grid gap-2 rounded-md border p-3"
      id={`account-order-${order.id}`}
      data-order={order.id}
      data-state={order.state}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <strong>{accountDay(order.createdAt)}</strong>
        <span>{orderStateWords(order)}</span>
      </div>
      <ul className="grid gap-1" aria-label="What was ordered">
        {order.lines.map((line) => (
          <li key={line.id} className="flex justify-between gap-2 text-sm">
            <span>{line.quantity > 1 ? `${line.title} (${line.quantity})` : line.title}</span>
            <span>{formatMinor(line.total, order.currency)}</span>
          </li>
        ))}
      </ul>
      <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm">
        {orderMoney(order).map((row) => (
          <div key={row.key} className="contents" data-money={row.key}>
            <dt>{row.label}</dt>
            <dd className="text-right">{row.value}</dd>
          </div>
        ))}
      </dl>
      {order.receiptUrl ? (
        <a className="text-sm underline" href={order.receiptUrl} download>
          Download receipt
        </a>
      ) : showsReceiptNote(order) ? (
        <p className="text-muted-foreground text-sm">{RECEIPT_EMAILED_WORDS}</p>
      ) : null}
      {showsPay(order) && account.useCheckoutOrder && returnUrl ? (
        <PayRow
          order={order}
          pay={account.useCheckoutOrder}
          credit={credit}
          returnUrl={returnUrl}
        />
      ) : null}
    </li>
  );
}

/** Pays the order on the provider's page, which the host opens for it (order.checkout). */
function PayRow({
  order,
  pay,
  credit,
  returnUrl,
}: {
  order: AccountOrder;
  pay: NonNullable<Hooks["useCheckoutOrder"]>;
  credit: PayHooks | undefined;
  returnUrl: string;
}) {
  const checkout = pay();
  const [paying, setPaying] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  if (paying && credit) {
    return (
      <PayOrder
        credit={credit}
        order={{ id: order.id }}
        returnUrl={returnUrl}
        onBack={() => setPaying(false)}
      />
    );
  }
  return (
    <div className="grid gap-1">
      <div>
        <Button
          type="button"
          disabled={checkout.isPending}
          onClick={async () => {
            setProblem(null);
            if (credit) {
              setPaying(true);
              return;
            }
            try {
              const { url } = await checkout.mutateAsync({ id: order.id, returnUrl });
              if (followableUrl(url)) window.location.assign(url);
              else setProblem("We could not open the payment page. Try again in a moment.");
            } catch (error) {
              setProblem(accountErrorWords(error));
            }
          }}
        >
          {payWords(order)}
        </Button>
      </div>
      {problem ? <FieldError>{problem}</FieldError> : null}
    </div>
  );
}
