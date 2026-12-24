// The Stock pack's headless entry (stage 105; ADR 0418): functions and hooks over the typed
// client, no markup. A client app imports it as `@composable-os/pack-stockkeeping/client` and hands
// it its client; the blocks (web and native) render what it returns. Web and native share this
// logic, not their screens (ADR 0403).
//
// It holds no rules: what a place holds, which stocktake is open, which count is kept, what a
// finish sets and whether it can be undone are the host's and the pack's tools'. A block shows
// their answers and their refusals, and words them with the functions here.
import {
  type ClientHolding,
  createOutbox,
  formatClock,
  formatDay,
  formatDayTime,
  isRefusal,
  type KeptWrite,
  type Outbox,
  type OutboxStorage,
  type PackClient,
  packHooks,
  type UseMutation,
  type UseQuery,
} from "@composable-os/client";
import type { z } from "@composable-os/sdk";
import {
  canGive,
  isBelow,
  NO_STOCK,
  needs,
  type PlaceStock,
  spare,
  willHave,
} from "../minimums.ts";
import type {
  count,
  countMine,
  finishStocktake,
  myPlaces,
  myStockAt,
  myStocktake,
  places,
  putBackMine,
  startStocktake,
  stockAt,
  stockList,
  stocktake,
  stocktakes,
  undoFinish,
  useMine,
} from "../tools.ts";
import type {
  askMine,
  askTransfer,
  cancelAskMine,
  cancelMine,
  cancelTransfer,
  myTransfers,
  partsToAsk,
  receiveMine,
  receiveTransfer,
  sendMine,
  sendTransfer,
  setMinimum,
  transfers,
  undoReceiveMine,
  undoSendMine,
} from "../transfers.ts";

export {
  canGive,
  isBelow,
  needs,
  type PlaceStock,
  spare,
  suggestMove,
  willHave,
} from "../minimums.ts";

type Io<T extends { input: z.ZodType; output: z.ZodType }> = {
  input: z.input<T["input"]>;
  output: z.output<T["output"]>;
};

/** What the host answers an opening stock or a correction with. */
interface StockChanged {
  object: string;
  id: string;
  movementId: string;
  onHand: number;
}

/** The object whose stock the host keeps at each place. */
export const PART_OBJECT = "stockkeeping.part";

/** The operations this entry calls, as the generated client types them. */
export type StockOperations = {
  "x.stockkeeping.stockList": { kind: "query" } & Io<typeof stockList>;
  // The host's own, a person's with stock:adjust: a part's first number at a place, and a
  // correction of it afterwards.
  "x.stockkeeping.transfers": { kind: "query" } & Io<typeof transfers>;
  "x.stockkeeping.setMinimum": { kind: "mutation" } & Io<typeof setMinimum>;
  "x.stockkeeping.askTransfer": { kind: "mutation" } & Io<typeof askTransfer>;
  "x.stockkeeping.sendTransfer": { kind: "mutation" } & Io<typeof sendTransfer>;
  "x.stockkeeping.receiveTransfer": { kind: "mutation" } & Io<typeof receiveTransfer>;
  "x.stockkeeping.cancelTransfer": { kind: "mutation" } & Io<typeof cancelTransfer>;
  /** The host's: the staff by name, for who holds a place. */
  "user.list": {
    kind: "query";
    input: { fields?: string[]; limit?: number };
    output: { items: { id: string; name?: string | null }[]; nextCursor: string | null };
  };
  "stock.opening": {
    kind: "mutation";
    input: { object: string; id: string; place: string; quantity: number; expected?: number };
    output: StockChanged;
  };
  "stock.adjust": {
    kind: "mutation";
    input: {
      object: string;
      id: string;
      place: string;
      quantity: number;
      reason: string;
      expected?: number;
    };
    output: StockChanged;
  };
  "x.stockkeeping.places": { kind: "query" } & Io<typeof places>;
  "x.stockkeeping.stockAt": { kind: "query" } & Io<typeof stockAt>;
  "x.stockkeeping.stocktakes": { kind: "query" } & Io<typeof stocktakes>;
  "x.stockkeeping.stocktake": { kind: "query" } & Io<typeof stocktake>;
  "x.stockkeeping.startStocktake": { kind: "mutation" } & Io<typeof startStocktake>;
  "x.stockkeeping.count": { kind: "mutation" } & Io<typeof count>;
  "x.stockkeeping.finishStocktake": { kind: "mutation" } & Io<typeof finishStocktake>;
  "x.stockkeeping.undoFinish": { kind: "mutation" } & Io<typeof undoFinish>;
  "x.stockkeeping.myPlaces": { kind: "query" } & Io<typeof myPlaces>;
  "x.stockkeeping.myStockAt": { kind: "query" } & Io<typeof myStockAt>;
  "x.stockkeeping.myStocktake": { kind: "query" } & Io<typeof myStocktake>;
  "x.stockkeeping.countMine": { kind: "mutation" } & Io<typeof countMine>;
  "x.stockkeeping.useMine": { kind: "mutation" } & Io<typeof useMine>;
  "x.stockkeeping.putBackMine": { kind: "mutation" } & Io<typeof putBackMine>;
  "x.stockkeeping.myTransfers": { kind: "query" } & Io<typeof myTransfers>;
  "x.stockkeeping.sendMine": { kind: "mutation" } & Io<typeof sendMine>;
  "x.stockkeeping.undoSendMine": { kind: "mutation" } & Io<typeof undoSendMine>;
  "x.stockkeeping.receiveMine": { kind: "mutation" } & Io<typeof receiveMine>;
  "x.stockkeeping.undoReceiveMine": { kind: "mutation" } & Io<typeof undoReceiveMine>;
  "x.stockkeeping.cancelMine": { kind: "mutation" } & Io<typeof cancelMine>;
  "x.stockkeeping.partsToAsk": { kind: "query" } & Io<typeof partsToAsk>;
  "x.stockkeeping.askMine": { kind: "mutation" } & Io<typeof askMine>;
  "x.stockkeeping.cancelAskMine": { kind: "mutation" } & Io<typeof cancelAskMine>;
};

type Name = keyof StockOperations & string;
type In<N extends Name> = StockOperations[N]["input"];
type Out<N extends Name> = StockOperations[N]["output"];

export type StockList = Out<"x.stockkeeping.stockList">;
export type Transfer = Out<"x.stockkeeping.transfers">["open"][number];
export type TransferLine = Transfer["lines"][number];
export type StockListPart = StockList["parts"][number];
export type StockPlace = Out<"x.stockkeeping.places">["places"][number];
export type StocktakeRow = Out<"x.stockkeeping.stocktakes">["stocktakes"][number];
export type StocktakeDetail = Out<"x.stockkeeping.stocktake">;
export type CountLine = StocktakeDetail["lines"][number];
export type PartRow = StocktakeDetail["notCounted"][number];
export type CountInput = In<"x.stockkeeping.count">;

/** The client of every operation this entry calls (ADR 0453). */
export type StockClient = PackClient<StockOperations>;

// --- Plain functions (display only) --------------------------------------------------------------

const DAY = { weekday: "short", year: false } as const;
const parts = (n: number) => `${n} ${n === 1 ? "part" : "parts"}`;

/**
 * A part's numbers by place: "Warehouse: 14 · Van 2: none, minimum 2". A place that holds none
 * is left out unless it is below its minimum. Empty when there is nothing to say.
 */
export function byPlaceWords(part: StockListPart, places: StockList["places"]): string {
  return places
    .flatMap((place) => {
      const stock = partAt(part, place.id);
      if (isBelow(stock)) return belowWords(place.name, stock);
      return stock.onHand ? `${place.name ?? "Place"}: ${stock.onHand}` : [];
    })
    .join(" · ");
}

/** A number of stock as a person reads it: "None" for 0. */
export const countWords = (n: number) => (n === 0 ? "None" : String(n));

/** One part at one place: what it holds, its minimum and what is moving. */
export function partAt(part: StockListPart, placeId: string): PlaceStock {
  const moving = part.moving.find((row) => row.placeId === placeId);
  return {
    onHand: heldAt(part, placeId),
    minimum: part.minimums.find((row) => row.placeId === placeId)?.minimum ?? 0,
    in: moving?.in ?? 0,
    out: moving?.out ?? 0,
  };
}

/** The places where a part is below its minimum, in the order of places. */
export function placesBelow(part: StockListPart, places: StockList["places"]) {
  return places.filter((place) => isBelow(partAt(part, place.id)));
}

/** The parts below their minimum somewhere. */
export function partsBelow(list: Pick<StockList, "parts" | "places">) {
  return list.parts.filter((part) => placesBelow(part, list.places).length > 0);
}

/** What is moving at a place: "2 on the way in · 1 asked to go out". Empty when nothing is. */
export function movingWords(stock: Pick<PlaceStock, "in" | "out"> = NO_STOCK): string {
  return [
    stock.in ? `${stock.in} on the way in` : "",
    stock.out ? `${stock.out} asked to go out` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

/** A part at a place below its minimum: "Van 2: none, minimum 2". */
export function belowWords(place: string | null, stock: PlaceStock): string {
  const has = `${place ?? "Place"}: ${countWords(stock.onHand).toLowerCase()}`;
  // No minimum, and asked for more than it holds: "Warehouse: none, 4 asked for".
  return stock.minimum > 0 ? `${has}, minimum ${stock.minimum}` : `${has}, ${stock.out} asked for`;
}

/**
 * How many more of a part to order for a warehouse below its minimum: "3 to order". Empty for a
 * place that is not a warehouse (stock is moved in to it), and when enough is on its way.
 */
export function toOrderWords(place: { kind?: string | null }, stock: PlaceStock): string {
  const more = needs(stock);
  return place.kind === "warehouse" && more > 0 ? `${more} to order` : "";
}

/** Each place a part is below its minimum at: one row of the list below minimum. */
export function rowsBelow(list: { parts: StockListPart[]; places: StockList["places"] }) {
  return list.parts.flatMap((part) =>
    placesBelow(part, list.places).map((place) => ({ part, place, at: partAt(part, place.id) })),
  );
}

/** Every place's number of a part, none included: "Warehouse: 14 · Van 2: none". */
export function everyPlaceWords(part: StockListPart, places: StockList["places"]): string {
  return places
    .map((place) => `${place.name ?? "Place"}: ${countWords(heldAt(part, place.id)).toLowerCase()}`)
    .join(" · ");
}

/** What a place can give of a part: "Can spare 6 · minimum 8", or why it can spare none. */
export function spareWords(at: PlaceStock): string {
  const can = spare(at);
  if (can > 0) return at.minimum ? `Can spare ${can} · minimum ${at.minimum}` : `Can spare ${can}`;
  return canGive(at) < at.minimum
    ? `Below its minimum of ${at.minimum}`
    : `At its minimum of ${at.minimum}`;
}

/** What a place will hold once `more` have come: "Van 2 will have 1, still 1 below its minimum." */
export function willHaveWords(place: string, at: PlaceStock, more: number): string {
  const after = willHave(at) + more;
  return after >= at.minimum
    ? `${place} will have ${after}.`
    : `${place} will have ${after}, still ${at.minimum - after} below its minimum.`;
}

/** What a transfer moves: "2 PVC trap 50 mm" for one part, else "4 parts, 7 items". */
export function transferItems(transfer: Pick<Transfer, "parts" | "items" | "lines">): string {
  const only = transfer.lines.length === 1 ? transfer.lines[0] : undefined;
  if (only) return `${only.quantity} ${only.name ?? "part"}`;
  return `${parts(transfer.parts)}, ${transfer.items} ${transfer.items === 1 ? "item" : "items"}`;
}

/** A transfer's heading: "Warehouse to Van 1". */
export function transferTitle(transfer: Pick<Transfer, "from" | "to">): string {
  return `${transfer.from.name ?? "Place"} to ${transfer.to.name ?? "place"}`;
}

/** People by name: "Dale Nguyen and Liam Kelly". Null when none of them is known by name. */
export function namesOf(
  ids: readonly string[],
  staff: readonly { id: string; name?: string | null }[] | undefined,
): string | null {
  const names = ids.flatMap((id) => staff?.find((person) => person.id === id)?.name ?? []);
  if (!names.length) return null;
  return names.length === 1
    ? (names[0] as string)
    : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** Who a transfer waits on: "Pat Marsh to send", "Priya Shah to receive". Null when unknown. */
export function waitingOn(
  transfer: Pick<Transfer, "state" | "sendBy" | "receiveBy">,
  staff: readonly { id: string; name?: string | null }[] | undefined,
): string | null {
  if (transfer.state === "asked") {
    const who = namesOf(transfer.sendBy, staff);
    return who ? `${who} to send` : null;
  }
  if (transfer.state === "sent") {
    const who = namesOf(transfer.receiveBy, staff);
    return who ? `${who} to receive` : null;
  }
  return null;
}

/** "Asked for by Jo Marsh, Wed 9 Dec, 9:02 am". */
export function askedWords(
  transfer: Pick<Transfer, "askedByName" | "askedAt">,
  zone?: string | null,
) {
  const when = transfer.askedAt ? formatDayTime(transfer.askedAt, { ...DAY, zone }) : "";
  return [transfer.askedByName ? `Asked for by ${transfer.askedByName}` : "Asked for", when]
    .filter(Boolean)
    .join(", ");
}

/** "Sent by Pat Marsh, Wed 9 Dec, 1:15 pm". */
export function sentWords(transfer: Pick<Transfer, "sentByName" | "sentAt">, zone?: string | null) {
  const when = transfer.sentAt ? formatDayTime(transfer.sentAt, { ...DAY, zone }) : "";
  return [transfer.sentByName ? `Sent by ${transfer.sentByName}` : "Sent", when]
    .filter(Boolean)
    .join(", ");
}

/** How a transfer ended: "Received Fri 4 Dec, 2:40 pm", "Cancelled Fri 4 Dec, 2:40 pm". */
export function endedWords(transfer: Pick<Transfer, "state" | "endedAt">, zone?: string | null) {
  const when = transfer.endedAt ? formatDayTime(transfer.endedAt, { ...DAY, zone }) : "";
  return `${transfer.state === "received" ? "Received" : "Cancelled"} ${when}`.trim();
}

/** What came short of a received transfer: "1 Flexi hose 300 mm short". Empty when nothing did. */
export function shortWords(transfer: Pick<Transfer, "state" | "short" | "lines">): string {
  if (transfer.state !== "received" || !transfer.short) return "";
  const short = transfer.lines.filter((line) => (line.arrived ?? line.quantity) < line.quantity);
  const only = short.length === 1 ? short[0] : undefined;
  return only
    ? `${only.quantity - (only.arrived ?? 0)} ${only.name ?? "part"} short`
    : `${transfer.short} items short`;
}

/** The rule a tool refused by (`below_minimum`, `already_sent`), when it names one. */
export function refusalRule(error: unknown): string | null {
  const e = error as { details?: { rule?: unknown; details?: { rule?: unknown } } } | null;
  const rule = e?.details?.rule ?? e?.details?.details?.rule;
  return typeof rule === "string" ? rule : null;
}

/** A key for one transfer, made once where it is asked for and sent again on a retry. */
export const newTransferId = () => newCountId().replace(/^count-/, "transfer-");

/** A part's total: "19 in all places", or "None in stock". */
export function totalWords(part: Pick<StockListPart, "total">): string {
  return part.total ? `${part.total} in all places` : "None in stock";
}

/** What a place holds of a part, 0 when it holds none. */
export function heldAt(part: StockListPart, placeId: string): number {
  return part.at.find((row) => row.placeId === placeId)?.onHand ?? 0;
}

/** The host's reason for a refusal (`opening_exists`, `place_short`), when it gives one. */
export function refusalReason(error: unknown): string | null {
  const e = error as { details?: { reason?: unknown; details?: { reason?: unknown } } } | null;
  const reason = e?.details?.reason ?? e?.details?.details?.reason;
  return typeof reason === "string" ? reason : null;
}

/**
 * How many the host says a place holds now, when it refused a change because the number had moved
 * since the screen read it (`stock_changed`); null for any other refusal.
 */
export function changedTo(error: unknown): number | null {
  if (refusalReason(error) !== "stock_changed") return null;
  const e = error as { details?: { onHand?: unknown; details?: { onHand?: unknown } } } | null;
  const n = e?.details?.onHand ?? e?.details?.details?.onHand;
  return typeof n === "number" ? n : null;
}

/** "Van 1 now holds 8. Check the number and save again." */
export function changedWords(place: string | null, onHand: number): string {
  return `${place ?? "This place"} now holds ${onHand === 0 ? "none" : onHand}. Check the number and save again.`;
}

/** A key for one count, made once where it is entered and sent again on a retry. */
export function newCountId(): string {
  // Read off globalThis: a phone's types have no `crypto` of their own.
  const made = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto?.randomUUID?.();
  const random = made ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  return `count-${random}`;
}

/** A stocktake's heading: "Van 1 stocktake". */
export function stocktakeTitle(take: Pick<StocktakeRow, "place">): string {
  return `${take.place.name ?? "Place"} stocktake`;
}

/** Who started it and when: "Started Fri 4 Dec, 3:40 pm by Pat Marsh". */
export function startedWords(take: StocktakeRow, zone?: string | null): string {
  const when = formatDayTime(take.startedAt, { ...DAY, zone });
  return `Started ${when}${take.startedByName ? ` by ${take.startedByName}` : ""}`;
}

/** Who finished it and when: "Finished Fri 4 Dec, 3:52 pm by Pat Marsh". */
export function finishedWords(take: StocktakeRow, zone?: string | null): string {
  const when = formatDayTime(take.finishedAt, { ...DAY, zone });
  return `Finished ${when}${take.finishedByName ? ` by ${take.finishedByName}` : ""}`;
}

/** A list row's line: when it started, or the day it was counted, and by whom. */
export function rowLine(take: StocktakeRow, zone?: string | null): string {
  if (take.state === "counting") {
    const day = formatDay(take.startedAt, { ...DAY, zone });
    return `Started ${day}${take.startedByName ? ` by ${take.startedByName}` : ""}`;
  }
  const day = formatDay(take.finishedAt, { ...DAY, zone });
  return `Counted ${day}${take.finishedByName ? ` by ${take.finishedByName}` : ""}`;
}

/** How far a stocktake being counted is: "11 of 16 parts counted". */
export function progressWords(take: Pick<StocktakeRow, "partsCounted" | "partsLeft">): string {
  const total = take.partsCounted + (take.partsLeft ?? 0);
  return `${take.partsCounted} of ${parts(total)} counted`;
}

/** What is left: "5 parts left to count", or nothing when every part is counted. */
export function leftWords(take: Pick<StocktakeRow, "partsLeft">): string {
  return take.partsLeft ? `${parts(take.partsLeft)} left to count` : "";
}

/** A finished stocktake's result: "3 differences", "No differences", or that it was undone. */
export function resultWords(take: StocktakeRow): string {
  if (take.undone) return "Finish undone";
  if (!take.differences) return "No differences";
  return `${take.differences} ${take.differences === 1 ? "difference" : "differences"}`;
}

/** A count's difference: "1 short", "2 over", or "As recorded". */
export function differenceWords(line: Pick<CountLine, "difference">): string {
  if (line.difference < 0) return `${-line.difference} short`;
  if (line.difference > 0) return `${line.difference} over`;
  return "As recorded";
}

/** "Recorded 6, counted 5". */
export function recordedCountedWords(line: Pick<CountLine, "recorded" | "counted">): string {
  return `Recorded ${line.recorded}, counted ${line.counted}`;
}

/**
 * A part that moved after it was counted, said before the stocktake is finished: "1 Cistern inlet
 * valve was used after it was counted. Its count is now 1." Empty when nothing moved.
 */
export function movedWords(line: Pick<CountLine, "moved" | "name" | "final">): string {
  if (!line.moved) return "";
  const name = line.name ?? "part";
  const what =
    line.moved < 0
      ? `${-line.moved} ${name} ${line.moved === -1 ? "was" : "were"} used`
      : `${line.moved} ${name} ${line.moved === 1 ? "was" : "were"} added`;
  return `${what} after it was counted. Its count is now ${line.final}.`;
}

/** The lines counted below what was recorded, and those counted above, by name. */
export function shortAndOver(detail: Pick<StocktakeDetail, "lines">): {
  short: CountLine[];
  over: CountLine[];
  same: number;
} {
  return {
    short: detail.lines.filter((line) => line.difference < 0),
    over: detail.lines.filter((line) => line.difference > 0),
    same: detail.lines.filter((line) => line.difference === 0).length,
  };
}

/** "The other 14 parts are as recorded." Empty when none are. */
export function sameWords(same: number, differing: number): string {
  if (!same) return "";
  if (!differing)
    return same === 1 ? "The part is as recorded." : `All ${same} parts are as recorded.`;
  return same === 1 ? "The other part is as recorded." : `The other ${same} parts are as recorded.`;
}

/** "3 parts were not counted. They stay as recorded." Empty when every part was counted. */
export function notCountedWords(left: number): string {
  if (!left) return "";
  return left === 1
    ? "1 part was not counted. It stays as recorded."
    : `${left} parts were not counted. They stay as recorded.`;
}

/** A place in the "New stocktake" choice: when it was last counted, or that one is open. */
export function placeLine(place: StockPlace, zone?: string | null): string {
  if (place.stocktakeId) return "Stocktake not finished";
  if (!place.lastFinishedAt) return "Never counted";
  return `Last stocktake ${formatDay(place.lastFinishedAt, { ...DAY, zone })}`;
}

/** The clock time a finish can be undone until: "3:58 pm". */
export function undoUntilWords(detail: Pick<StocktakeDetail, "undoUntil">, zone?: string | null) {
  return detail.undoUntil ? formatClock(detail.undoUntil, zone) : "";
}

/** The words of a refusal: the host's or the tool's own, else a plain line. */
export function refusalWords(error: unknown): string {
  const e = error as { message?: unknown; details?: { message?: unknown } } | null;
  const inner = e?.details?.message;
  if (typeof inner === "string" && inner) return inner;
  return typeof e?.message === "string" && e.message ? e.message : "That did not work. Try again.";
}

// --- Counts kept on the phone (stage 105 step 5) -------------------------------------------------

/** One count as the phone keeps it until it reaches the host: the count tool's input, and the
 * part's name and unit so it can be drawn with no signal. */
export interface KeptCount {
  stocktakeId: string;
  partId: string;
  counted: number;
  countId: string;
  /** When it was counted, on the phone's clock: of two counts of a part the later is kept. */
  countedAt: string;
  name: string | null;
  unit: string | null;
}
export type CountOutbox = Outbox<KeptCount>;

/** What the count tools take of a kept count. */
export function countInputOf(kept: KeptCount) {
  const { stocktakeId, partId, counted, countId, countedAt } = kept;
  return { stocktakeId, partId, counted, countId, countedAt };
}

/**
 * A stocktake as the phone shows it while counts wait to be sent: each kept count of it drawn as
 * counted (the latest of a part), `notSent` naming those parts, and `refused` the counts the host
 * would not take, with its words. What the host says of a part (recorded, moved since) is left as
 * it last answered: the kept count is what was found, and the host works out the rest.
 */
export function withKeptCounts(
  detail: StocktakeDetail,
  kept: readonly KeptWrite<KeptCount>[],
): { detail: StocktakeDetail; notSent: ReadonlySet<string>; refused: KeptWrite<KeptCount>[] } {
  const mine = kept.filter((w) => w.input.stocktakeId === detail.id);
  const refused = mine.filter((w) => w.refusal !== null);
  const lineOf = new Map(detail.lines.map((line) => [line.partId, line]));
  // The latest kept count of each part. One the host already holds a later count of (someone
  // else counted the part since) is not drawn over it: the host keeps the later of the two.
  const waiting = new Map<string, KeptCount>();
  for (const w of mine) {
    if (w.refusal !== null) continue;
    const held = lineOf.get(w.input.partId)?.countedAt;
    if (held && Date.parse(held) > Date.parse(w.input.countedAt)) continue;
    waiting.set(w.input.partId, w.input);
  }
  if (waiting.size === 0) return { detail, notSent: new Set(), refused };
  const lines = detail.lines.map((line) => {
    const count = waiting.get(line.partId);
    return count
      ? {
          ...line,
          counted: count.counted,
          final: Math.max(0, count.counted + line.moved),
          difference: count.counted - line.recorded,
          countedAt: count.countedAt,
        }
      : line;
  });
  const left = new Map(detail.notCounted.map((row) => [row.partId, row]));
  for (const count of waiting.values()) {
    if (lineOf.has(count.partId)) continue;
    const row = left.get(count.partId);
    const recorded = row?.onHand ?? 0;
    lines.push({
      id: `kept:${count.countId}`,
      partId: count.partId,
      name: row?.name ?? count.name,
      code: row?.code ?? null,
      unit: row?.unit ?? count.unit,
      counted: count.counted,
      recorded,
      moved: 0,
      final: count.counted,
      difference: count.counted - recorded,
      countedBy: null,
      countedByName: null,
      countedAt: count.countedAt,
      firstCountedByName: null,
    });
  }
  const notCounted = detail.notCounted.filter((row) => !waiting.has(row.partId));
  return {
    detail: {
      ...detail,
      lines,
      notCounted,
      partsCounted: lines.length,
      partsLeft: notCounted.length,
    },
    notSent: new Set(waiting.keys()),
    refused,
  };
}

/** How many counts of one stocktake still wait to be sent. */
export function countsWaiting(kept: readonly KeptWrite<KeptCount>[], id: string): number {
  return kept.filter((w) => w.refusal === null && w.input.stocktakeId === id).length;
}

/** How many counts wait to be sent: "2 counts not sent yet". */
export function notSentWords(count: number): string {
  return `${count} ${count === 1 ? "count" : "counts"} not sent yet`;
}

const stocktakeKey = (id: string) => `stocktake.${id}`;
const openKey = (placeId: string) => `open.${placeId}`;

/**
 * Keeps a stocktake as the host last answered it, so its screen opens with no signal: by its id,
 * and while it is being counted as the open stocktake of its place.
 */
export async function rememberStocktake(storage: OutboxStorage, detail: StocktakeDetail) {
  await storage.setItem(stocktakeKey(detail.id), JSON.stringify(detail));
  await storage.setItem(openKey(detail.place.id), detail.state === "counting" ? detail.id : "");
}

/** The host answered that a place has no stocktake open: the phone stops saying it has one. */
export async function forgetOpenStocktake(storage: OutboxStorage, placeId: string) {
  await storage.setItem(openKey(placeId), "");
}

/** The stocktake as the host last answered it on this phone, if it was ever opened here. */
export async function rememberedStocktake(
  storage: OutboxStorage,
  at: { stocktakeId: string } | { placeId: string },
): Promise<StocktakeDetail | null> {
  try {
    const id = "stocktakeId" in at ? at.stocktakeId : await storage.getItem(openKey(at.placeId));
    if (!id) return null;
    const text = await storage.getItem(stocktakeKey(id));
    const detail = text ? (JSON.parse(text) as StocktakeDetail | null) : null;
    if (!detail || typeof detail !== "object" || detail.id !== id) return null;
    if (!Array.isArray(detail.lines) || !Array.isArray(detail.notCounted)) return null;
    if (!detail.place || typeof detail.place.id !== "string") return null;
    if ("placeId" in at && (detail.place.id !== at.placeId || detail.state !== "counting")) {
      return null;
    }
    return detail;
  } catch {
    return null;
  }
}

/** Whether a call failed because the host could not be reached (no signal), not a refusal. */
export function noSignal(error: unknown): boolean {
  return (error as { name?: unknown } | null)?.name === "NetworkError";
}

/** What a tool answers when it has judged a call and turned it down. */
const TOOL_REFUSALS = new Set(["conflict", "forbidden", "not_found", "invalid_input"]);

/**
 * Whether a count that failed was refused, as against not having got through. A tool's own
 * refusal reaches the phone inside the host's `extension_error` with the tool's code in its
 * details (a finished stocktake is a `conflict`); the same envelope with any other code is the
 * tool failing to run, and the count waits to be sent again.
 */
export function countRefused(error: unknown): boolean {
  if (isRefusal(error)) return true;
  const e = error as { code?: unknown; details?: { code?: unknown } } | null;
  return (
    e?.code === "extension_error" &&
    typeof e.details?.code === "string" &&
    TOOL_REFUSALS.has(e.details.code)
  );
}

/** How many of the host's answers one person's phone keeps: the oldest make way. */
const KEPT_ANSWERS = 40;

/**
 * What a phone app gives the counting screens so counts survive poor signal: the outbox its
 * counts wait in and somewhere to keep the host's answers. Everything is kept under `owner`,
 * which names the host and the signed-in person, so one person's counts are never sent as
 * another's and one never reads what the host answered another.
 *
 * `count` sends one count to the host: the app's call of x.stockkeeping.count, or countMine for
 * a place's holder. `forget` is for signing out: it empties the answers kept for this person.
 * Counts not yet sent are left where they are, to be sent when the same person signs in again.
 */
export function createKeptCounts(options: {
  storage: OutboxStorage;
  owner: string;
  count: (input: ReturnType<typeof countInputOf>) => Promise<unknown>;
}): { outbox: CountOutbox; storage: OutboxStorage; forget: () => Promise<void> } {
  const { storage } = options;
  const prefix = `stockkeeping.v1.${options.owner}.`;
  const indexKey = `${prefix}index`;
  let names: string[] | null = null;
  let last: Promise<unknown> = Promise.resolve();
  async function index(): Promise<string[]> {
    if (names) return names;
    try {
      const parsed: unknown = JSON.parse((await storage.getItem(indexKey)) || "[]");
      names = Array.isArray(parsed) ? parsed.filter((n) => typeof n === "string") : [];
    } catch {
      names = [];
    }
    return names;
  }
  /** One write at a time, so the list of what is kept stays true. */
  function inTurn(work: () => Promise<void>): Promise<void> {
    const done = last.then(work);
    last = done.catch(() => undefined);
    return done;
  }
  const answers: OutboxStorage = {
    getItem: (name) => storage.getItem(prefix + name),
    setItem: (name, value) =>
      inTurn(async () => {
        const now = [...(await index()).filter((n) => n !== name), name];
        const gone = now.splice(0, Math.max(0, now.length - KEPT_ANSWERS));
        for (const old of gone) await storage.setItem(prefix + old, "");
        await storage.setItem(prefix + name, value);
        await storage.setItem(indexKey, JSON.stringify(now));
        names = now;
      }),
  };
  return {
    outbox: createOutbox<KeptCount>({
      storage,
      key: `${prefix}counts`,
      send: (write) => options.count(countInputOf(write.input)),
      words: refusalWords,
      refused: countRefused,
    }),
    storage: answers,
    forget: () =>
      inTurn(async () => {
        for (const name of await index()) await storage.setItem(prefix + name, "");
        await storage.setItem(indexKey, "[]");
        names = [];
      }),
  };
}

// --- Hooks ---------------------------------------------------------------------------------------

export const STOCK_HOOKS_CALL = {
  useStockList: ["x.stockkeeping.stockList"],
  useOpeningStock: ["stock.opening"],
  useCorrectStock: ["stock.adjust"],
  usePlaces: ["x.stockkeeping.places"],
  useStockAt: ["x.stockkeeping.stockAt"],
  useStocktakes: ["x.stockkeeping.stocktakes"],
  useStocktake: ["x.stockkeeping.stocktake"],
  useStartStocktake: ["x.stockkeeping.startStocktake"],
  useCount: ["x.stockkeeping.count"],
  useFinishStocktake: ["x.stockkeeping.finishStocktake"],
  useUndoFinish: ["x.stockkeeping.undoFinish"],
  useMyPlaces: ["x.stockkeeping.myPlaces"],
  useMyStockAt: ["x.stockkeeping.myStockAt"],
  useMyStocktake: ["x.stockkeeping.myStocktake"],
  useCountMine: ["x.stockkeeping.countMine"],
  useUseMine: ["x.stockkeeping.useMine"],
  usePutBackMine: ["x.stockkeeping.putBackMine"],
  useTransfers: ["x.stockkeeping.transfers"],
  useSetMinimum: ["x.stockkeeping.setMinimum"],
  useAskTransfer: ["x.stockkeeping.askTransfer"],
  useSendTransfer: ["x.stockkeeping.sendTransfer"],
  useReceiveTransfer: ["x.stockkeeping.receiveTransfer"],
  useCancelTransfer: ["x.stockkeeping.cancelTransfer"],
  useStaff: ["user.list"],
  useMyTransfers: ["x.stockkeeping.myTransfers"],
  useSendMine: ["x.stockkeeping.sendMine"],
  useUndoSendMine: ["x.stockkeeping.undoSendMine"],
  useReceiveMine: ["x.stockkeeping.receiveMine"],
  useUndoReceiveMine: ["x.stockkeeping.undoReceiveMine"],
  useCancelMine: ["x.stockkeeping.cancelMine"],
  usePartsToAsk: ["x.stockkeeping.partsToAsk"],
  useAskMine: ["x.stockkeeping.askMine"],
  useCancelAskMine: ["x.stockkeeping.cancelAskMine"],
} as const;

/**
 * Hooks for a React or React Native app:
 * `const stock = createStockHooks({ useQuery, useMutation }, api)`. `api` is the client the
 * screen's user holds; the hooks it cannot back are not there.
 */
export function createStockHooks<C extends ClientHolding>(
  react: { useQuery: UseQuery; useMutation: UseMutation },
  client: C,
) {
  return packHooks(client, STOCK_HOOKS_CALL, (api: StockClient) => allStockHooks(react, api));
}

function allStockHooks(react: { useQuery: UseQuery; useMutation: UseMutation }, api: StockClient) {
  const { useQuery, useMutation } = react;
  return {
    /** Every part with each place's number and the total. */
    useStockList(input: In<"x.stockkeeping.stockList"> = {}) {
      return useQuery(api.query("x.stockkeeping.stockList", input));
    },
    /** A part's first number at a place (the host's; needs stock:adjust). */
    useOpeningStock() {
      return useMutation(api.mutation("stock.opening"));
    },
    /** A correction of a part's number at a place, with why (the host's; needs stock:adjust). */
    useCorrectStock() {
      return useMutation(api.mutation("stock.adjust"));
    },
    /** The places in use, each with its open stocktake and when it was last counted. */
    usePlaces(enabled = true) {
      return useQuery({ ...api.query("x.stockkeeping.places", {}), enabled });
    },
    /** What one place holds; with `search`, parts by name, held there or not. */
    useStockAt(input: In<"x.stockkeeping.stockAt"> | null) {
      return useQuery({
        ...api.query("x.stockkeeping.stockAt", input ?? { placeId: "" }),
        enabled: input !== null,
      });
    },
    /** The stocktakes, newest first. */
    useStocktakes(input: In<"x.stockkeeping.stocktakes"> = {}) {
      return useQuery(api.query("x.stockkeeping.stocktakes", input));
    },
    /** One stocktake: its counts, what is not counted and what differs. */
    useStocktake(stocktakeId: string | null) {
      return useQuery({
        ...api.query("x.stockkeeping.stocktake", { stocktakeId: stocktakeId ?? "" }),
        enabled: Boolean(stocktakeId),
      });
    },
    /** Start a stocktake of a place; refused while one of it is not finished. */
    useStartStocktake() {
      return useMutation(api.mutation("x.stockkeeping.startStocktake"));
    },
    /** Enter a count. Send `countId` from `newCountId()`, the same again on a retry. */
    useCount() {
      return useMutation(api.mutation("x.stockkeeping.count"));
    },
    /** Finish a stocktake: the place's stock becomes what was counted. */
    useFinishStocktake() {
      return useMutation(api.mutation("x.stockkeeping.finishStocktake"));
    },
    /** Undo a finish, while it can be: the place goes back and the counts carry on. */
    useUndoFinish() {
      return useMutation(api.mutation("x.stockkeeping.undoFinish"));
    },
    /** The places I hold (my van), each with its open stocktake. */
    useMyPlaces(enabled = true) {
      return useQuery({ ...api.query("x.stockkeeping.myPlaces", {}), enabled });
    },
    /** What a place I hold has in it. */
    useMyStockAt(input: In<"x.stockkeeping.myStockAt"> | null) {
      return useQuery({
        ...api.query("x.stockkeeping.myStockAt", input ?? { placeId: "" }),
        enabled: input !== null,
      });
    },
    /** The stocktake being counted at a place I hold, or null. */
    useMyStocktake(placeId: string | null) {
      return useQuery({
        ...api.query("x.stockkeeping.myStocktake", { placeId: placeId ?? "" }),
        enabled: Boolean(placeId),
      });
    },
    /** Enter a count in the stocktake of a place I hold. */
    useCountMine() {
      return useMutation(api.mutation("x.stockkeeping.countMine"));
    },
    /** Take a part off a place I hold as I use it. Send `requestId` from `newCountId()`. */
    useUseMine() {
      return useMutation(api.mutation("x.stockkeeping.useMine"));
    },
    /** Put back a part I took by mistake, while it can be. */
    usePutBackMine() {
      return useMutation(api.mutation("x.stockkeeping.putBackMine"));
    },
    /** The transfers not ended, and the last that ended. */
    useTransfers() {
      return useQuery(api.query("x.stockkeeping.transfers", {}));
    },
    /** Set the fewest of a part a place should hold; 0 clears it. */
    useSetMinimum() {
      return useMutation(api.mutation("x.stockkeeping.setMinimum"));
    },
    /** Ask for parts to go from one place to another. Send `requestId` from `newTransferId()`. */
    useAskTransfer() {
      return useMutation(api.mutation("x.stockkeeping.askTransfer"));
    },
    /** Mark a transfer sent: its parts come off the place they leave. */
    useSendTransfer() {
      return useMutation(api.mutation("x.stockkeeping.sendTransfer"));
    },
    /** Receive a sent transfer: what arrived is added where it went. */
    useReceiveTransfer() {
      return useMutation(api.mutation("x.stockkeeping.receiveTransfer"));
    },
    /** Take a transfer back; one already sent only with `putBack`. */
    useCancelTransfer() {
      return useMutation(api.mutation("x.stockkeeping.cancelTransfer"));
    },
    /** The staff by name. */
    useStaff() {
      return useQuery(api.query("user.list", { fields: ["id", "name"], limit: 200 }));
    },
    /** The transfers not ended that leave or come to a place I hold. */
    useMyTransfers(enabled = true) {
      return useQuery({ ...api.query("x.stockkeeping.myTransfers", {}), enabled });
    },
    /** Send a transfer that leaves a place I hold. */
    useSendMine() {
      return useMutation(api.mutation("x.stockkeeping.sendMine"));
    },
    /** Undo a send I made, while it can be: the parts go back and it is asked for again. */
    useUndoSendMine() {
      return useMutation(api.mutation("x.stockkeeping.undoSendMine"));
    },
    /** Receive a sent transfer that comes to a place I hold. */
    useReceiveMine() {
      return useMutation(api.mutation("x.stockkeeping.receiveMine"));
    },
    /** Undo a receipt I made, while it can be: the transfer is sent and not received again. */
    useUndoReceiveMine() {
      return useMutation(api.mutation("x.stockkeeping.undoReceiveMine"));
    },
    /** Cancel a transfer already sent from a place I hold: its parts go back there. */
    useCancelMine() {
      return useMutation(api.mutation("x.stockkeeping.cancelMine"));
    },
    /** The parts a place I hold can ask the warehouse for, with what each of the two holds. */
    usePartsToAsk(placeId: string, search = "", enabled = true) {
      const term = search.trim();
      return useQuery({
        ...api.query("x.stockkeeping.partsToAsk", {
          placeId,
          ...(term.length >= 2 ? { search: term } : {}),
        }),
        enabled,
      });
    },
    /** Ask the warehouse for parts for a place I hold. */
    useAskMine() {
      return useMutation(api.mutation("x.stockkeeping.askMine"));
    },
    /** Cancel a transfer I asked for, before it is sent. */
    useCancelAskMine() {
      return useMutation(api.mutation("x.stockkeeping.cancelAskMine"));
    },
  };
}

/** Every hook of this entry. A block takes the ones it calls: `Pick<StockHooks, "useStocktakes">`. */
export type StockHooks = ReturnType<typeof allStockHooks>;

/** The hooks each part of the screens takes, named here once. */
export type StockScreenHooks = Pick<
  StockHooks,
  "useStockList" | "useOpeningStock" | "useCorrectStock" | "useSetMinimum"
> &
  MoveStockHooks;
export type StockChangeHooks = Pick<
  StockHooks,
  "useOpeningStock" | "useCorrectStock" | "useSetMinimum"
>;
/** Moving stock in from the list below minimum: the ask, its undo, and who holds each place. */
export type MoveStockHooks = Pick<StockHooks, "useAskTransfer" | "useCancelTransfer"> &
  Partial<Pick<StockHooks, "useStaff">>;
export type TransfersHooks = Pick<
  StockHooks,
  "useTransfers" | "useSendTransfer" | "useReceiveTransfer" | "useCancelTransfer"
> &
  Partial<Pick<StockHooks, "useStaff">>;
export type StartStocktakeHooks = Pick<StockHooks, "usePlaces" | "useStartStocktake">;
/** Using a part from the van: the places I hold, what one has, the use and its undo. */
export type UsePartHooks = Pick<
  StockHooks,
  "useMyPlaces" | "useMyStockAt" | "useUseMine" | "usePutBackMine"
>;
export type MyStockHooks = Pick<
  StockHooks,
  "useMyPlaces" | "useMyStockAt" | "useMyStocktake" | "useCountMine"
>;
/** Moving stock on the phone: what leaves and comes to the places I hold, and each act on it. */
export type MyTransfersHooks = Pick<
  StockHooks,
  | "useMyPlaces"
  | "useMyTransfers"
  | "useSendMine"
  | "useUndoSendMine"
  | "useReceiveMine"
  | "useUndoReceiveMine"
  | "useCancelMine"
  | "usePartsToAsk"
  | "useAskMine"
  | "useCancelAskMine"
>;
