// One stocktake, beside the page (stage 105 step 3): counting a place part by part, the
// differences before it is finished, and a finished one with its undo. Every number and every
// rule is the host's and the pack's tools' (x.stockkeeping.stocktake, count, finishStocktake,
// undoFinish); this draws their answers and their refusals.
//
// While a place is counted the list shows no recorded number: a count is what was found, not
// what was expected.

import {
  type CountLine,
  differenceWords,
  finishedWords,
  movedWords,
  newCountId,
  notCountedWords,
  progressWords,
  recordedCountedWords,
  refusalWords,
  type StockHooks,
  type StocktakeDetail,
  sameWords,
  shortAndOver,
  startedWords,
  stocktakeTitle,
  undoUntilWords,
} from "@composable-os/pack-stockkeeping/client";
import { useState } from "react";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "../ui-alert/alert.tsx";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { Field, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { ItemSheet } from "../ui-item-sheet/item-sheet.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { QueueGroup, WorkRow } from "../ui-queue/queue.tsx";

type Stock = Pick<
  StockHooks,
  "useStocktake" | "useStockAt" | "useCount" | "useFinishStocktake" | "useUndoFinish"
>;

/** A part being counted: one the place holds, one already counted, or one found by name. */
interface Counting {
  partId: string;
  name: string;
  unit: string | null;
  counted: number | null;
}

/** What the sheet shows of a stocktake being counted. */
type View = "parts" | "find" | "differences";

export interface StocktakeSheetProps {
  stock: Stock;
  stocktakeId: string;
  onOpenChange: (open: boolean) => void;
  /** Something changed that the list shows: a count, a finish, an undo. */
  onChanged: () => void;
  /** A finish was undone: the counts carry on in this stocktake. */
  onCarriedOn: (stocktakeId: string) => void;
}

export function StocktakeSheet({
  stock,
  stocktakeId,
  onOpenChange,
  onChanged,
  onCarriedOn,
}: StocktakeSheetProps) {
  const read = stock.useStocktake(stocktakeId);
  const count = stock.useCount();
  const finish = stock.useFinishStocktake();
  const undo = stock.useUndoFinish();
  const [view, setView] = useState<View>("parts");
  const [part, setPart] = useState<Counting | null>(null);
  const [entered, setEntered] = useState("");
  const [countId, setCountId] = useState(newCountId);
  const [search, setSearch] = useState("");
  const [refusal, setRefusal] = useState<string | null>(null);
  const detail = read.data;
  const found = stock.useStockAt(
    detail && view === "find" && search.trim().length >= 2
      ? { placeId: detail.place.id, search: search.trim() }
      : null,
  );

  const changed = () => {
    void read.refetch?.();
    onChanged();
  };
  const open = (next: Counting) => {
    setPart(next);
    setEntered(next.counted === null ? "" : String(next.counted));
    setCountId(newCountId());
    setRefusal(null);
  };
  const number = /^\d{1,7}$/.test(entered.trim()) ? Number(entered.trim()) : null;

  async function save() {
    if (!part) return;
    if (number === null) {
      setRefusal("Enter a whole number, 0 or more");
      return;
    }
    try {
      await count.mutateAsync({ stocktakeId, partId: part.partId, counted: number, countId });
      setPart(null);
      setView("parts");
      setSearch("");
      changed();
    } catch (error) {
      setRefusal(refusalWords(error));
    }
  }
  async function finishIt() {
    try {
      setRefusal(null);
      await finish.mutateAsync({ stocktakeId });
      setView("parts");
      changed();
    } catch (error) {
      setRefusal(refusalWords(error));
    }
  }
  async function undoIt() {
    try {
      setRefusal(null);
      const answer = await undo.mutateAsync({ stocktakeId });
      onChanged();
      onCarriedOn(answer.stocktakeId);
    } catch (error) {
      setRefusal(refusalWords(error));
    }
  }

  const title = detail ? stocktakeTitle(detail) : "Stocktake";
  if (read.error || !detail) {
    return (
      <ItemSheet open onOpenChange={onOpenChange} title={title}>
        {read.error ? (
          <FieldError>{refusalWords(read.error)}</FieldError>
        ) : (
          <PageSkeleton inPage shape="table" label="the stocktake" />
        )}
      </ItemSheet>
    );
  }

  // Entering one part's count.
  if (part && detail.state === "counting") {
    return (
      <ItemSheet
        open
        onOpenChange={onOpenChange}
        title={part.name}
        description={part.unit ?? undefined}
        footer={
          <>
            <Button disabled={count.isPending} onClick={() => void save()}>
              {number === null ? "Save count" : `Save ${number} counted`}
            </Button>
            <Button variant="outline" onClick={() => setPart(null)}>
              Back
            </Button>
          </>
        }
      >
        <Field>
          <FieldLabel>Counted in {detail.place.name}</FieldLabel>
          <Input
            size="touch"
            inputMode="numeric"
            autoFocus
            value={entered}
            aria-invalid={refusal ? true : undefined}
            onChange={(event) => {
              setEntered(event.target.value);
              setRefusal(null);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") void save();
            }}
          />
          {refusal && <FieldError>{refusal}</FieldError>}
        </Field>
      </ItemSheet>
    );
  }

  if (detail.state === "finished") {
    return (
      <ItemSheet open onOpenChange={onOpenChange} title={title} description={finishedWords(detail)}>
        {detail.undoUntil && (
          <Alert>
            <AlertTitle>{detail.place.name}'s stocktake finished</AlertTitle>
            <AlertDescription>Undo until {undoUntilWords(detail)}</AlertDescription>
            <AlertAction>
              <Button
                variant="outline"
                size="sm"
                disabled={undo.isPending}
                onClick={() => void undoIt()}
              >
                Undo
              </Button>
            </AlertAction>
          </Alert>
        )}
        {detail.undone && (
          <Alert>
            <AlertTitle>The finish was undone</AlertTitle>
            <AlertDescription>
              {detail.place.name}'s stock went back to what was recorded.
            </AlertDescription>
          </Alert>
        )}
        {refusal && <FieldError>{refusal}</FieldError>}
        <Differences detail={detail} />
      </ItemSheet>
    );
  }

  if (view === "differences") {
    const moved = detail.lines.map(movedWords).filter(Boolean);
    return (
      <ItemSheet
        open
        onOpenChange={onOpenChange}
        title={title}
        description="Differences"
        footer={
          <>
            <Button disabled={finish.isPending} onClick={() => void finishIt()}>
              Finish stocktake
            </Button>
            <Button variant="outline" onClick={() => setView("parts")}>
              Back to counting
            </Button>
          </>
        }
      >
        {moved.map((words) => (
          <Alert key={words}>
            <AlertDescription>{words}</AlertDescription>
          </Alert>
        ))}
        <Differences detail={detail} />
        {detail.notCounted.length > 0 && <p>{notCountedWords(detail.notCounted.length)}</p>}
        <p>{detail.place.name}'s stock is set to what was counted.</p>
        {refusal && <FieldError>{refusal}</FieldError>}
      </ItemSheet>
    );
  }

  if (view === "find") {
    const results = found.data?.parts ?? [];
    const counted = new Map(detail.lines.map((line) => [line.partId, line.counted]));
    return (
      <ItemSheet
        open
        onOpenChange={onOpenChange}
        title="Count another part"
        description={title}
        footer={
          <Button variant="outline" onClick={() => setView("parts")}>
            Back
          </Button>
        }
      >
        <Field>
          <FieldLabel>Part name</FieldLabel>
          <Input
            size="touch"
            autoFocus
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </Field>
        {found.error ? (
          <FieldError>{refusalWords(found.error)}</FieldError>
        ) : search.trim().length < 2 ? null : found.isPending ? (
          <PageSkeleton inPage shape="list" label="the parts" />
        ) : results.length === 0 ? (
          <EmptyState title="No part with that name" />
        ) : (
          <QueueGroup
            label="Parts"
            count={results.length}
            rows={results.map((row, i) => (
              <PartRow
                key={row.partId}
                divider={i > 0}
                name={row.name ?? "Part"}
                unit={row.unit}
                counted={counted.get(row.partId) ?? null}
                onCount={() =>
                  open({
                    partId: row.partId,
                    name: row.name ?? "Part",
                    unit: row.unit,
                    counted: counted.get(row.partId) ?? null,
                  })
                }
              />
            ))}
          />
        )}
      </ItemSheet>
    );
  }

  // The place's parts: those left to count first, then those counted.
  const left: Counting[] = detail.notCounted.map((row) => ({
    partId: row.partId,
    name: row.name ?? "Part",
    unit: row.unit,
    counted: null,
  }));
  const done: Counting[] = detail.lines.map((line) => ({
    partId: line.partId,
    name: line.name ?? "Part",
    unit: line.unit,
    counted: line.counted,
  }));
  const next = left[0];
  return (
    <ItemSheet
      open
      onOpenChange={onOpenChange}
      title={title}
      description={startedWords(detail)}
      footer={
        <>
          {next ? (
            <Button onClick={() => open(next)}>
              Count {left.length} more {left.length === 1 ? "part" : "parts"}
            </Button>
          ) : (
            <Button disabled={done.length === 0} onClick={() => setView("differences")}>
              See the differences
            </Button>
          )}
          {next && done.length > 0 && (
            <Button variant="outline" onClick={() => setView("differences")}>
              See the differences
            </Button>
          )}
          <Button variant="outline" onClick={() => setView("find")}>
            Count another part
          </Button>
        </>
      }
    >
      <p>{progressWords(detail)}.</p>
      {left.length > 0 && (
        <QueueGroup
          label="Parts left to count"
          count={left.length}
          rows={left.map((row, i) => (
            <PartRow key={row.partId} divider={i > 0} {...row} onCount={() => open(row)} />
          ))}
        />
      )}
      {done.length > 0 && (
        <QueueGroup
          label="Parts counted"
          count={done.length}
          rows={done.map((row, i) => (
            <PartRow key={row.partId} divider={i > 0} {...row} onCount={() => open(row)} />
          ))}
        />
      )}
      {left.length === 0 && done.length === 0 && (
        <EmptyState
          title="This place holds no parts yet"
          action={<Button onClick={() => setView("find")}>Count a part</Button>}
        />
      )}
    </ItemSheet>
  );
}

function PartRow({
  name,
  unit,
  counted,
  divider,
  onCount,
}: {
  name: string;
  unit: string | null;
  counted: number | null;
  divider: boolean;
  onCount: () => void;
}) {
  return (
    <WorkRow
      divider={divider}
      className="self-stretch"
      title={name}
      hasLine={Boolean(unit)}
      line={unit ?? ""}
      hasFact1={counted !== null}
      fact1={counted === null ? "" : `${counted} counted`}
      hasFact2={false}
      hasFact3={false}
      hasAction
      action={
        <Button variant="outline" size="sm" aria-label={`Count ${name}`} onClick={onCount}>
          {counted === null ? "Count" : "Change"}
        </Button>
      }
    />
  );
}

/** Parts short, parts over and how many are as recorded. */
function Differences({ detail }: { detail: StocktakeDetail }) {
  const { short, over, same } = shortAndOver(detail);
  const row = (line: CountLine, i: number) => (
    <WorkRow
      key={line.id}
      divider={i > 0}
      className="self-stretch"
      title={line.name ?? "Part"}
      line={recordedCountedWords(line)}
      fact1={differenceWords(line)}
      hasFact2={false}
      hasFact3={false}
    />
  );
  return (
    <>
      {short.length > 0 && (
        <QueueGroup label="Parts short" count={short.length} rows={short.map(row)} />
      )}
      {over.length > 0 && (
        <QueueGroup label="Parts over" count={over.length} rows={over.map(row)} />
      )}
      {same > 0 && <p>{sameWords(same, short.length + over.length)}</p>}
    </>
  );
}
