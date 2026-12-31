// The basket in the app: how many of each, where to collect, and one button with the total. The host
// prices it, with their plan's price, and holds the stock while it is paid for.
import { formatMinor, type PayInApp } from "@composable-os/client";
import {
  type BasketLine,
  type DeliveryOption,
  orderLines,
  type ShopHooks,
  staffRefusal,
} from "@composable-os/pack-shop/client";
import { t } from "@composable-os/pack-shop/messages";
import { useState } from "react";
import { Button } from "../native-base/button.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { List } from "../native-base/list.tsx";
import { OptionRow } from "../native-base/option-row.tsx";
import { QuantityRow } from "../native-base/quantity-row.tsx";
import { Text } from "../native-base/text.tsx";
import { PayStep } from "../native-pay/pay-step.tsx";
import { Page } from "../shop-native-parts/page.tsx";

export function BasketPage({
  shop,
  pay,
  canPay,
  lines,
  maxOf,
  onSet,
  onBack,
  onBought,
  onWebsite,
}: {
  shop: Pick<ShopHooks, "useDeliveryOptions" | "useQuote" | "useBuyInApp">;
  pay: PayInApp | undefined;
  /** The business takes cards in the app. */
  canPay: boolean;
  lines: readonly BasketLine[];
  maxOf: (variantId: string) => number;
  onSet: (variantId: string, quantity: number) => void;
  onBack: () => void;
  onBought: (said: string) => void;
  onWebsite?: (() => void) | undefined;
}) {
  const options = shop.useDeliveryOptions();
  const collect = (options.data?.options ?? []).filter((o) => o.kind === "collect");
  const [chosen, setChosen] = useState<string | null>(null);
  const option: DeliveryOption | undefined = collect.find((o) => o.id === chosen) ?? collect[0];
  const delivery = option ? { object: option.object, id: option.id } : null;
  const quote = shop.useQuote(lines, delivery);
  const buy = shop.useBuyInApp();
  const [held, setHeld] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const price = quote.data;

  if (held && pay && price) {
    return (
      <PayStep
        pay={pay}
        order={{ id: held, minutes: null }}
        what={[
          ...price.lines
            .filter((line) => line.goods)
            .map((line) => ({ title: `${line.quantity} × ${line.title}` })),
          { title: t("shop.collect"), detail: option?.collectAt ?? option?.name ?? "" },
        ]}
        back={t("shop.basket")}
        onBack={() => setHeld(null)}
        onPaid={() => onBought(t("shop.boughtHow"))}
        onGone={(words) => {
          setHeld(null);
          setProblem(words);
          void quote.refetch?.();
        }}
        onPaying={onBought}
      />
    );
  }

  async function start() {
    if (!delivery || !price) return;
    setProblem(null);
    try {
      const order = await buy.mutateAsync({ lines: orderLines(lines), delivery });
      if (order.state === "paid") onBought(t("shop.boughtHow"));
      else setHeld(order.id);
    } catch (error) {
      setProblem(staffRefusal(error));
      void quote.refetch?.();
    }
  }

  const short = price?.problems.some((p) => p.rule === "sold_out" || p.rule === "not_enough");
  const none = !options.isPending && !collect.length;
  const free = price?.total === 0;
  const foot =
    canPay || free ? (
      <Button
        size="large"
        label={
          price && !free
            ? t("shop.pay", { amount: formatMinor(price.total, price.currency) })
            : t("shop.getFree")
        }
        busy={buy.isPending || quote.isPending}
        disabled={!price?.ready || !delivery}
        onPress={() => void start()}
      />
    ) : onWebsite ? (
      <Button size="large" label={t("shop.onWebsite")} onPress={onWebsite} />
    ) : null;
  return (
    <Page
      back={t("shop.shop")}
      onBack={onBack}
      title={t("shop.yourBasket")}
      problem={
        problem ??
        (short
          ? t("shop.gone")
          : options.error || quote.error
            ? t("shop.notLoaded")
            : none
              ? t("shop.noCollect")
              : null)
      }
      {...(canPay || free ? {} : { footLine: t("shop.notInApp") })}
      foot={foot}
    >
      <List>
        {lines.map((line, i) => {
          const priced = price?.lines.find((l) => l.recordId === line.variantId);
          return (
            <QuantityRow
              key={line.variantId}
              divider={i > 0}
              title={priced?.title ?? ""}
              detail={priced && price ? formatMinor(priced.total, price.currency) : ""}
              value={line.quantity}
              stepperLabel={priced?.title ?? t("shop.quantity")}
              stepperOnChange={(next) =>
                onSet(line.variantId, Math.min(Math.max(0, next), maxOf(line.variantId)))
              }
            />
          );
        })}
      </List>
      {collect.length ? (
        <>
          <GroupHeading label={t("shop.collect")} hasCount={false} />
          <List>
            {collect.map((o, i) => (
              <OptionRow
                key={o.id}
                divider={i > 0}
                title={o.collectAt ?? o.name ?? ""}
                hasDetail={Boolean(o.price)}
                detail={
                  o.price && price?.delivery
                    ? formatMinor(price.delivery.charged, price.currency)
                    : ""
                }
                selected={o.id === option?.id}
                onPress={() => setChosen(o.id)}
              />
            ))}
          </List>
        </>
      ) : null}
      {price?.discount ? (
        <Text>{`${t("shop.off")} −${formatMinor(price.discount, price.currency)}`}</Text>
      ) : null}
      {price ? (
        <Text weight="semibold">
          {`${t("shop.total")} ${formatMinor(price.total, price.currency)}`}
        </Text>
      ) : null}
    </Page>
  );
}
