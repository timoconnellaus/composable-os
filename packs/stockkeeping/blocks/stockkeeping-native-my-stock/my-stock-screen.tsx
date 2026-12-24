// My stock, on the phone (stage 105 step 4): the stock places a person holds (their van), what
// each has in it, and counting it when a stocktake of it is open. A holder neither starts nor
// finishes a stocktake: those are the storeperson's. Which places are theirs, what they may read
// and every refusal are the pack's tools' (x.stockkeeping.myPlaces, myStockAt, myStocktake,
// countMine). Given the transfer hooks too, the place's screen carries its moving stock: the load
// list, what it is asked to send and what it has sent (moving.tsx).

import {
  type MyStockHooks,
  noSignal,
  refusalWords,
  startedWords,
  stocktakeTitle,
} from "@composable-os/pack-stockkeeping/client";
import { type ReactNode, useState } from "react";
import { View } from "react-native";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { EmptyState } from "../native-base/empty-state.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { ItemRow } from "../native-base/item-row.tsx";
import { Banner } from "../native-base/notice.tsx";
import { Screen } from "../native-base/screen.tsx";
import { StockRow } from "../native-base/stock-row.tsx";
import { Text } from "../native-base/text.tsx";
import { CountingParts } from "../stockkeeping-native-parts/counting.tsx";
import {
  type KeptCounts,
  useKeptCounts,
  useRemembered,
} from "../stockkeeping-native-parts/kept.ts";
import { type MovingHooks, MovingStock } from "./moving.tsx";

type Hooks = MyStockHooks & Partial<MovingHooks>;
const movingOf = (stock: Partial<MovingHooks>): MovingHooks | null =>
  stock.useMyTransfers &&
  stock.useSendMine &&
  stock.useUndoSendMine &&
  stock.useReceiveMine &&
  stock.useUndoReceiveMine &&
  stock.useCancelMine &&
  stock.usePartsToAsk &&
  stock.useAskMine &&
  stock.useCancelAskMine
    ? (stock as MovingHooks)
    : null;

export function MyStockScreen({
  stockkeeping: stock,
  kept,
}: {
  stockkeeping: Hooks;
  /** Given, counts are kept on the phone and sent when the host can be reached. */
  kept?: KeptCounts;
}) {
  const mine = stock.useMyPlaces();
  const [placeId, setPlaceId] = useState<string | null>(null);
  const listed = useRemembered(kept, "myPlaces", "places", mine);
  const places = listed.data?.places ?? [];
  // Someone with one van opens straight on it.
  const only = places.length === 1 ? places[0] : undefined;
  const place = places.find((p) => p.id === placeId) ?? only ?? null;

  if (place) {
    return (
      <Place
        stock={stock}
        kept={kept}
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
      {mine.error && !listed.offline ? (
        <Text accessibilityRole="alert">{refusalWords(mine.error)}</Text>
      ) : null}
      {mine.isPending ? (
        <Text tone="muted" accessibilityRole="progressbar">
          Loading your stock…
        </Text>
      ) : null}
      {listed.data && places.length === 0 ? <EmptyState title="You hold no stock" /> : null}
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
  kept,
  place,
  onBack,
}: {
  stock: Pick<Hooks, "useMyStockAt" | "useMyStocktake" | "useCountMine" | keyof MovingHooks>;
  kept: KeptCounts | undefined;
  place: { id: string; name: string | null; kind?: string | null };
  /** Back to the person's places; null when this is their only one. */
  onBack: (() => void) | null;
}) {
  const take = stock.useMyStocktake(place.id);
  const count = stock.useCountMine();
  const [counting, setCounting] = useState(false);
  const counts = useKeptCounts({
    kept,
    read: { data: take.data?.stocktake, error: take.error, refetch: take.refetch },
    at: { placeId: place.id },
    send: (entered) => count.mutateAsync(entered),
  });
  const detail = counts.detail;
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
        {counts.offline ? <Banner message="No signal. Counts are kept on this phone." /> : null}
        <CountingParts
          detail={detail}
          useFind={stock.useMyStockAt}
          saving={count.isPending}
          notSent={counts.notSent}
          refused={counts.refused.map((w) => ({
            id: w.id,
            name: w.input.name,
            words: w.refusal ?? "",
          }))}
          onDismiss={counts.dismiss}
          onSave={(entered) => counts.save(entered, detail.id)}
        />
      </Screen>
    );
  }

  const parts = held.data?.parts ?? [];
  const moving = movingOf(stock);
  const screen = (rows: ReactNode) => (
    <Screen title={onBack ? undefined : name}>
      {onBack ? <BackHeader back="My stock" onBack={onBack} title={name} /> : null}
      {take.error && !noSignal(take.error) ? (
        <Text accessibilityRole="alert">{refusalWords(take.error)}</Text>
      ) : null}
      {detail ? <Button label={`Count ${name}`} onPress={() => setCounting(true)} /> : null}
      {rows}
      {noSignal(held.error) ? (
        <Banner message="No signal" />
      ) : held.error ? (
        <Text accessibilityRole="alert">{refusalWords(held.error)}</Text>
      ) : null}
      {held.isPending ? (
        <Text tone="muted" accessibilityRole="progressbar">
          Loading the stock…
        </Text>
      ) : null}
      {held.data && parts.length === 0 ? (
        <EmptyState title="This place holds no parts yet" />
      ) : null}
      {moving && parts.length ? <GroupHeading label={`Parts in ${name}`} /> : null}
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
  if (!moving) return screen(null);
  return (
    <MovingStock
      stock={moving}
      place={place}
      counting={Boolean(detail)}
      onMoved={() => void held.refetch?.()}
    >
      {screen}
    </MovingStock>
  );
}
