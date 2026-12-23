// Using a part from the van, on the phone (the crew app's click-through, "Use a part and take
// photos"): the parts a place the person holds has, found by name, one pressed, how many set, and
// used. The host takes them off the place as the use is made (x.stockkeeping.useMine) and puts
// them back on Undo (putBackMine); each part used while the list is open keeps its Undo. The
// list stays open, so a second part is one more press (the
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
  /** Told once the part is off the place. A rejection is said on the screen, with Try again:
   * it is told again with the same `useId`, so it must be safe to hear twice. */
  onUsed?: (used: UsedPart) => Promise<unknown> | undefined;
  /** Told before a part goes back on the place. A rejection is said and the part stays used. */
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
  // One key for one use of a part from a place, kept until the host has answered it: sent
  // again after a lost answer (the sheet closed and opened too), the part comes off once.
  const attempts = useRef(new Map<string, { key: string; quantity: number }>());
  const [refusal, setRefusal] = useState<string | null>(null);
  // What was used while this list is open, newest first, each with its Undo. `waiting` is why
  // the pack it was used for does not have it yet.
  const [recent, setRecent] = useState<(UsedPart & { waiting: string | null })[]>([]);
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const why = (error: unknown) =>
    noSignal(error) ? "No signal. Try again when you have some." : refusalWords(error);

  const open = (chosen: Part) => {
    setRefusal(null);
    setQuantity(attempts.current.get(`${place?.id}|${chosen.partId}`)?.quantity ?? 1);
    setPart(chosen);
  };
  /** Tells the pack the part was used for; a rejection waits on the screen to be sent again. */
  const tell = async (used: UsedPart) => {
    let waiting: string | null = null;
    try {
      await onUsed?.(used);
    } catch (error) {
      waiting = why(error);
    }
    setRecent((all) => all.map((u) => (u.useId === used.useId ? { ...u, waiting } : u)));
  };
  const take = async () => {
    if (!part || !place || busy) return;
    const at = `${place.id}|${part.partId}`;
    const key = attempts.current.get(at)?.key ?? newCountId();
    attempts.current.set(at, { key, quantity });
    setBusy(true);
    setRefusal(null);
    setFailed(null);
    try {
      const made = await use.mutateAsync({
        placeId: place.id,
        partId: part.partId,
        quantity,
        requestId: key,
        ...(usedOn ? { usedOn } : {}),
      });
      attempts.current.delete(at);
      const used: UsedPart = {
        useId: made.useId,
        partId: part.partId,
        name: part.name ?? "Part",
        code: part.code,
        unit: part.unit,
        // The host's number: an earlier press that got through is the one that counts.
        quantity: made.quantity,
        place: placeName,
      };
      setPart(null);
      setRecent((all) => [
        { ...used, waiting: null },
        ...all.filter((u) => u.useId !== used.useId),
      ]);
      await tell(used);
      await Promise.resolve(held.refetch?.()).catch(() => undefined);
    } catch (error) {
      setRefusal(why(error));
    }
    setBusy(false);
  };
  const again = async (used: UsedPart) => {
    if (busy) return;
    setBusy(true);
    await tell(used);
    setBusy(false);
  };
  const undo = async (used: UsedPart) => {
    if (busy) return;
    setBusy(true);
    setFailed(null);
    try {
      // Off what it was used for first: if that is refused, the part stays used on both.
      await onPutBack?.(used);
      await putBack.mutateAsync({ useId: used.useId });
      setRecent((all) => all.filter((u) => u.useId !== used.useId));
      await Promise.resolve(held.refetch?.()).catch(() => undefined);
    } catch (error) {
      setFailed(why(error));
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
      {held.data?.nextCursor ? <Text tone="muted">Search to find more parts</Text> : null}
      {failed ? <Notice tone="failed" message={failed} hasAction={false} /> : null}
      {recent.map((used) => (
        <View key={used.useId}>
          {used.waiting ? (
            <Notice
              tone="failed"
              message={used.waiting}
              action="Try again"
              onAction={() => void again(used)}
            />
          ) : null}
          <Notice message={usedWords(used)} action="Undo" onAction={() => void undo(used)} />
        </View>
      ))}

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
