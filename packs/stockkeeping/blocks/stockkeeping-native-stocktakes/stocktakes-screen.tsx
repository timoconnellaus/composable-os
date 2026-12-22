// Stocktakes on the phone (stage 105 step 4): the stocktakes not finished and those finished, a
// new one for a place, counting it part by part on a keypad, the differences, finishing and the
// finish's undo. Every number and every rule is the host's and the pack's tools'
// (x.stockkeeping.stocktakes, places, startStocktake, stocktake, count, finishStocktake,
// undoFinish); this draws their answers and their refusals.
//
// While a place is counted the list shows no recorded number: a count is what was found, not
// what was expected.

import {
  type CountLine,
  differenceWords,
  finishedWords,
  leftWords,
  movedWords,
  notCountedWords,
  notSentWords,
  placeLine,
  progressWords,
  recordedCountedWords,
  refusalWords,
  resultWords,
  rowLine,
  type StockHooks,
  type StocktakeDetail,
  type StocktakeRow,
  sameWords,
  shortAndOver,
  startedWords,
  stocktakeTitle,
  undoUntilWords,
} from "@composable-os/pack-stockkeeping/client";
import { useState } from "react";
import { View } from "react-native";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { EmptyState } from "../native-base/empty-state.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { ItemRow } from "../native-base/item-row.tsx";
import { Banner, Notice } from "../native-base/notice.tsx";
import { OptionRow } from "../native-base/option-row.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Sheet } from "../native-base/sheet.tsx";
import { StockRow } from "../native-base/stock-row.tsx";
import { Text } from "../native-base/text.tsx";
import { CountingParts, RefusedCounts } from "../stockkeeping-native-parts/counting.tsx";
import {
  type KeptCounts,
  useKeptCounts,
  useRemembered,
} from "../stockkeeping-native-parts/kept.ts";

type Hooks = Pick<
  StockHooks,
  | "useStocktakes"
  | "usePlaces"
  | "useStartStocktake"
  | "useStocktake"
  | "useStockAt"
  | "useCount"
  | "useFinishStocktake"
  | "useUndoFinish"
>;

export function StocktakesScreen({
  stockkeeping: stock,
  kept,
}: {
  stockkeeping: Hooks;
  /** Given, counts are kept on the phone and sent when the host can be reached. */
  kept?: KeptCounts;
}) {
  const list = stock.useStocktakes();
  const listed = useRemembered(kept, "stocktakes", "stocktakes", list);
  const [choosing, setChoosing] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const refetch = () => void list.refetch?.();

  if (openId) {
    return (
      <Stocktake
        // A stocktake that carries on from an undone one is a screen of its own.
        key={openId}
        stock={stock}
        kept={kept}
        stocktakeId={openId}
        onBack={() => {
          setOpenId(null);
          refetch();
        }}
        onCarriedOn={setOpenId}
      />
    );
  }

  const takes = listed.data?.stocktakes ?? [];
  const counting = takes.filter((take) => take.state === "counting");
  const finished = takes.filter((take) => take.state === "finished");
  const row = (take: StocktakeRow, i: number) => {
    const open = take.state === "counting";
    return (
      <ItemRow
        key={take.id}
        divider={i > 0}
        title={take.place.name ?? "Place"}
        detail={rowLine(take)}
        hasStatus
        status={
          open
            ? [progressWords(take), leftWords(take)].filter(Boolean).join(" · ")
            : resultWords(take)
        }
        onPress={() => setOpenId(take.id)}
      />
    );
  };

  return (
    <Screen title="Stocktakes">
      {listed.offline ? <Banner message="No signal. This is the list as last read." /> : null}
      {list.error && !listed.offline ? (
        <Text accessibilityRole="alert">{refusalWords(list.error)}</Text>
      ) : null}
      {list.isPending ? (
        <Text tone="muted" accessibilityRole="progressbar">
          Loading the stocktakes…
        </Text>
      ) : null}
      {listed.data && takes.length === 0 ? (
        <EmptyState
          title="No stocktakes yet"
          action={{ label: "New stocktake", onPress: () => setChoosing(true) }}
        />
      ) : null}
      {counting.length > 0 ? (
        <View>
          <GroupHeading label="Stocktakes not finished" hasCount count={String(counting.length)} />
          {counting.map(row)}
        </View>
      ) : null}
      {finished.length > 0 ? (
        <View>
          <GroupHeading label="Stocktakes finished" hasCount count={String(finished.length)} />
          {finished.map(row)}
        </View>
      ) : null}
      {takes.length > 0 ? <Button label="New stocktake" onPress={() => setChoosing(true)} /> : null}
      <NewStocktake
        stock={stock}
        open={choosing}
        onClose={() => setChoosing(false)}
        onOpen={(id) => {
          setChoosing(false);
          setOpenId(id);
          refetch();
        }}
      />
    </Screen>
  );
}

/** Choosing the place to count. A place with a stocktake not finished opens that one. */
function NewStocktake({
  stock,
  open,
  onClose,
  onOpen,
}: {
  stock: Pick<Hooks, "usePlaces" | "useStartStocktake">;
  open: boolean;
  onClose: () => void;
  onOpen: (stocktakeId: string) => void;
}) {
  const places = stock.usePlaces(open);
  const start = stock.useStartStocktake();
  const [placeId, setPlaceId] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const list = places.data?.places ?? [];
  const chosen = list.find((place) => place.id === placeId) ?? null;

  async function go() {
    if (!chosen) {
      setRefusal("Choose a place");
      return;
    }
    if (chosen.stocktakeId) {
      onOpen(chosen.stocktakeId);
      return;
    }
    try {
      const answer = await start.mutateAsync({ placeId: chosen.id });
      onOpen(answer.stocktakeId);
    } catch (error) {
      setRefusal(refusalWords(error));
    }
  }

  return (
    <Sheet open={open} title="New stocktake" onClose={onClose}>
      {places.error ? <Text accessibilityRole="alert">{refusalWords(places.error)}</Text> : null}
      {places.isPending ? (
        <Text tone="muted" accessibilityRole="progressbar">
          Loading the places…
        </Text>
      ) : null}
      {places.data && list.length === 0 ? <EmptyState title="No stock places yet" /> : null}
      <View accessibilityRole="radiogroup" accessibilityLabel="Place">
        {list.map((place, i) => (
          <OptionRow
            key={place.id}
            divider={i > 0}
            title={place.name ?? "Place"}
            detail={placeLine(place)}
            selected={place.id === placeId}
            onPress={() => {
              setPlaceId(place.id);
              setRefusal(null);
            }}
          />
        ))}
      </View>
      {refusal ? (
        <Text tone="danger" accessibilityRole="alert">
          {refusal}
        </Text>
      ) : null}
      <Button
        label={
          !chosen
            ? "Start counting"
            : chosen.stocktakeId
              ? `Carry on counting ${chosen.name}`
              : `Start counting ${chosen.name}`
        }
        busy={start.isPending}
        onPress={() => void go()}
      />
    </Sheet>
  );
}

function Stocktake({
  stock,
  kept,
  stocktakeId,
  onBack,
  onCarriedOn,
}: {
  stock: Pick<
    Hooks,
    "useStocktake" | "useStockAt" | "useCount" | "useFinishStocktake" | "useUndoFinish"
  >;
  kept: KeptCounts | undefined;
  stocktakeId: string;
  onBack: () => void;
  /** A finish was undone: the counts carry on in this stocktake. */
  onCarriedOn: (stocktakeId: string) => void;
}) {
  const read = stock.useStocktake(stocktakeId);
  const count = stock.useCount();
  const finish = stock.useFinishStocktake();
  const undo = stock.useUndoFinish();
  const [differences, setDifferences] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const counts = useKeptCounts({
    kept,
    read,
    at: { stocktakeId },
    send: (entered) => count.mutateAsync(entered),
  });
  const detail = counts.detail;
  const refused = counts.refused.map((w) => ({
    id: w.id,
    name: w.input.name,
    words: w.refusal ?? "",
  }));

  async function finishIt() {
    try {
      setRefusal(null);
      // Finishing sets the place's stock, so every count must have reached the host first.
      const waiting = await counts.flush(stocktakeId);
      if (waiting > 0) {
        setRefusal(`${notSentWords(waiting)}. Finishing needs signal.`);
        return;
      }
      await finish.mutateAsync({ stocktakeId });
      setDifferences(false);
      void read.refetch?.();
    } catch (error) {
      setRefusal(refusalWords(error));
    }
  }
  async function undoIt() {
    try {
      setRefusal(null);
      const answer = await undo.mutateAsync({ stocktakeId });
      onCarriedOn(answer.stocktakeId);
    } catch (error) {
      setRefusal(refusalWords(error));
    }
  }

  const title = detail ? stocktakeTitle(detail) : "Stocktake";
  const said = refusal ? (
    <Text tone="danger" accessibilityRole="alert">
      {refusal}
    </Text>
  ) : null;

  if (!detail) {
    return (
      <Screen>
        <BackHeader back="Stocktakes" onBack={onBack} title={title} />
        {read.error ? (
          <Text accessibilityRole="alert">{refusalWords(read.error)}</Text>
        ) : (
          <Text tone="muted" accessibilityRole="progressbar">
            Loading the stocktake…
          </Text>
        )}
      </Screen>
    );
  }

  if (detail.state === "finished") {
    return (
      <Screen>
        <BackHeader back="Stocktakes" onBack={onBack} title={title} line={finishedWords(detail)} />
        {detail.undone ? (
          <Banner
            message={`The finish was undone. ${detail.place.name}'s stock went back to what was recorded.`}
          />
        ) : null}
        <RefusedCounts refused={refused} onDismiss={(id) => void counts.dismiss(id)} />
        <Differences detail={detail} />
        {said}
        {detail.undoUntil ? (
          <Notice
            message={`${detail.place.name}'s stocktake finished. Undo until ${undoUntilWords(detail)}`}
            action="Undo"
            onAction={undo.isPending ? undefined : () => void undoIt()}
          />
        ) : null}
      </Screen>
    );
  }

  if (differences) {
    const moved = detail.lines.map(movedWords).filter(Boolean);
    return (
      <Screen>
        <BackHeader
          back="counting"
          onBack={() => setDifferences(false)}
          title={title}
          line="Differences"
        />
        {moved.map((words) => (
          <Banner key={words} tone="attention" message={words} />
        ))}
        <Differences detail={detail} />
        {detail.notCounted.length > 0 ? (
          <Text tone="muted">{notCountedWords(detail.notCounted.length)}</Text>
        ) : null}
        <Text tone="muted">{detail.place.name}'s stock is set to what was counted.</Text>
        {said}
        <Button label="Finish stocktake" busy={finish.isPending} onPress={() => void finishIt()} />
      </Screen>
    );
  }

  return (
    <Screen>
      <BackHeader back="Stocktakes" onBack={onBack} title={title} line={startedWords(detail)} />
      {counts.offline ? <Banner message="No signal. Counts are kept on this phone." /> : null}
      <CountingParts
        detail={detail}
        useFind={stock.useStockAt}
        saving={count.isPending}
        notSent={counts.notSent}
        refused={refused}
        onDismiss={(id) => void counts.dismiss(id)}
        onSave={(entered) => counts.save(entered, stocktakeId)}
        more={(left, counted) =>
          counted > 0 ? (
            <Button
              label="See the differences"
              quiet={left > 0}
              onPress={() => setDifferences(true)}
            />
          ) : null
        }
      />
    </Screen>
  );
}

/** Parts short, parts over and how many are as recorded. */
function Differences({ detail }: { detail: StocktakeDetail }) {
  const { short, over, same } = shortAndOver(detail);
  const row = (line: CountLine, i: number) => (
    <StockRow
      key={line.id}
      divider={i > 0}
      title={line.name ?? "Part"}
      hasMark
      mark={differenceWords(line)}
      hasDetail
      detail={recordedCountedWords(line)}
      quantity={String(line.final)}
      hasUnit={false}
    />
  );
  return (
    <>
      {short.length > 0 ? (
        <View>
          <GroupHeading label="Parts short" hasCount count={String(short.length)} />
          {short.map(row)}
        </View>
      ) : null}
      {over.length > 0 ? (
        <View>
          <GroupHeading label="Parts over" hasCount count={String(over.length)} />
          {over.map(row)}
        </View>
      ) : null}
      {same > 0 ? <Text tone="muted">{sameWords(same, short.length + over.length)}</Text> : null}
    </>
  );
}
