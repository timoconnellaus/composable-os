// The basket of a sale at the desk: how many of each, who is buying, their credit, and how the rest is
// paid. The total is always the host's. If it moved while the desk was choosing, nothing is taken and
// the new total is shown first.
import { formatMinor, todayIn, viewerTimeZone } from "@composable-os/client";
import {
  type BasketLine,
  DELIVERY,
  orderLines,
  PAID_BY,
  type PaidBy,
  type ShelfRow,
  type ShopHooks,
  saleToPay,
  shelfName,
  staffRefusal,
} from "@composable-os/pack-shop/client";
import { t } from "@composable-os/pack-shop/messages";
import { MinusIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { PersonPick, type PickedPerson } from "../shop-parts/parts.tsx";
import { Button } from "../ui-button/button.tsx";
import { FieldError, FieldTitle } from "../ui-field/field.tsx";
import { SettingSentence } from "../ui-setting-sentence/setting-sentence.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";

export function SalePanel({
  shop,
  rows,
  basket,
  takeNow,
  location,
  mostOf,
  onSet,
  onSold,
}: {
  shop: Pick<
    ShopHooks,
    | "useFindPeople"
    | "useSaleQuote"
    | "useTheirCredit"
    | "useMe"
    | "useStartOrder"
    | "useCancelSale"
    | "useSpendCredit"
    | "useTakePayment"
  >;
  rows: ShelfRow[];
  basket: BasketLine[];
  takeNow: string | null;
  location: string | null;
  mostOf: (row: ShelfRow) => number;
  onSet: (row: ShelfRow, quantity: number) => void;
  onSold: (orderId: string, words: string, failed?: boolean) => void;
}) {
  const [person, setPerson] = useState<PickedPerson | null>(null);
  const [spend, setSpend] = useState(false);
  const [kind, setKind] = useState<PaidBy>("card_machine");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const quote = shop.useSaleQuote(basket, { takeNow, personId: person?.id ?? null });
  const credit = shop.useTheirCredit(person?.id ?? null).data;
  const start = shop.useStartOrder();
  const cancel = shop.useCancelSale();
  const useCredit = shop.useSpendCredit();
  const pay = shop.useTakePayment();
  const price = quote.data;
  // Only an account let to take payments can finish a sale: said before one is started.
  const me = shop.useMe().data;
  const mayTake = me ? me.permissions.includes("orders:payments") : true;
  const { credit: has, fromCredit, toPay } = saleToPay(price, credit, spend);

  async function take() {
    if (!person) {
      setProblem(t("shop.buyerMissing"));
      return;
    }
    if (!price || !takeNow || busy) return;
    setBusy(true);
    setProblem(null);
    let orderId: string | null = null;
    try {
      const order = await start.mutateAsync({
        lines: orderLines(basket),
        delivery: { object: DELIVERY, id: takeNow },
        personId: person.id,
        ...(location ? { soldAt: location } : {}),
      });
      if (order.total !== price.total) {
        await cancel.mutateAsync({ id: order.id });
        await quote.refetch?.();
        setProblem(t("shop.priceMoved"));
        return;
      }
      orderId = order.id;
      let owing = order.balance;
      // Free with their plan: nothing is taken, and this is what finishes it.
      if (!order.total || (fromCredit && owing)) {
        owing = (await useCredit.mutateAsync({ id: order.id })).order.balance;
      }
      // What is taken is what the button said, and nothing when their credit went elsewhere meanwhile.
      if (owing !== toPay) {
        onSold(order.id, t("shop.startedUnpaid"), true);
        return;
      }
      if (owing) {
        await pay.mutateAsync({
          id: order.id,
          amount: owing,
          kind,
          receivedOn: todayIn(viewerTimeZone()),
        });
      }
      onSold(
        order.id,
        price.total
          ? t("shop.sold", { who: person.name, amount: formatMinor(price.total, price.currency) })
          : t("shop.soldFree", { who: person.name }),
      );
    } catch (error) {
      if (orderId) onSold(orderId, t("shop.startedUnpaid"), true);
      else {
        setProblem(staffRefusal(error));
        await quote.refetch?.();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-6">
      <ul className="overflow-hidden rounded-lg border">
        {basket.map((line) => {
          const row = rows.find((r) => r.id === line.variantId);
          if (!row) return null;
          const what = shelfName(row);
          const priced = price?.lines.find((l) => l.recordId === line.variantId);
          return (
            <li
              key={line.variantId}
              className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t px-3 py-2 first:border-t-0"
            >
              <span className="min-w-0 flex-1 basis-32">
                <span className="block font-medium text-sm">{what}</span>
                {priced && price ? (
                  <span className="block text-muted-foreground text-sm tabular-nums">
                    {formatMinor(priced.total, price.currency)}
                  </span>
                ) : null}
              </span>
              <span className="flex items-center gap-1">
                <Button
                  variant="outline"
                  size="icon-touch"
                  aria-label={t("shop.fewer", { what })}
                  disabled={busy}
                  onClick={() => onSet(row, line.quantity - 1)}
                >
                  <MinusIcon aria-hidden="true" />
                </Button>
                <span className="w-8 text-center tabular-nums">{line.quantity}</span>
                <Button
                  variant="outline"
                  size="icon-touch"
                  aria-label={t("shop.more", { what })}
                  disabled={busy || line.quantity >= mostOf(row)}
                  onClick={() => onSet(row, line.quantity + 1)}
                >
                  <PlusIcon aria-hidden="true" />
                </Button>
              </span>
            </li>
          );
        })}
      </ul>
      <PersonPick
        shop={shop}
        label={t("shop.buyer")}
        person={person}
        onPick={(next) => {
          setPerson(next);
          setSpend(false);
          setProblem(null);
        }}
      />
      {has > 0 && price ? (
        <SettingSentence
          control="switch"
          before={t("shop.useCredit", { amount: formatMinor(has, price.currency) })}
          hasAfter={false}
          switchProps={{ checked: spend, onCheckedChange: setSpend }}
        />
      ) : null}
      {quote.error ? <FieldError>{t("shop.quoteNone")}</FieldError> : null}
      {price ? (
        <dl className="grid gap-1 text-sm tabular-nums">
          {price.discount ? (
            <div className="flex justify-between">
              <dt>{t("shop.off")}</dt>
              <dd>{`−${formatMinor(price.discount, price.currency)}`}</dd>
            </div>
          ) : null}
          <div className="flex justify-between font-medium text-base">
            <dt>{t("shop.total")}</dt>
            <dd>{formatMinor(price.total, price.currency)}</dd>
          </div>
          {fromCredit ? (
            <div className="flex justify-between">
              <dt>{t("shop.toPay")}</dt>
              <dd>{formatMinor(toPay, price.currency)}</dd>
            </div>
          ) : null}
        </dl>
      ) : null}
      {toPay && mayTake ? (
        <div className="grid gap-2">
          <FieldTitle>{t("shop.paidBy")}</FieldTitle>
          <ToggleGroup
            type="single"
            variant="outline"
            aria-label={t("shop.paidBy")}
            value={kind}
            onValueChange={(next: string) => next && setKind(next as PaidBy)}
          >
            {PAID_BY.map((way) => (
              <ToggleGroupItem key={way} value={way} className="max-md:h-11">
                {t(`shop.by.${way}`)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      ) : null}
      {price?.problems.length ? <FieldError>{price.problems[0]?.message}</FieldError> : null}
      {problem ? <FieldError>{problem}</FieldError> : null}
      {mayTake ? null : <p className="text-muted-foreground text-sm">{t("shop.mayNotTake")}</p>}
      <Button size="touch" disabled={busy || !price?.ready || !mayTake} onClick={() => void take()}>
        {toPay && price
          ? t("shop.take", { amount: formatMinor(toPay, price.currency) })
          : t("shop.finish")}
      </Button>
    </div>
  );
}
