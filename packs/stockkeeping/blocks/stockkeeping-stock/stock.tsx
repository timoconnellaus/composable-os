// Stock (stage 105 step 3): every part with how many each place holds and the total, a search,
// and one part opened beside the page to record its opening stock at a place or correct it. The
// numbers are the host's (x.stockkeeping.stockList); an opening stock and a correction are the
// host's own operations (stock.opening, stock.adjust), which it gives only to whoever may change
// stock, so this shows its refusal and decides nothing.

import {
  byPlaceWords,
  changedTo,
  changedWords,
  heldAt,
  PART_OBJECT,
  refusalReason,
  refusalWords,
  type StockHooks,
  type StockListPart,
  totalWords,
} from "@composable-os/pack-stockkeeping/client";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { Field, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { ItemSheet } from "../ui-item-sheet/item-sheet.tsx";
import { QueueGroup, WorkRow } from "../ui-queue/queue.tsx";

type Stock = Pick<StockHooks, "useStockList" | "useOpeningStock" | "useCorrectStock">;

export function Stock({ stockkeeping: stock }: { stockkeeping: Stock }) {
  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const term = search.trim();
  const list = stock.useStockList(term.length >= 2 ? { search: term } : {});

  if (list.error) return <FieldError>{refusalWords(list.error)}</FieldError>;
  const data = list.data;
  const parts = data?.parts ?? [];
  const open = parts.find((part) => part.partId === openId) ?? null;

  return (
    <div className="flex flex-col gap-6">
      <Field className="max-w-sm">
        <FieldLabel>Find a part</FieldLabel>
        <Input value={search} onChange={(event) => setSearch(event.target.value)} />
      </Field>
      {!data ? (
        <p aria-busy="true">Loading the stock…</p>
      ) : parts.length === 0 ? (
        <EmptyState title={term.length >= 2 ? "No part with that name" : "No parts yet"} />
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
              hasLine={part.at.length > 0}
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
  stock: Pick<StockHooks, "useOpeningStock" | "useCorrectStock">;
  part: StockListPart;
  places: { id: string; name: string | null }[];
  onOpenChange: (open: boolean) => void;
  onChanged: () => void;
}) {
  const opening = stock.useOpeningStock();
  const correct = stock.useCorrectStock();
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
                  hasFact2={false}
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
          <Button disabled={opening.isPending || correct.isPending} onClick={() => void save()}>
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
    </ItemSheet>
  );
}
