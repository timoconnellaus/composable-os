// Sample answers for the Stock pack's previews: a van being counted, and two finished stocktakes.
import type { StockOperations } from "@composable-os/pack-stockkeeping/client";

type Out<N extends keyof StockOperations> = StockOperations[N]["output"];
type Row = Out<"x.stockkeeping.stocktakes">["stocktakes"][number];

const row = (over: Partial<Row> & Pick<Row, "id" | "place">): Row => ({
  state: "finished",
  startedBy: "usr_pat",
  startedByName: "Pat Marsh",
  startedAt: "2026-11-27T03:50:00.000Z",
  finishedBy: "usr_pat",
  finishedByName: "Pat Marsh",
  finishedAt: "2026-11-27T04:25:00.000Z",
  undone: false,
  continues: null,
  partsCounted: 15,
  partsLeft: null,
  differences: 3,
  ...over,
});

const van1 = row({
  id: "rec_take_van1",
  place: { id: "rec_van1", name: "Van 1" },
  state: "counting",
  startedAt: "2026-12-04T04:40:00.000Z",
  finishedBy: null,
  finishedByName: null,
  finishedAt: null,
  partsCounted: 11,
  partsLeft: 5,
  differences: null,
});

export const stocktakes: Out<"x.stockkeeping.stocktakes"> = {
  stocktakes: [
    van1,
    row({ id: "rec_take_van2", place: { id: "rec_van2", name: "Van 2" } }),
    row({
      id: "rec_take_warehouse",
      place: { id: "rec_warehouse", name: "Warehouse" },
      startedAt: "2026-10-30T03:00:00.000Z",
      finishedAt: "2026-10-30T04:05:00.000Z",
      partsCounted: 17,
      differences: 0,
    }),
  ],
};

export const places: Out<"x.stockkeeping.places"> = {
  places: [
    {
      id: "rec_van1",
      name: "Van 1",
      kind: "vehicle",
      stocktakeId: van1.id,
      lastFinishedAt: null,
    },
    {
      id: "rec_van2",
      name: "Van 2",
      kind: "vehicle",
      stocktakeId: null,
      lastFinishedAt: "2026-11-27T04:25:00.000Z",
    },
    {
      id: "rec_warehouse",
      name: "Warehouse",
      kind: "warehouse",
      stocktakeId: null,
      lastFinishedAt: "2026-10-30T04:05:00.000Z",
    },
  ],
};

type Line = Out<"x.stockkeeping.stocktake">["lines"][number];
const line = (
  partId: string,
  name: string,
  counted: number,
  recorded = counted,
  unit: string | null = null,
): Line => ({
  id: `rec_line_${partId}`,
  partId,
  name,
  code: null,
  unit,
  counted,
  recorded,
  moved: 0,
  final: counted,
  difference: counted - recorded,
  countedBy: "usr_pat",
  countedByName: "Pat Marsh",
  countedAt: "2026-12-04T04:45:00.000Z",
  firstCountedByName: null,
});

export const stocktake: Out<"x.stockkeeping.stocktake"> = {
  ...van1,
  lines: [
    line("basin", "Basin mixer, chrome", 1),
    line("cartridge", "Ceramic disc cartridge 35 mm", 3),
    line("inlet", "Cistern inlet valve", 2),
    line("outlet", "Cistern outlet valve", 2),
    line("thermo", "Cooktop thermocouple", 2),
    line("tube15", "Copper tube 15 mm, 3 m", 4, 4, "Lengths"),
    line("tube20", "Copper tube 20 mm, 3 m", 2, 2, "Lengths"),
    line("hose300", "Flexi hose 300 mm", 5),
    line("hose450", "Flexi hose 450 mm", 5),
    line("cock", "Mini cistern cock 15 mm", 6),
    line("plv", "Pressure limiting valve 500 kPa", 1),
  ],
  notCounted: [
    { partId: "tape", name: "PTFE tape", code: null, unit: "Rolls", onHand: 6 },
    { partId: "pipe", name: "PVC pipe 100 mm, 3 m", code: null, unit: "Lengths", onHand: 1 },
    { partId: "washers", name: "Tap washers 12 mm", code: null, unit: "Boxes of 50", onHand: 1 },
    { partId: "valve", name: "Tempering valve 15 mm", code: null, unit: null, onHand: 1 },
    { partId: "trap", name: "PVC trap 50 mm", code: null, unit: null, onHand: 1 },
  ],
  short: 0,
  over: 0,
  undoUntil: null,
};

/** The staff by name, as the host's `user.list` answers them. Every name is made up. */
export const staff = {
  items: [
    { id: "usr_sam", name: "Sam Okafor" },
    { id: "usr_dale", name: "Dale Nguyen" },
    { id: "usr_pat", name: "Pat Marsh" },
  ],
  nextCursor: null,
};

const allPlaces = [
  { id: "rec_van1", name: "Van 1", kind: "vehicle", holders: ["usr_sam"] },
  { id: "rec_van2", name: "Van 2", kind: "vehicle", holders: ["usr_dale"] },
  { id: "rec_warehouse", name: "Warehouse", kind: "warehouse", holders: ["usr_pat"] },
];
const part = (
  partId: string,
  name: string,
  numbers: [number, number, number],
  unit: string | null = null,
  least: [number, number, number] = [0, 0, 0],
): Out<"x.stockkeeping.stockList">["parts"][number] => {
  const at = allPlaces.flatMap((place, i) =>
    numbers[i] ? [{ placeId: place.id, onHand: numbers[i] as number }] : [],
  );
  return {
    partId,
    name,
    code: null,
    unit,
    total: at.reduce((sum, row) => sum + row.onHand, 0),
    at,
    minimums: allPlaces.flatMap((place, i) =>
      least[i] ? [{ placeId: place.id, minimum: least[i] as number }] : [],
    ),
    // One transfer is asked for: two traps from the Warehouse to Van 1.
    moving:
      partId === "trap"
        ? [
            { placeId: "rec_van1", in: 2, out: 0 },
            { placeId: "rec_warehouse", in: 0, out: 2 },
          ]
        : [],
  };
};

export const stockList: Out<"x.stockkeeping.stockList"> = {
  places: allPlaces,
  parts: [
    part("basin", "Basin mixer, chrome", [1, 1, 4]),
    part("cartridge", "Ceramic disc cartridge 35 mm", [3, 0, 14], null, [2, 2, 8]),
    part("tube15", "Copper tube 15 mm, 3 m", [4, 3, 24], "Lengths"),
    part("hwu", "Electric hot water unit 250 L", [0, 0, 2]),
    part("hose450", "Flexi hose 450 mm", [5, 1, 8], null, [4, 4, 20]),
    part("tape", "PTFE tape", [6, 9, 40], "Rolls"),
    part("trap", "PVC trap 50 mm", [0, 3, 16], null, [2, 2, 8]),
  ],
  truncated: false,
  morePlaces: false,
};

/** A holder's van: what it has in it, and the stocktake of it being counted. */
export const myPlaces: Out<"x.stockkeeping.myPlaces"> = {
  places: [{ id: "rec_van1", name: "Van 1", kind: "vehicle", stocktakeId: van1.id }],
};
export const myStocktake: Out<"x.stockkeeping.myStocktake"> = { stocktake };
export const myStockAt: Out<"x.stockkeeping.myStockAt"> = {
  place: { id: "rec_van1", name: "Van 1" },
  parts: [
    ...stocktake.lines.map((l) => ({
      partId: l.partId,
      name: l.name,
      code: null,
      unit: l.unit,
      onHand: l.recorded,
    })),
    ...stocktake.notCounted,
  ],
  nextCursor: null,
};

const transferLine = (
  partId: string,
  name: string,
  quantity: number,
  held: [number, number] | null,
  arrived: number | null = null,
) => ({
  partId,
  name,
  unit: null,
  quantity,
  arrived,
  atFrom: held ? held[0] : null,
  atTo: held ? held[1] : null,
});
const atVan1 = { id: "rec_van1", name: "Van 1" };
const atVan2 = { id: "rec_van2", name: "Van 2" };
const atWarehouse = { id: "rec_warehouse", name: "Warehouse" };

/** One asked for, one sent, and two that ended: one a part short, one cancelled and put back. */
export const transfers: Out<"x.stockkeeping.transfers"> = {
  open: [
    {
      id: "rec_t4",
      from: atWarehouse,
      to: atVan1,
      state: "asked",
      parts: 1,
      items: 2,
      short: 0,
      belowMinimum: false,
      restOf: null,
      askedByName: "Jo Marsh",
      askedAt: "2026-03-02T09:02:00.000Z",
      sentByName: null,
      sentAt: null,
      endedByName: null,
      endedAt: null,
      sendBy: ["usr_pat"],
      receiveBy: ["usr_sam"],
      lines: [transferLine("trap", "PVC trap 50 mm", 2, [16, 0])],
    },
    {
      id: "rec_t3",
      from: atWarehouse,
      to: atVan2,
      state: "sent",
      parts: 2,
      items: 5,
      short: 0,
      belowMinimum: false,
      restOf: null,
      askedByName: "Jo Marsh",
      askedAt: "2026-03-02T07:50:00.000Z",
      sentByName: "Pat Marsh",
      sentAt: "2026-03-02T08:40:00.000Z",
      endedByName: null,
      endedAt: null,
      sendBy: ["usr_pat"],
      receiveBy: ["usr_dale"],
      lines: [
        transferLine("cartridge", "Ceramic disc cartridge 35 mm", 2, [14, 0]),
        transferLine("hose450", "Flexi hose 450 mm", 3, [8, 1]),
      ],
    },
  ],
  ended: [
    {
      id: "rec_t2",
      from: atWarehouse,
      to: atVan1,
      state: "received",
      parts: 2,
      items: 5,
      short: 1,
      belowMinimum: false,
      restOf: null,
      askedByName: "Jo Marsh",
      askedAt: "2026-02-27T09:00:00.000Z",
      sentByName: "Pat Marsh",
      sentAt: "2026-02-27T13:15:00.000Z",
      endedByName: "Sam Okafor",
      endedAt: "2026-02-27T14:05:00.000Z",
      sendBy: ["usr_pat"],
      receiveBy: ["usr_sam"],
      lines: [
        transferLine("hose300", "Flexi hose 300 mm", 3, null, 2),
        transferLine("tape", "PTFE tape", 2, null, 2),
      ],
    },
    {
      id: "rec_t1",
      from: atVan2,
      to: atVan1,
      state: "returned",
      parts: 1,
      items: 1,
      short: 0,
      belowMinimum: false,
      restOf: null,
      askedByName: "Sam Okafor",
      askedAt: "2026-02-26T07:50:00.000Z",
      sentByName: "Dale Nguyen",
      sentAt: "2026-02-26T08:10:00.000Z",
      endedByName: "Jo Marsh",
      endedAt: "2026-02-26T08:30:00.000Z",
      sendBy: ["usr_dale"],
      receiveBy: ["usr_sam"],
      lines: [transferLine("basin", "Basin mixer, chrome", 1, null, 1)],
    },
  ],
  truncated: false,
};

/** What leaves and comes to the van its holder has: the open transfers with Van 1 at either end. */
export const myTransfers: Out<"x.stockkeeping.myTransfers"> = {
  placeIds: ["rec_van1"],
  open: transfers.open.filter((t) => t.from.id === "rec_van1" || t.to.id === "rec_van1"),
  askedByMe: [],
};
