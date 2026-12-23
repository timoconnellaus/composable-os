// Move stock in (stage 105, ADR 1890): from the list of stock below minimum, ask for a transfer
// that brings a part to the place that is short. The place to take it from and how many are
// suggested (the place that can spare most, and no more than it can spare) and both can be
// changed. The rules are the tool's (x.stockkeeping.askTransfer): more than the place has to give
// is refused, and so is leaving it below its own minimum unless "Move anyway" is ticked. This
// asks before it sends only so the person reads the reason beside the field.

import {
  canGive,
  countWords,
  leavesBelow,
  type MoveStockHooks,
  movingWords,
  namesOf,
  newTransferId,
  partAt,
  refusalWords,
  type StockList,
  type StockListPart,
  spare,
  suggestMove,
  type Transfer,
  willHave,
} from "@composable-os/pack-stockkeeping/client";
import { useId, useRef, useState } from "react";
import { Alert, AlertTitle } from "../ui-alert/alert.tsx";
import { Button } from "../ui-button/button.tsx";
import { Checkbox } from "../ui-checkbox/checkbox.tsx";
import { Field, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { ItemSheet } from "../ui-item-sheet/item-sheet.tsx";
import { OptionCard } from "../ui-option-card/option-card.tsx";
import { RadioGroup } from "../ui-radio-group/radio-group.tsx";

/** What a place can give of a part: "Can spare 6 · minimum 8", or why it can spare none. */
function spareWords(stock: ReturnType<typeof partAt>): string {
  const can = spare(stock);
  if (can > 0)
    return stock.minimum ? `Can spare ${can} · minimum ${stock.minimum}` : `Can spare ${can}`;
  return canGive(stock) < stock.minimum
    ? `Below its minimum of ${stock.minimum}`
    : `At its minimum of ${stock.minimum}`;
}

export function MoveStockIn({
  stock,
  part,
  places,
  toId,
  onOpenChange,
  onAsked,
  onRefused,
  onOpenPart,
}: {
  stock: MoveStockHooks;
  part: StockListPart;
  places: StockList["places"];
  toId: string;
  onOpenChange: (open: boolean) => void;
  onAsked: (transfer: Transfer) => void;
  /** The tool refused: the numbers on screen are old. */
  onRefused: () => void;
  onOpenPart: () => void;
}) {
  const id = useId();
  const ask = stock.useAskTransfer();
  const staff = stock.useStaff?.().data?.items;
  const to = places.find((place) => place.id === toId);
  const toStock = partAt(part, toId);
  // Suggested once, as the sheet opens: a list read again does not move what was chosen.
  const [suggested] = useState(() =>
    suggestMove(
      toStock,
      places
        .filter((place) => place.id !== toId)
        .map((place) => ({ placeId: place.id, name: place.name, stock: partAt(part, place.id) })),
    ),
  );
  const [fromId, setFromId] = useState<string | null>(suggested.from);
  const [entered, setEntered] = useState(String(suggested.quantity));
  // The number follows the place chosen until the office types its own.
  const [typed, setTyped] = useState(false);
  const [anyway, setAnyway] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // One key for one ask: pressed twice, one transfer. Changed with what is asked for.
  const keys = useRef(new Map<string, string>());

  const sources = suggested.sources.map((source) => ({
    ...source,
    stock: partAt(part, source.placeId),
  }));
  const from = sources.find((source) => source.placeId === fromId) ?? null;
  const number = /^\d{1,6}$/.test(entered.trim()) ? Number(entered.trim()) : null;
  const toName = to?.name ?? "This place";
  const name = part.name ?? "Part";
  const has = from ? canGive(from.stock) : 0;
  const tooMany = from !== null && number !== null && number > has;
  const breaks = from !== null && number !== null && !tooMany && leavesBelow(from.stock, number);
  const after = willHave(toStock) + (number ?? 0);
  const anySpare = sources.some((source) => spare(source.stock) > 0);
  const moving = movingWords(toStock);

  const set = (next: number) => {
    setEntered(String(next));
    setTyped(true);
    setAnyway(false);
    setMessage(null);
  };
  const choose = (placeId: string) => {
    const chosen = sources.find((source) => source.placeId === placeId);
    setFromId(placeId);
    setAnyway(false);
    setMessage(null);
    if (!typed && chosen) {
      setEntered(
        String(Math.max(1, Math.min(Math.max(1, suggested.quantity), spare(chosen.stock) || 1))),
      );
    }
  };

  async function submit() {
    setMessage(null);
    if (!from) return setMessage("Choose where to take it from");
    if (number === null || number < 1) return setMessage("Enter a whole number, 1 or more");
    if (tooMany) return;
    if (breaks && !anyway) {
      return setMessage(
        number > 1
          ? "Tick Move anyway, or move fewer"
          : "Tick Move anyway, or choose another place",
      );
    }
    const key = `${from.placeId}|${number}|${anyway}`;
    if (!keys.current.has(key)) keys.current.set(key, newTransferId());
    try {
      onAsked(
        await ask.mutateAsync({
          fromId: from.placeId,
          toId,
          lines: [{ partId: part.partId, quantity: number }],
          ...(breaks ? { anyway: true } : {}),
          requestId: keys.current.get(key) as string,
        }),
      );
    } catch (error) {
      // The stock moved since this screen read it: the tool's own words, and the list read again.
      setAnyway(false);
      setMessage(refusalWords(error));
      onRefused();
    }
  }

  const holders = (placeId: string) => places.find((place) => place.id === placeId)?.holders ?? [];
  const sender = from ? namesOf(holders(from.placeId), staff) : null;
  const receiver = namesOf(holders(toId), staff);

  return (
    <ItemSheet
      open
      onOpenChange={onOpenChange}
      title={`Move stock to ${toName}`}
      description={[
        name,
        `${toName} has ${countWords(toStock.onHand).toLowerCase()}, minimum ${toStock.minimum}`,
        moving,
      ]
        .filter(Boolean)
        .join(" · ")}
      footer={
        <>
          {sources.length > 0 && (
            <Button disabled={ask.isPending} onClick={() => void submit()}>
              Ask for transfer
            </Button>
          )}
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
        </>
      }
    >
      {sources.length === 0 ? (
        <Alert variant="warning">
          <AlertTitle>No other place has any.</AlertTitle>
        </Alert>
      ) : (
        <>
          <Field>
            <FieldLabel id={`${id}-from`}>Take from</FieldLabel>
            {!anySpare && (
              <Alert variant="warning">
                <AlertTitle>Every other place is at or below its own minimum.</AlertTitle>
              </Alert>
            )}
            <RadioGroup
              aria-labelledby={`${id}-from`}
              value={fromId ?? ""}
              onValueChange={(next: string) => choose(next)}
            >
              {sources.map((source) => (
                <OptionCard
                  key={source.placeId}
                  value={source.placeId}
                  kind={source.placeId === fromId ? "chosen" : "open"}
                  title={source.name ?? "Place"}
                  line={[
                    `${source.stock.onHand} on hand`,
                    source.stock.out ? `${source.stock.out} asked to go out` : "",
                    spareWords(source.stock),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                />
              ))}
            </RadioGroup>
          </Field>
          <Field>
            <FieldLabel htmlFor={`${id}-n`}>How many</FieldLabel>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="icon-touch"
                aria-label="One fewer"
                onClick={() => set(Math.max(1, (number ?? 1) - 1))}
              >
                −
              </Button>
              <Input
                id={`${id}-n`}
                size="touch"
                inputMode="numeric"
                className="w-24 text-center"
                value={entered}
                aria-invalid={tooMany ? true : undefined}
                onChange={(event) => {
                  setEntered(event.target.value);
                  setTyped(true);
                  setAnyway(false);
                  setMessage(null);
                }}
              />
              <Button
                variant="outline"
                size="icon-touch"
                aria-label="One more"
                onClick={() => set(Math.min(from ? Math.max(1, has) : 999_999, (number ?? 0) + 1))}
              >
                +
              </Button>
            </div>
            {number !== null && number > 0 && (
              <p className="text-sm text-muted-foreground">
                {after >= toStock.minimum
                  ? `${toName} will have ${after}.`
                  : `${toName} will have ${after}, still ${toStock.minimum - after} below its minimum.`}
              </p>
            )}
            {tooMany && from && (
              <FieldError>
                {from.name ?? "This place"} has {has} to give. Move {has} or fewer.
              </FieldError>
            )}
          </Field>
          {breaks && from && number !== null && (
            <>
              <Alert variant="warning">
                <AlertTitle>
                  This leaves {from.name ?? "that place"} with{" "}
                  {countWords(has - number).toLowerCase()}, below its minimum of{" "}
                  {from.stock.minimum}.
                </AlertTitle>
              </Alert>
              <div className="flex items-center gap-2">
                <Checkbox
                  id={`${id}-anyway`}
                  checked={anyway}
                  onCheckedChange={(next: boolean | "indeterminate") => {
                    setAnyway(next === true);
                    setMessage(null);
                  }}
                />
                <FieldLabel htmlFor={`${id}-anyway`}>Move anyway</FieldLabel>
              </div>
            </>
          )}
          {message && <FieldError>{message}</FieldError>}
          {from && (sender || receiver) && (
            <dl className="flex flex-col gap-1 text-sm">
              {sender && (
                <div className="flex justify-between gap-3">
                  <dt className="font-medium">{sender}</dt>
                  <dd className="text-muted-foreground">Sends it from {from.name}</dd>
                </div>
              )}
              {receiver && (
                <div className="flex justify-between gap-3">
                  <dt className="font-medium">{receiver}</dt>
                  <dd className="text-muted-foreground">
                    {receiver.includes(" and ") ? "Receive" : "Receives"} it in {toName}
                  </dd>
                </div>
              )}
            </dl>
          )}
        </>
      )}
      <Button variant="link" className="self-start px-0" onClick={onOpenPart}>
        Open {name}
      </Button>
    </ItemSheet>
  );
}
