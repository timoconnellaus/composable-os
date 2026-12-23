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
  countRefused,
  newCountId,
  noSignal,
  refusalWords,
  type UsePartHooks,
} from "@composable-os/pack-stockkeeping/client";
import { useEffect, useRef, useState } from "react";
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

/** A press of Use the host has not answered: its key is sent again until it has. */
interface Attempt {
  key: string;
  placeId: string;
  place: string;
  part: Part;
  quantity: number;
  /** Sent, and no answer came: the part may be off the place. */
  unanswered: boolean;
}
/** A part used, while it can still be put back or is owed to what it was used for. */
interface Recent extends UsedPart {
  /** Until when it can be put back (ms). */
  until: number;
  /** Why the pack it was used for does not have it yet. */
  waiting: string | null;
  /** Undo was pressed: only Undo goes on from here. */
  undoing: boolean;
  /** Undo took it off what it was used for and the place then refused it: said, and left. */
  stuck: string | null;
}
interface Kept {
  attempts: Attempt[];
  recent: Recent[];
}
/** Where the picker keeps what must outlive it: a ref of the screen that opens it. */
export interface UsePartKept {
  current: unknown;
}
/** Undo is not offered this close to the end of the time the host allows. */
const UNDO_MARGIN_MS = 30_000;

export function UsePartScreen({
  stockkeeping: stock,
  usedOn,
  on,
  back,
  onBack,
  onUsed,
  onPutBack,
  kept,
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
  /** A ref the opening screen keeps while the picker is closed (`useRef(null)`), so a press not
   * yet answered and the parts just used are still here when it opens again. Without one, they
   * last as long as this screen. */
  kept?: UsePartKept | undefined;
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

  const own = useRef<unknown>(null);
  const holder = kept ?? own;
  if (!holder.current) holder.current = { attempts: [], recent: [] } satisfies Kept;
  const memory = holder.current as Kept;
  const [, redraw] = useState(0);
  const change = (edit: (memory: Kept) => void) => {
    edit(memory);
    redraw((n) => n + 1);
  };

  const [part, setPart] = useState<Part | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const why = (error: unknown) =>
    noSignal(error) ? "No signal. Try again when you have some." : refusalWords(error);
  const attemptOf = (partId: string) =>
    memory.attempts.find((a) => a.placeId === place?.id && a.part.partId === partId);

  const open = (chosen: Part) => {
    setRefusal(null);
    setQuantity(attemptOf(chosen.partId)?.quantity ?? 1);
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
    change((m) => {
      m.recent = m.recent.map((u) => (u.useId === used.useId ? { ...u, waiting } : u));
    });
  };
  const send = async (attempt: Attempt, from: "sheet" | "notice" = "sheet") => {
    if (busy) return;
    setBusy(true);
    setRefusal(null);
    setFailed(null);
    const forget = (m: Kept) => {
      m.attempts = m.attempts.filter((a) => a.key !== attempt.key);
    };
    try {
      const made = await use.mutateAsync({
        placeId: attempt.placeId,
        partId: attempt.part.partId,
        quantity: attempt.quantity,
        requestId: attempt.key,
        ...(usedOn ? { usedOn } : {}),
      });
      const used: UsedPart = {
        useId: made.useId,
        partId: attempt.part.partId,
        name: attempt.part.name ?? "Part",
        code: attempt.part.code,
        unit: attempt.part.unit,
        // The host's number: an earlier press that got through is the one that counts.
        quantity: made.quantity,
        place: attempt.place,
      };
      change((m) => {
        forget(m);
        m.recent = [
          {
            ...used,
            until: Date.parse(made.putBackUntil),
            waiting: null,
            undoing: false,
            stuck: null,
          },
          ...m.recent.filter((u) => u.useId !== used.useId),
        ];
      });
      setPart((shown) => (shown?.partId === attempt.part.partId ? null : shown));
      await tell(used);
      await Promise.resolve(held.refetch?.()).catch(() => undefined);
    } catch (error) {
      // Turned down, nothing came off the place and the next press is a new one. With no
      // answer the part may be off it: the same key is sent until the host says.
      const judged = countRefused(error);
      if (judged) change(forget);
      else {
        change((m) => {
          m.attempts = m.attempts.map((a) =>
            a.key === attempt.key ? { ...a, unanswered: true } : a,
          );
        });
      }
      // Said where the press was: in the sheet, or on the list with the part named.
      if (from === "sheet") setRefusal(why(error));
      else {
        setFailed(
          judged
            ? `${attempt.quantity} ${attempt.part.name ?? "Part"} was not used. ${why(error)}`
            : why(error),
        );
      }
    }
    setBusy(false);
  };
  const take = () => {
    if (!part || !place || busy) return;
    const attempt: Attempt = {
      key: attemptOf(part.partId)?.key ?? newCountId(),
      placeId: place.id,
      place: placeName,
      part,
      quantity,
      unanswered: false,
    };
    change((m) => {
      m.attempts = [...m.attempts.filter((a) => a.key !== attempt.key), attempt];
    });
    void send(attempt);
  };
  const again = async (used: Recent) => {
    if (busy || used.undoing) return;
    setBusy(true);
    await tell(used);
    setBusy(false);
  };
  const canUndo = (used: Recent) => Date.now() < used.until - UNDO_MARGIN_MS;
  const undo = async (used: Recent) => {
    if (busy) return;
    // One already begun goes on past its time: the host answers a put-back that landed.
    if (!used.undoing && !canUndo(used)) {
      redraw((n) => n + 1);
      return;
    }
    setBusy(true);
    setFailed(null);
    const set = (undoing: boolean) =>
      change((m) => {
        m.recent = m.recent.map((u) => (u.useId === used.useId ? { ...u, undoing } : u));
      });
    const drop = (m: Kept) => {
      m.recent = m.recent.filter((u) => u.useId !== used.useId);
    };
    const notBack = `${used.quantity} ${used.name} is not back in ${used.place}`;
    try {
      // Off what it was used for first: if that is refused, the part stays used on both.
      set(true);
      await onPutBack?.(used);
    } catch (error) {
      // Turned down, it is as it was. With no answer it may be off already: only Undo goes on.
      if (countRefused(error)) set(used.undoing);
      setFailed(why(error));
      setBusy(false);
      return;
    }
    try {
      await putBack.mutateAsync({ useId: used.useId });
      change(drop);
      await Promise.resolve(held.refetch?.()).catch(() => undefined);
    } catch (error) {
      // Off what it was used for and refused by the place: kept on the list, so it is still
      // said when the picker is opened again.
      if (countRefused(error)) {
        const stuck = `${notBack}. ${refusalWords(error)}`;
        change((m) => {
          m.recent = m.recent.map((u) => (u.useId === used.useId ? { ...u, stuck } : u));
        });
      } else setFailed(why(error));
    }
    setBusy(false);
  };
  const unanswered = memory.attempts.filter(
    (a) => a.unanswered && !(part && a.part.partId === part.partId && a.placeId === place?.id),
  );
  const recent = memory.recent.filter((u) => u.undoing || u.waiting || canUndo(u));
  // Opened again: a part still owed to what it was used for is told once more, since the
  // screen that opened the picker may have sent it meanwhile. Safe to hear twice.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, as the picker opens.
  useEffect(() => {
    for (const used of memory.recent) if (used.waiting && !used.undoing) void tell(used);
  }, []);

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
      {unanswered.map((attempt) => (
        <Notice
          key={attempt.key}
          tone="failed"
          message={`No signal when you used ${attempt.quantity} ${attempt.part.name ?? "Part"}`}
          action="Try again"
          onAction={() => void send(attempt, "notice")}
        />
      ))}
      {recent.map((used) => (
        <View key={used.useId}>
          {used.stuck ? (
            <Notice tone="failed" message={used.stuck} hasAction={false} />
          ) : used.undoing ? (
            busy ? null : (
              <Notice
                tone="failed"
                message={`${used.quantity} ${used.name} is not back in ${used.place} yet`}
                action="Try again"
                onAction={() => void undo(used)}
              />
            )
          ) : (
            <>
              {used.waiting ? (
                <Notice
                  tone="failed"
                  message={used.waiting}
                  action="Try again"
                  onAction={() => void again(used)}
                />
              ) : null}
              {canUndo(used) ? (
                <Notice message={usedWords(used)} action="Undo" onAction={() => void undo(used)} />
              ) : null}
            </>
          )}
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
      <Sheet
        open={part !== null}
        title={part?.name ?? ""}
        onClose={() => {
          if (!busy) setPart(null);
        }}
      >
        <Stepper
          size="large"
          label={part?.name ?? "Part"}
          value={quantity}
          onChange={setQuantity}
          min={1}
          max={Math.max(part?.onHand ?? 1, quantity)}
          caption={`${part?.onHand ?? 0} in ${placeName}`}
        />
        {refusal ? <Text accessibilityRole="alert">{refusal}</Text> : null}
        <Button
          label={on ? `Use ${quantity} ${on}` : `Use ${quantity}`}
          size="large"
          busy={busy}
          onPress={take}
        />
      </Sheet>
    </>
  );
}
