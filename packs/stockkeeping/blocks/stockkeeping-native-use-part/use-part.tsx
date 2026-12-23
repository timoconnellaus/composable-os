// Using a part from the van, on the phone (the crew app's click-through, "Use a part and take
// photos"): the parts a place the person holds has, found by name, one pressed, how many set, and
// used. The host takes them off the place as the use is made (x.stockkeeping.useMine) and puts
// them back on Undo (putBackMine). The list stays open, so a second part is one more press (the
// owner's corrections of 18 December: add several without reopening; search where there is a
// list to pick from).
//
// What the part was used on is another pack's: the screen is told in words (`usedOn`), and tells
// what was used (`onUsed`) and put back (`onPutBack`) so that pack records it. Drawn inside the
// screen it is opened from: it has no screen of its own.
import {
  newCountId,
  noSignal,
  refusalWords,
  type UsePartHooks,
} from "@composable-os/pack-stockkeeping/client";
import { useRef, useState } from "react";
import { View } from "react-native";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { EmptyState } from "../native-base/empty-state.tsx";
import { ItemRow } from "../native-base/item-row.tsx";
import { Banner, Notice } from "../native-base/notice.tsx";
import { OptionRow } from "../native-base/option-row.tsx";
import { PickRow } from "../native-base/pick-row.tsx";
import { SearchField } from "../native-base/search-field.tsx";
import { Sheet } from "../native-base/sheet.tsx";
import { Stepper } from "../native-base/stepper.tsx";
import { Text } from "../native-base/text.tsx";

/** A part taken off a place: what the pack it was used for is told. */
export interface UsedPart {
  useId: string;
  partId: string;
  name: string;
  code: string | null;
  unit: string | null;
  quantity: number;
  place: string;
}

interface Part {
  partId: string;
  name: string | null;
  code: string | null;
  unit: string | null;
  onHand: number;
}

/** "2 Double power point 10 A used from Van 1". */
export const usedWords = (used: Pick<UsedPart, "quantity" | "name" | "place">) =>
  `${used.quantity} ${used.name} used from ${used.place}`;

export function UsePartScreen({
  stockkeeping: stock,
  usedOn,
  on,
  back,
  onBack,
  onUsed,
  onPutBack,
}: {
  stockkeeping: UsePartHooks;
  /** What it is used on, kept on the stock's own record: a job's address. */
  usedOn?: string | undefined;
  /** Said on the button after the number: "on this job". */
  on?: string | undefined;
  /** Where Back goes, in its words: "Parts used". */
  back: string;
  onBack: () => void;
  /** Told once the part is off the place. A rejection is said on the screen. */
  onUsed?: (used: UsedPart) => Promise<unknown> | undefined;
  /** Told once a part is back on the place. */
  onPutBack?: (used: UsedPart) => Promise<unknown> | undefined;
}) {
  const mine = stock.useMyPlaces();
  const use = stock.useUseMine();
  const putBack = stock.usePutBackMine();
  const places = mine.data?.places ?? [];
  const [placeId, setPlaceId] = useState<string | null>(null);
  const place = places.find((p) => p.id === placeId) ?? places[0] ?? null;
  const placeName = place?.name ?? "Your stock";
  const [choosing, setChoosing] = useState(false);
  const [search, setSearch] = useState("");
  const typed = search.trim();
  const held = stock.useMyStockAt(
    place ? { placeId: place.id, ...(typed.length >= 2 ? { search: typed } : {}) } : null,
  );
  const parts: Part[] = held.data?.parts ?? [];

  const [part, setPart] = useState<Part | null>(null);
  const [quantity, setQuantity] = useState(1);
  // One key for one press of Use, sent again if the press is: the part comes off once.
  const key = useRef<string | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [last, setLast] = useState<UsedPart | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const open = (chosen: Part) => {
    key.current = newCountId();
    setRefusal(null);
    setQuantity(1);
    setPart(chosen);
  };
  const take = async () => {
    if (!part || !place || busy || !key.current) return;
    setBusy(true);
    setRefusal(null);
    setFailed(null);
    try {
      const made = await use.mutateAsync({
        placeId: place.id,
        partId: part.partId,
        quantity,
        requestId: key.current,
        ...(usedOn ? { usedOn } : {}),
      });
      const used: UsedPart = {
        useId: made.useId,
        partId: part.partId,
        name: part.name ?? "Part",
        code: part.code,
        unit: part.unit,
        quantity,
        place: placeName,
      };
      setPart(null);
      setLast(used);
      await Promise.resolve(held.refetch?.()).catch(() => undefined);
      try {
        await onUsed?.(used);
      } catch (error) {
        setFailed(refusalWords(error));
      }
    } catch (error) {
      setRefusal(
        noSignal(error) ? "No signal. Try again when you have some." : refusalWords(error),
      );
    }
    setBusy(false);
  };
  const undo = async () => {
    if (!last || busy) return;
    setBusy(true);
    setFailed(null);
    try {
      await putBack.mutateAsync({ useId: last.useId });
      await Promise.resolve(onPutBack?.(last)).catch(() => undefined);
      setLast(null);
      await Promise.resolve(held.refetch?.()).catch(() => undefined);
    } catch (error) {
      setFailed(noSignal(error) ? "No signal. Try again when you have some." : refusalWords(error));
    }
    setBusy(false);
  };

  return (
    <>
      <BackHeader back={back} onBack={onBack} title="Add a part" />
      {mine.error ? (
        noSignal(mine.error) ? (
          <Banner message="No signal" />
        ) : (
          <Text accessibilityRole="alert">{refusalWords(mine.error)}</Text>
        )
      ) : null}
      {mine.isPending ? (
        <Text tone="muted" accessibilityRole="progressbar">
          Loading your stock…
        </Text>
      ) : null}
      {mine.data && places.length === 0 ? <EmptyState title="You hold no stock" /> : null}
      {places.length > 1 ? (
        <PickRow label="From" value={placeName} onPress={() => setChoosing(true)} />
      ) : null}
      {place ? (
        <>
          <SearchField label={`Search ${placeName}`} value={search} onChangeText={setSearch} />
          {held.error ? (
            noSignal(held.error) ? (
              <Banner message="No signal" />
            ) : (
              <Text accessibilityRole="alert">{refusalWords(held.error)}</Text>
            )
          ) : null}
          {held.isPending ? (
            <Text tone="muted" accessibilityRole="progressbar">
              Loading the stock…
            </Text>
          ) : null}
          {held.data && parts.length === 0 ? (
            <EmptyState
              title={
                typed.length >= 2 ? `No part called "${typed}"` : `${placeName} holds no parts`
              }
            />
          ) : null}
          <View>
            {parts.map((row, i) => (
              <ItemRow
                key={row.partId}
                divider={i > 0}
                title={row.name ?? "Part"}
                hasDetail
                detail={
                  row.onHand > 0
                    ? `${row.onHand}${row.unit ? ` ${row.unit.toLowerCase()}` : ""} in ${placeName}`
                    : `None in ${placeName}`
                }
                {...(row.onHand > 0 ? { onPress: () => open(row) } : {})}
              />
            ))}
          </View>
        </>
      ) : null}
      {failed ? <Notice tone="failed" message={failed} hasAction={false} /> : null}
      {last ? (
        <Notice message={usedWords(last)} action="Undo" onAction={() => void undo()} />
      ) : null}

      <Sheet open={choosing} title="From" onClose={() => setChoosing(false)}>
        {places.map((p, i) => (
          <OptionRow
            key={p.id}
            title={p.name ?? "Place"}
            selected={p.id === place?.id}
            divider={i > 0}
            onPress={() => {
              setPlaceId(p.id);
              setChoosing(false);
            }}
          />
        ))}
      </Sheet>
      <Sheet open={part !== null} title={part?.name ?? ""} onClose={() => setPart(null)}>
        <Stepper
          size="large"
          label={part?.name ?? "Part"}
          value={quantity}
          onChange={setQuantity}
          min={1}
          max={part?.onHand ?? 1}
          caption={`${part?.onHand ?? 0} in ${placeName}`}
        />
        {refusal ? <Text accessibilityRole="alert">{refusal}</Text> : null}
        <Button
          label={on ? `Use ${quantity} ${on}` : `Use ${quantity}`}
          size="large"
          busy={busy}
          onPress={() => void take()}
        />
      </Sheet>
    </>
  );
}
