// Stocktakes (stage 105 step 3): the stocktakes not finished and those finished, "New stocktake"
// choosing the place, and one stocktake opened beside the page to count it, see its differences
// and finish it. The list, who may start one and the refusal of a second for a place are the
// pack's tools' answers (x.stockkeeping.stocktakes, places, startStocktake).

import {
  leftWords,
  placeLine,
  progressWords,
  refusalWords,
  resultWords,
  rowLine,
  type StartStocktakeHooks,
  type StockHooks,
  type StocktakeRow,
} from "@composable-os/pack-stockkeeping/client";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { Field, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { ItemSheet } from "../ui-item-sheet/item-sheet.tsx";
import { OptionCard } from "../ui-option-card/option-card.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { QueueGroup, WorkRow } from "../ui-queue/queue.tsx";
import { RadioGroup } from "../ui-radio-group/radio-group.tsx";
import { StocktakeSheet } from "./stocktake.tsx";

type Stock = Pick<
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

export function Stocktakes({ stockkeeping: stock }: { stockkeeping: Stock }) {
  const list = stock.useStocktakes();
  const [choosing, setChoosing] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const refetch = () => void list.refetch?.();

  if (list.error) return <FieldError>{refusalWords(list.error)}</FieldError>;
  if (list.isPending || !list.data) return <PageSkeleton shape="table" label="the stocktakes" />;

  const takes = list.data.stocktakes;
  const counting = takes.filter((take) => take.state === "counting");
  const finished = takes.filter((take) => take.state === "finished");
  const row = (take: StocktakeRow, i: number) => {
    const open = take.state === "counting";
    const left = leftWords(take);
    return (
      <WorkRow
        key={take.id}
        divider={i > 0}
        className="self-stretch"
        state={take.id === openId ? "open" : "default"}
        title={take.place.name ?? "Place"}
        line={rowLine(take)}
        fact1={open ? progressWords(take) : `${take.partsCounted} parts counted`}
        hasFact2={open ? Boolean(left) : true}
        fact2={open ? left : resultWords(take)}
        hasFact3={false}
        hasAction
        action={
          <Button
            variant="outline"
            size="sm"
            aria-label={`${open ? "Count" : "Open"} ${take.place.name ?? "place"}`}
            onClick={() => setOpenId(take.id)}
          >
            {open ? "Count" : "Open"}
          </Button>
        }
      />
    );
  };

  return (
    <div className="flex flex-col gap-6">
      {takes.length === 0 ? (
        <EmptyState
          title="No stocktakes yet"
          action={<Button onClick={() => setChoosing(true)}>New stocktake</Button>}
        />
      ) : (
        <>
          <div>
            <Button onClick={() => setChoosing(true)}>New stocktake</Button>
          </div>
          {counting.length > 0 && (
            <QueueGroup
              label="Stocktakes not finished"
              count={counting.length}
              rows={counting.map(row)}
            />
          )}
          {finished.length > 0 && (
            <QueueGroup
              label="Stocktakes finished"
              count={finished.length}
              rows={finished.map(row)}
            />
          )}
        </>
      )}
      {choosing && (
        <NewStocktake
          stock={stock}
          onOpenChange={setChoosing}
          onOpen={(id) => {
            setChoosing(false);
            setOpenId(id);
            refetch();
          }}
        />
      )}
      {openId && (
        <StocktakeSheet
          // A stocktake that carries on from an undone one is a sheet of its own.
          key={openId}
          stock={stock}
          stocktakeId={openId}
          onOpenChange={(open) => !open && setOpenId(null)}
          onChanged={refetch}
          onCarriedOn={setOpenId}
        />
      )}
    </div>
  );
}

/** Choosing the place to count. A place with a stocktake not finished opens that one. */
function NewStocktake({
  stock,
  onOpenChange,
  onOpen,
}: {
  stock: StartStocktakeHooks;
  onOpenChange: (open: boolean) => void;
  onOpen: (stocktakeId: string) => void;
}) {
  const places = stock.usePlaces();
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
    <ItemSheet
      open
      onOpenChange={onOpenChange}
      title="New stocktake"
      footer={
        <>
          <Button disabled={start.isPending} onClick={() => void go()}>
            {!chosen
              ? "Start counting"
              : chosen.stocktakeId
                ? `Carry on counting ${chosen.name}`
                : `Start counting ${chosen.name}`}
          </Button>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
        </>
      }
    >
      {places.error ? (
        <FieldError>{refusalWords(places.error)}</FieldError>
      ) : places.isPending ? (
        <PageSkeleton inPage shape="list" label="the places" />
      ) : list.length === 0 ? (
        <EmptyState title="No stock places yet" />
      ) : (
        <Field>
          <FieldLabel>Place</FieldLabel>
          <RadioGroup
            value={placeId ?? ""}
            onValueChange={(value) => {
              setPlaceId(value);
              setRefusal(null);
            }}
            aria-label="Place"
          >
            {list.map((place) => (
              <OptionCard
                key={place.id}
                value={place.id}
                title={place.name ?? "Place"}
                line={placeLine(place)}
                kind={place.id === placeId ? "chosen" : "open"}
                onClick={() => {
                  setPlaceId(place.id);
                  setRefusal(null);
                }}
              />
            ))}
          </RadioGroup>
          {refusal && <FieldError>{refusal}</FieldError>}
        </Field>
      )}
    </ItemSheet>
  );
}
