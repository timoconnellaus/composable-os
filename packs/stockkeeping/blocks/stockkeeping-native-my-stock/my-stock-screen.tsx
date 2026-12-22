// My stock, on the phone (stage 105 step 4): the stock places a person holds (their van), what
// each has in it, and counting it when a stocktake of it is open. A holder neither starts nor
// finishes a stocktake: those are the storeperson's. Which places are theirs, what they may read
// and every refusal are the pack's tools' (x.stockkeeping.myPlaces, myStockAt, myStocktake,
// countMine).

import {
  type MyStockHooks,
  refusalWords,
  startedWords,
  stocktakeTitle,
} from "@composable-os/pack-stockkeeping/client";
import { useState } from "react";
import { View } from "react-native";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { EmptyState } from "../native-base/empty-state.tsx";
import { ItemRow } from "../native-base/item-row.tsx";
import { Screen } from "../native-base/screen.tsx";
import { StockRow } from "../native-base/stock-row.tsx";
import { Text } from "../native-base/text.tsx";
import { CountingParts } from "../stockkeeping-native-parts/counting.tsx";

type Hooks = MyStockHooks;

export function MyStockScreen({ stockkeeping: stock }: { stockkeeping: Hooks }) {
  const mine = stock.useMyPlaces();
  const [placeId, setPlaceId] = useState<string | null>(null);
  const places = mine.data?.places ?? [];
  // Someone with one van opens straight on it.
  const only = places.length === 1 ? places[0] : undefined;
  const place = places.find((p) => p.id === placeId) ?? only ?? null;

  if (place) {
    return (
      <Place
        stock={stock}
        place={place}
        onBack={
          only
            ? null
            : () => {
                setPlaceId(null);
                void mine.refetch?.();
              }
        }
      />
    );
  }
  return (
    <Screen title="My stock">
      {mine.error ? <Text accessibilityRole="alert">{refusalWords(mine.error)}</Text> : null}
      {mine.isPending ? (
        <Text tone="muted" accessibilityRole="progressbar">
          Loading your stock…
        </Text>
      ) : null}
      {mine.data && places.length === 0 ? <EmptyState title="You hold no stock" /> : null}
      <View>
        {places.map((p, i) => (
          <ItemRow
            key={p.id}
            divider={i > 0}
            title={p.name ?? "Place"}
            hasDetail={Boolean(p.stocktakeId)}
            detail={p.stocktakeId ? "Stocktake not finished" : ""}
            onPress={() => setPlaceId(p.id)}
          />
        ))}
      </View>
    </Screen>
  );
}

/** One place the person holds: its stocktake to count when one is open, else what it holds. */
function Place({
  stock,
  place,
  onBack,
}: {
  stock: Pick<Hooks, "useMyStockAt" | "useMyStocktake" | "useCountMine">;
  place: { id: string; name: string | null };
  /** Back to the person's places; null when this is their only one. */
  onBack: (() => void) | null;
}) {
  const take = stock.useMyStocktake(place.id);
  const count = stock.useCountMine();
  const [counting, setCounting] = useState(false);
  const detail = take.data?.stocktake ?? null;
  const held = stock.useMyStockAt(counting && detail ? null : { placeId: place.id });
  const name = place.name ?? "Place";

  if (counting && detail) {
    return (
      <Screen>
        <BackHeader
          back={name}
          onBack={() => setCounting(false)}
          title={stocktakeTitle(detail)}
          line={startedWords(detail)}
        />
        <CountingParts
          detail={detail}
          useFind={stock.useMyStockAt}
          saving={count.isPending}
          onSave={async (entered) => {
            await count.mutateAsync({ stocktakeId: detail.id, ...entered });
            void take.refetch?.();
          }}
        />
      </Screen>
    );
  }

  const parts = held.data?.parts ?? [];
  return (
    <Screen title={onBack ? undefined : name}>
      {onBack ? <BackHeader back="My stock" onBack={onBack} title={name} /> : null}
      {take.error ? <Text accessibilityRole="alert">{refusalWords(take.error)}</Text> : null}
      {detail ? <Button label={`Count ${name}`} onPress={() => setCounting(true)} /> : null}
      {held.error ? <Text accessibilityRole="alert">{refusalWords(held.error)}</Text> : null}
      {held.isPending ? (
        <Text tone="muted" accessibilityRole="progressbar">
          Loading the stock…
        </Text>
      ) : null}
      {held.data && parts.length === 0 ? (
        <EmptyState title="This place holds no parts yet" />
      ) : null}
      <View>
        {parts.map((part, i) => (
          <StockRow
            key={part.partId}
            divider={i > 0}
            title={part.name ?? "Part"}
            hasMark={false}
            hasDetail={Boolean(part.code)}
            detail={part.code ?? ""}
            quantity={String(part.onHand)}
            hasUnit={Boolean(part.unit)}
            unit={part.unit ?? ""}
          />
        ))}
      </View>
    </Screen>
  );
}
