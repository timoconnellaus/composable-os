// The shop in the app (stage 185): what is on sale, the basket, paying by card and collecting at the
// desk, how each order stands ("Ready to collect"), and the way in to lockers and hire. What can be
// bought here, prices and stock are the host's.
//
// `useShopRow` is what an app puts under Account: no row for a business with nothing to buy or hire.

import type { PayInApp } from "@composable-os/client";
import {
  formatPrice,
  type ItemOnSale,
  orderWords,
  type PriceForMe,
  pickMax,
  priceForMe,
  priceLabel,
  type ShopHooks,
  stockLabel,
} from "@composable-os/pack-shop/client";
import { t } from "@composable-os/pack-shop/messages";
import { type ReactNode, useState } from "react";
import { Button } from "../native-base/button.tsx";
import { EmptyState } from "../native-base/empty-state.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { ItemRow } from "../native-base/item-row.tsx";
import { List } from "../native-base/list.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { Row } from "../native-base/row.tsx";
import { Text } from "../native-base/text.tsx";
import { usePayOffer } from "../native-pay/pay-step.tsx";
import { type MineHooks, MyHiresPage } from "../shop-native-mine/my-hires.tsx";
import { Page } from "../shop-native-parts/page.tsx";
import { BasketPage } from "./basket-page.tsx";
import { ItemPage } from "./item-page.tsx";

export type ShopScreenHooks = MineHooks &
  Pick<
    ShopHooks,
    | "useItemsOnSale"
    | "usePricesForMe"
    | "useBasket"
    | "useDeliveryOptions"
    | "useQuote"
    | "useBuyInApp"
    | "useMyOrders"
    | "useWanted"
    | "useTellMe"
  >;

export interface ShopProps {
  shop: ShopScreenHooks;
  /** Paying by card in the app. Without it things are bought on the website. */
  pay?: PayInApp;
  /** A picture of the host's media library, at a width. */
  mediaUrl: (id: string, width: number) => string;
  /** Opens the business's website, where the app takes no cards. */
  onWebsite?: () => void;
}

type Step = { item: string } | "basket" | "hires" | null;

/** "From $20.00", or the one price with what their plan makes it. */
function priceOf(item: ItemOnSale, prices: readonly PriceForMe[]): string {
  const only = item.variants.length === 1 ? item.variants[0] : null;
  if (!only) return priceLabel(item, formatPrice) ?? "";
  const { price, mine } = priceForMe(
    only.price,
    prices.find((p) => p.id === only.id),
    item.currency,
  );
  return [price, mine].filter(Boolean).join(" · ");
}

export function ShopScreen({
  shop,
  pay,
  mediaUrl,
  onWebsite,
  back = t("shop.account"),
  onBack,
}: ShopProps & { back?: string; onBack: () => void }) {
  const sale = shop.useItemsOnSale({ limit: 50 });
  const items = sale.data?.items ?? [];
  const prices = shop.usePricesForMe(items.flatMap((i) => i.variants.map((v) => v.id)));
  const orders = shop.useMyOrders();
  const hires = shop.useMyHires();
  const basket = shop.useBasket();
  const canPay = usePayOffer(pay)?.on ?? false;
  const [step, setStep] = useState<Step>(null);
  const [said, setSaid] = useState<string | null>(null);
  const mine = prices.data?.items ?? [];

  if (step === "hires") {
    return <MyHiresPage shop={shop} back={t("shop.shop")} onBack={() => setStep(null)} />;
  }
  if (step === "basket" && basket.lines.length) {
    return (
      <BasketPage
        shop={shop}
        pay={pay}
        canPay={canPay}
        lines={basket.lines}
        maxOf={(id) => {
          const variant = items.flatMap((i) => i.variants).find((v) => v.id === id);
          return variant ? Math.max(pickMax(variant), 0) : 0;
        }}
        onSet={basket.set}
        onBack={() => setStep(null)}
        onBought={(words) => {
          basket.clear();
          setStep(null);
          setSaid(words);
          void orders.refetch?.();
          void sale.refetch?.();
        }}
        onWebsite={onWebsite}
      />
    );
  }
  const open = step && typeof step === "object" ? items.find((i) => i.id === step.item) : null;
  if (open) {
    return (
      <ItemPage
        key={open.id}
        shop={shop}
        item={open}
        prices={mine}
        mediaUrl={mediaUrl}
        inBasket={(id) => basket.lines.find((l) => l.variantId === id)?.quantity ?? 0}
        back={t("shop.shop")}
        onBack={() => setStep(null)}
        onAdd={(variant, quantity, max, what) => {
          basket.add(variant.id, quantity, max);
          setStep(null);
          setSaid(t("shop.addedTo", { what }));
        }}
      />
    );
  }

  const waiting = orders.data?.items ?? [];
  const hasHire = Boolean(hires.data?.mine.length || hires.data?.open.length);
  return (
    <Page
      back={back}
      onBack={onBack}
      title={t("shop.shop")}
      said={said}
      foot={
        basket.count ? (
          <Button
            size="large"
            label={t("shop.seeBasket", { count: basket.count })}
            onPress={() => {
              setSaid(null);
              setStep("basket");
            }}
          />
        ) : null
      }
    >
      {waiting.length ? (
        <>
          <GroupHeading label={t("shop.yourOrders")} hasCount={false} />
          <List>
            {waiting.map((order) => (
              <Row
                key={order.id}
                title={orderWords(order.values)}
                detail={String(order.values.name ?? "")}
              />
            ))}
          </List>
        </>
      ) : null}
      {hasHire ? (
        <List>
          <ItemRow
            title={t("shop.yours")}
            hasDetail={false}
            onPress={() => {
              setSaid(null);
              setStep("hires");
            }}
          />
        </List>
      ) : null}
      {sale.isPending ? (
        <PageSkeleton shape="list" label="the shop" />
      ) : sale.error ? (
        <Text accessibilityRole="alert">{t("shop.notLoaded")}</Text>
      ) : items.length ? (
        <List>
          {items.map((item, i) => {
            const stock = stockLabel(item.stock);
            return (
              <ItemRow
                key={item.id}
                divider={i > 0}
                title={item.name ?? ""}
                detail={priceOf(item, mine)}
                hasStatus={Boolean(stock)}
                status={stock ?? ""}
                onPress={() => {
                  setSaid(null);
                  setStep({ item: item.id });
                }}
              />
            );
          })}
        </List>
      ) : hasHire ? null : (
        <EmptyState title={t("shop.shopNone")} line={t("shop.shopNoneHow")} />
      )}
    </Page>
  );
}

/** The row an app puts under Account, or none for a business with nothing to buy or hire. */
export function useShopRow(props: ShopProps): {
  key: string;
  label: string;
  render: (screen: { onBack: () => void }) => ReactNode;
} | null {
  const sale = props.shop.useItemsOnSale({ limit: 50 }).data?.items.length;
  const hires = props.shop.useMyHires().data;
  if (!sale && !hires?.open.length && !hires?.mine.length) return null;
  return {
    key: "shop",
    label: t("shop.shop"),
    render: ({ onBack }) => <ShopScreen {...props} onBack={onBack} />,
  };
}
