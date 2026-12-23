// Stock (stage 105 step 3): every part with how many each place holds and the total, a search,
// and one part opened beside the page to record its opening stock at a place or correct it. The
// numbers are the host's (x.stockkeeping.stockList); an opening stock and a correction are the
// host's own operations (stock.opening, stock.adjust), which it gives only to whoever may change
// stock, so this shows its refusal and decides nothing.
//
// Below minimum (ADR 1890): the parts a place holds fewer of than its minimum, each with "Move
// stock in" (move-in.tsx), which asks for a transfer from another place. What was just asked for
// is said at the top with Undo, which cancels the transfer while it has not been sent.

import {
  belowWords,
  byPlaceWords,
  changedTo,
  changedWords,
  countWords,
  heldAt,
  movingWords,
  namesOf,
  needs,
  PART_OBJECT,
  partAt,
  placesBelow,
  refusalReason,
  refusalRule,
  refusalWords,
  type StockChangeHooks,
  type StockList,
  type StockListPart,
  type StockScreenHooks,
  type Transfer,
  totalWords,
  transferItems,
} from "@composable-os/pack-stockkeeping/client";
import { useState } from "react";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "../ui-alert/alert.tsx";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { Field, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { ItemSheet } from "../ui-item-sheet/item-sheet.tsx";
import { QueueGroup, WorkRow } from "../ui-queue/queue.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";
import { MoveStockIn } from "./move-in.tsx";

type Stock = StockScreenHooks;

/** Each place a part is below its minimum at: one row of the list below minimum. */
function rowsBelow(list: Pick<StockList, "parts" | "places">) {
  return list.parts.flatMap((part) =>
    placesBelow(part, list.places).map((place) => ({ part, place, at: partAt(part, place.id) })),
  );
}

/** Every place's number of a part, none included: "Warehouse: 14 · Van 2: none". */
const everyPlace = (part: StockListPart, places: StockList["places"]) =>
  places
    .map((place) => `${place.name ?? "Place"}: ${countWords(heldAt(part, place.id)).toLowerCase()}`)
    .join(" · ");

export function Stock({ stockkeeping: stock }: { stockkeeping: Stock }) {
  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [view, setView] = useState<"all" | "below">("all");
  const [moveIn, setMoveIn] = useState<{ partId: string; toId: string } | null>(null);
  // The transfer just asked for, said at the top with its Undo.
  const [asked, setAsked] = useState<Transfer | null>(null);
  const [undoRefusal, setUndoRefusal] = useState<string | null>(null);
  const term = search.trim();
  const list = stock.useStockList(term.length >= 2 ? { search: term } : {});
  const cancel = stock.useCancelTransfer();
  const staff = stock.useStaff?.().data?.items;

  if (list.error) return <FieldError>{refusalWords(list.error)}</FieldError>;
  const data = list.data;
  const parts = data?.parts ?? [];
  const open = parts.find((part) => part.partId === openId) ?? null;
  const below = data ? rowsBelow(data) : [];
  const moving = moveIn ? (parts.find((part) => part.partId === moveIn.partId) ?? null) : null;

  async function undo() {
    if (!asked) return;
    setUndoRefusal(null);
    try {
      await cancel.mutateAsync({ transferId: asked.id });
      setAsked(null);
    } catch (error) {
      // Sent already: its parts have left the place, so it is not taken back from here.
      setUndoRefusal(
        refusalRule(error) === "already_sent"
          ? `${refusalWords(error)}. To put the parts back in ${asked.from.name ?? "the place they left"}, cancel it in Transfers.`
          : refusalWords(error),
      );
      if (refusalRule(error)) setAsked(null);
    }
    void list.refetch?.();
  }
  const sender = asked ? namesOf(asked.sendBy, staff) : null;

  return (
    <div className="flex flex-col gap-6">
      {asked && (
        <Alert>
          <AlertTitle>
            Transfer asked for: {transferItems(asked)} from {asked.from.name} to {asked.to.name}
          </AlertTitle>
          {sender && <AlertDescription>{sender} to send</AlertDescription>}
          <AlertAction>
            <Button
              variant="outline"
              size="sm"
              disabled={cancel.isPending}
              onClick={() => void undo()}
            >
              Undo
            </Button>
          </AlertAction>
        </Alert>
      )}
      {undoRefusal && <FieldError>{undoRefusal}</FieldError>}
      <Field className="max-w-sm">
        <FieldLabel>Find a part</FieldLabel>
        <Input value={search} onChange={(event) => setSearch(event.target.value)} />
      </Field>
      {data && (
        <ToggleGroup
          type="single"
          variant="outline"
          aria-label="Show"
          value={view}
          onValueChange={(next: string) => next && setView(next === "below" ? "below" : "all")}
        >
          <ToggleGroupItem value="all">All places</ToggleGroupItem>
          <ToggleGroupItem value="below">Below minimum · {below.length}</ToggleGroupItem>
        </ToggleGroup>
      )}
      {!data ? (
        <p aria-busy="true">Loading the stock…</p>
      ) : parts.length === 0 ? (
        <EmptyState title={term.length >= 2 ? "No part with that name" : "No parts yet"} />
      ) : view === "below" ? (
        below.length === 0 ? (
          <EmptyState title="Nothing is below minimum" />
        ) : (
          <QueueGroup
            tone="attention"
            label="Below minimum"
            count={below.length}
            rows={below.map(({ part, place, at }, i) => (
              <WorkRow
                key={`${part.partId}|${place.id}`}
                divider={i > 0}
                className="self-stretch"
                title={part.name ?? "Part"}
                hasAttention
                attention={[belowWords(place.name, at), movingWords(at)]
                  .filter(Boolean)
                  .join(" · ")}
                hasLine
                line={everyPlace(part, data.places)}
                fact1={totalWords(part)}
                hasFact2
                fact2={part.unit ?? ""}
                hasFact3={false}
                // Enough is already on its way: nothing more to ask for.
                hasAction={needs(at) > 0}
                action={
                  <Button
                    size="sm"
                    aria-label={`Move stock in: ${part.name ?? "part"}, ${place.name ?? "place"}`}
                    onClick={() => setMoveIn({ partId: part.partId, toId: place.id })}
                  >
                    Move stock in
                  </Button>
                }
              />
            ))}
          />
        )
      ) : (
        <QueueGroup
          label="Parts"
          count={parts.length}
          hasNote={data.truncated || data.morePlaces}
          note={
            data.truncated
              ? "There are more: find a part by name"
              : "Only the first 200 places are counted in each total"
          }
          rows={parts.map((part, i) => (
            <WorkRow
              key={part.partId}
              divider={i > 0}
              className="self-stretch"
              state={part.partId === openId ? "open" : "default"}
              title={part.name ?? "Part"}
              hasLine={byPlaceWords(part, data.places) !== ""}
              line={byPlaceWords(part, data.places)}
              fact1={totalWords(part)}
              // Kept when empty, so every row's total sits in one column.
              hasFact2
              fact2={part.unit ?? ""}
              hasFact3={false}
              hasAction
              action={
                <Button
                  variant="outline"
                  size="sm"
                  aria-label={`Open ${part.name ?? "part"}`}
                  onClick={() => setOpenId(part.partId)}
                >
                  Open
                </Button>
              }
            />
          ))}
        />
      )}
      {moving && moveIn && data && (
        <MoveStockIn
          // A new sheet for each part and place: its suggestion is made as it opens.
          key={`${moveIn.partId}|${moveIn.toId}`}
          stock={stock}
          part={moving}
          places={data.places}
          toId={moveIn.toId}
          onOpenChange={(next) => !next && setMoveIn(null)}
          onAsked={(transfer) => {
            setAsked(transfer);
            setUndoRefusal(null);
            setMoveIn(null);
            void list.refetch?.();
          }}
          onRefused={() => void list.refetch?.()}
          onOpenPart={() => {
            setOpenId(moveIn.partId);
            setMoveIn(null);
          }}
        />
      )}
      {open && data && (
        <PartSheet
          stock={stock}
          part={open}
          places={data.places}
          onOpenChange={(next) => !next && setOpenId(null)}
          onChanged={() => void list.refetch?.()}
        />
      )}
    </div>
  );
}

/** One part: its number at each place, and a place chosen to set its number. */
function PartSheet({
  stock,
  part,
  places,
  onOpenChange,
  onChanged,
}: {
  stock: StockChangeHooks;
  part: StockListPart;
  places: { id: string; name: string | null }[];
  onOpenChange: (open: boolean) => void;
  onChanged: () => void;
}) {
  const opening = stock.useOpeningStock();
  const correct = stock.useCorrectStock();
  const setMinimum = stock.useSetMinimum();
  const [minimum, setMinimumEntered] = useState("");
  const [minimumError, setMinimumError] = useState<string | null>(null);
  const [placeId, setPlaceId] = useState<string | null>(null);
  const [entered, setEntered] = useState("");
  const [reason, setReason] = useState("");
  // A place that holds none may still have had its opening stock: then the host asks for a
  // correction, which needs why.
  const [corrects, setCorrects] = useState(false);
  const [numberError, setNumberError] = useState<string | null>(null);
  const [reasonError, setReasonError] = useState<string | null>(null);
  const place = places.find((p) => p.id === placeId) ?? null;
  const name = part.name ?? "Part";

  const choose = (id: string) => {
    const now = heldAt(part, id);
    setPlaceId(id);
    setEntered(now ? String(now) : "");
    setReason("");
    setCorrects(now !== 0);
    setNumberError(null);
    setReasonError(null);
    const least = partAt(part, id).minimum;
    setMinimumEntered(least ? String(least) : "");
    setMinimumError(null);
  };

  if (!place) {
    return (
      <ItemSheet open onOpenChange={onOpenChange} title={name} description={part.unit ?? undefined}>
        <p>{totalWords(part)}</p>
        {places.length === 0 ? (
          <EmptyState title="No stock places yet" />
        ) : (
          <QueueGroup
            label="Stock places"
            count={places.length}
            rows={places.map((p, i) => {
              const now = heldAt(part, p.id);
              return (
                <WorkRow
                  key={p.id}
                  divider={i > 0}
                  className="self-stretch"
                  title={p.name ?? "Place"}
                  hasLine={false}
                  fact1={now ? String(now) : "None"}
                  hasFact2={partAt(part, p.id).minimum > 0}
                  fact2={`Minimum ${partAt(part, p.id).minimum}`}
                  hasFact3={false}
                  hasAction
                  action={
                    <Button
                      variant="outline"
                      size="sm"
                      aria-label={`Change ${p.name ?? "place"}`}
                      onClick={() => choose(p.id)}
                    >
                      Change
                    </Button>
                  }
                />
              );
            })}
          />
        )}
      </ItemSheet>
    );
  }

  const now = heldAt(part, place.id);
  const number = /^\d{1,7}$/.test(entered.trim()) ? Number(entered.trim()) : null;

  async function save() {
    if (!place) return;
    if (number === null) {
      setNumberError("Enter a whole number, 0 or more");
      return;
    }
    // Empty: no minimum.
    const least =
      minimum.trim() === "" ? 0 : /^\d{1,6}$/.test(minimum.trim()) ? Number(minimum) : null;
    if (least === null) {
      setMinimumError("Enter a whole number, or leave it empty");
      return;
    }
    if (least !== partAt(part, place.id).minimum) {
      try {
        await setMinimum.mutateAsync({ placeId: place.id, partId: part.partId, minimum: least });
      } catch (error) {
        setMinimumError(refusalWords(error));
        return;
      }
    }
    if (number === now) {
      // Nothing to write; the list is read again in case the number moved meanwhile.
      onChanged();
      setPlaceId(null);
      return;
    }
    // Each change names the number this screen read (`expected`): the host refuses it once that
    // number has moved, so a total typed over an old number never lands on a new one.
    const target = { object: PART_OBJECT, id: part.partId, place: place.id };
    try {
      if (!corrects) {
        try {
          await opening.mutateAsync({ ...target, quantity: number - now, expected: now });
        } catch (error) {
          if (refusalReason(error) !== "opening_exists") throw error;
          setCorrects(true);
          setReasonError("Say why the number changed");
          return;
        }
      } else {
        if (!reason.trim()) {
          setReasonError("Say why the number changed");
          return;
        }
        await correct.mutateAsync({
          ...target,
          quantity: number - now,
          reason: reason.trim(),
          expected: now,
        });
      }
      onChanged();
      setPlaceId(null);
    } catch (error) {
      // The number moved since this screen read it (a part used, a stocktake finished): the host
      // refused, nothing was written, and the person checks against the new number.
      const moved = changedTo(error);
      if (moved !== null) {
        onChanged();
        setCorrects(moved !== 0);
        setNumberError(changedWords(place.name, moved));
        return;
      }
      setNumberError(refusalWords(error));
    }
  }

  return (
    <ItemSheet
      open
      onOpenChange={onOpenChange}
      title={name}
      description={place.name ?? undefined}
      footer={
        <>
          <Button
            disabled={opening.isPending || correct.isPending || setMinimum.isPending}
            onClick={() => void save()}
          >
            {number === null ? "Save" : `Save ${number} in ${place.name}`}
          </Button>
          <Button variant="outline" onClick={() => setPlaceId(null)}>
            Back
          </Button>
        </>
      }
    >
      <Field>
        <FieldLabel>How many are in {place.name}</FieldLabel>
        <Input
          size="touch"
          inputMode="numeric"
          autoFocus
          value={entered}
          aria-invalid={numberError ? true : undefined}
          onChange={(event) => {
            setEntered(event.target.value);
            setNumberError(null);
          }}
        />
        {numberError && <FieldError>{numberError}</FieldError>}
      </Field>
      {corrects && (
        <Field>
          <FieldLabel>Why it changed</FieldLabel>
          <Input
            size="touch"
            value={reason}
            aria-invalid={reasonError ? true : undefined}
            onChange={(event) => {
              setReason(event.target.value);
              setReasonError(null);
            }}
          />
          {reasonError && <FieldError>{reasonError}</FieldError>}
        </Field>
      )}
      <Field>
        <FieldLabel>Minimum in {place.name} (optional)</FieldLabel>
        <Input
          size="touch"
          inputMode="numeric"
          value={minimum}
          aria-invalid={minimumError ? true : undefined}
          onChange={(event) => {
            setMinimumEntered(event.target.value);
            setMinimumError(null);
          }}
        />
        {minimumError && <FieldError>{minimumError}</FieldError>}
      </Field>
    </ItemSheet>
  );
}
