// One thing in the app's shop: its picture, the versions there are with each one's price and whether
// it has sold out, how many, and into the basket. Sold out: they can ask to be told when it is back.
import {
  descriptionParagraphs,
  type ItemOnSale,
  type PriceForMe,
  pickMax,
  priceForMe,
  type ShopHooks,
  stockLabel,
  type VariantOnSale,
} from "@composable-os/pack-shop/client";
import { t } from "@composable-os/pack-shop/messages";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Button } from "../native-base/button.tsx";
import { List } from "../native-base/list.tsx";
import { OptionRow } from "../native-base/option-row.tsx";
import { Photo } from "../native-base/photo.tsx";
import { QuantityRow } from "../native-base/quantity-row.tsx";
import { Text } from "../native-base/text.tsx";
import { Page } from "../shop-native-parts/page.tsx";

const versionOf = (item: ItemOnSale, variant: VariantOnSale) =>
  variant.values.filter(Boolean).join(" / ") || variant.name || item.name || "";

export function ItemPage({
  shop,
  item,
  prices,
  mediaUrl,
  inBasket,
  back,
  onBack,
  onAdd,
}: {
  shop: Pick<ShopHooks, "useWanted" | "useTellMe">;
  item: ItemOnSale;
  prices: readonly PriceForMe[];
  mediaUrl: (id: string, width: number) => string;
  /** How many of a version the basket has already. */
  inBasket: (variantId: string) => number;
  back: string;
  onBack: () => void;
  onAdd: (variant: VariantOnSale, quantity: number, max: number, what: string) => void;
}) {
  const first = item.variants.find((v) => v.stock.status !== "sold_out") ?? item.variants[0];
  const [picked, setPicked] = useState(first?.id);
  const [quantity, setQuantity] = useState(1);
  const [problem, setProblem] = useState<string | null>(null);
  const wanted = shop.useWanted();
  const tell = shop.useTellMe();
  const variant = item.variants.find((v) => v.id === picked) ?? first;
  if (!variant) return null;
  const several = item.variants.length > 1;
  const costs = (v: VariantOnSale) =>
    priceForMe(
      v.price,
      prices.find((p) => p.id === v.id),
      item.currency,
    );
  const cost = costs(variant);
  const max = pickMax(variant);
  const room = Math.max(0, max - inBasket(variant.id));
  const many = Math.min(quantity, Math.max(room, 1));
  const picture = item.pictures[0];
  const soldOut = variant.stock.status === "sold_out";
  const told = wanted.data?.variants.includes(variant.id) ?? false;
  const what = several ? `${item.name}, ${versionOf(item, variant)}` : (item.name ?? "");

  async function toggle(on: boolean) {
    if (!variant) return;
    setProblem(null);
    try {
      await tell.mutateAsync({ variant: variant.id, on });
      await wanted.refetch?.();
    } catch {
      setProblem(t("shop.tellMeFailed"));
    }
  }

  const foot = soldOut ? (
    <Button
      size="large"
      quiet={told}
      label={t(told ? "shop.stopTelling" : "shop.tellMe")}
      busy={tell.isPending || wanted.isPending}
      onPress={() => void toggle(!told)}
    />
  ) : (
    <Button
      size="large"
      label={t("shop.add")}
      disabled={room === 0}
      onPress={() => onAdd(variant, many, max, what)}
    />
  );
  return (
    <Page
      back={back}
      onBack={onBack}
      title={item.name ?? ""}
      line={[cost.price, cost.mine].filter(Boolean).join(" · ")}
      problem={problem}
      footLine={
        soldOut ? t(told ? "shop.telling" : "shop.soldOut") : room === 0 ? t("shop.maxed") : null
      }
      foot={foot}
    >
      {picture ? (
        <View style={styles.picture}>
          <Photo uri={mediaUrl(picture.media, 960)} label={picture.alt} />
        </View>
      ) : null}
      {several ? (
        <List>
          {item.variants.map((v, i) => {
            const { price, mine } = costs(v);
            return (
              <OptionRow
                key={v.id}
                divider={i > 0}
                title={versionOf(item, v)}
                detail={[price, mine, stockLabel(v.stock)].filter(Boolean).join(" · ")}
                selected={v.id === variant.id}
                onPress={() => {
                  setPicked(v.id);
                  setQuantity(1);
                  setProblem(null);
                }}
              />
            );
          })}
        </List>
      ) : stockLabel(variant.stock) && !soldOut ? (
        <Text>{stockLabel(variant.stock)}</Text>
      ) : null}
      {!soldOut && room > 1 ? (
        <List>
          <QuantityRow
            title={t("shop.quantity")}
            hasDetail={false}
            value={many}
            stepperLabel={t("shop.quantity")}
            stepperOnChange={(next) => setQuantity(Math.min(Math.max(1, next), room))}
          />
        </List>
      ) : null}
      {descriptionParagraphs(item.description).map((words) => (
        <Text key={words}>{words}</Text>
      ))}
    </Page>
  );
}

const styles = StyleSheet.create({
  picture: { width: "100%", aspectRatio: 4 / 3 },
});
