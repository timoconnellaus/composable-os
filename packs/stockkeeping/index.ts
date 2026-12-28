// Stock (stage 105, ADR 1130 decision 6, ADR 1387): the parts a business keeps, the places that
// hold them (a warehouse, each van) and stocktakes of a place. General: nothing here knows a
// trade, and it requires no other pack. Its id is `stockkeeping`, not `stock`: the host's own
// permission `stock:adjust` reserves that namespace, so no pack may mint permissions in it.
//
// What another pack sells may be counted as a part (the host's `stock.countAs`, ADR 1930): nothing
// here knows of it, and the part's numbers are then the thing sold's too.
//
// What is the host's and not this pack's (ADRs 0680, 0681, 1387): how many of a part a place
// holds (a ledger nobody edits and a level for each place the database keeps), opening stock and
// corrections (`stock.opening`, `stock.adjust`, a person's with stock:adjust), that finishing
// a stocktake sets the place to what was counted (`stockMoves`, `set`, in the batch of the move),
// and that a transfer's parts leave one place as it is sent and reach the other as it is received.
// The pack's tools start a stocktake, keep the counts, say what differs and move the stocktake;
// they never write a number of stock.
//
// Who does what:
//   - parts, places and who holds a place are ordinary records: admins and members write them;
//   - stockkeeping:count (every admin and member, and the stockroom role): starting a stocktake,
//     counting, finishing it and undoing the finish, at any place; setting a part's minimum at
//     a place; and asking for, sending, receiving and cancelling a transfer between places
//     (transfers.ts, ADR 1890);
//   - a place's holder (a staff account named on it: a tradie and their van) reads that place's
//     stock and counts it while a stocktake of it is open, through the tools every staff account
//     may call (`myPlaces`, `myStockAt`, `myStocktake`, `countMine`), which answer only for a
//     place the caller holds. A holder neither starts nor finishes one. A holder also takes a
//     part off their place as they use it (`useMine`, the host moving the stock as the use is
//     made) and puts back one taken by mistake (`putBackMine`), each in person.
// No customer and nobody in the public reads anything here: no object declares a customer and no
// tool is open to them.
import { defineExtension } from "@composable-os/sdk";
import {
  COUNT,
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
  USE,
  undoFinish,
  useMine,
} from "./tools.ts";
import {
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
} from "./transfers.ts";

export default defineExtension({
  id: "stockkeeping",
  version: "0.1.0",
  contractVersion: 1,
  tier: "general",
  label: "Stock",
  description:
    "Parts, the places that hold them (a warehouse, each van) and stocktakes: count a place, " +
    "see what is short or over, and set its stock to what was counted.",
  permissions: {
    operations: ["stock.levels", "stock.movements"],
    modules: ["ops"],
  },
  objects: {
    place: {
      label: "Stock place",
      plural: "Stock places",
      icon: "warehouse",
      titleField: "name",
      byHand: { label: "New stock place", fields: ["name", "kind"] },
      description: "Where stock is kept: the warehouse, a van, a second site.",
      place: { key: "stock", order: 40 },
      fields: {
        name: { type: "text", label: "Name", required: true },
        kind: {
          type: "select",
          label: "Kind",
          required: true,
          default: "warehouse",
          options: [
            { value: "warehouse", label: "Warehouse" },
            { value: "vehicle", label: "Vehicle" },
            { value: "other", label: "Other" },
          ],
        },
        inUse: {
          type: "boolean",
          label: "In use",
          default: true,
          description: "A place no longer used keeps its history and is left out of new counts.",
        },
        // Which of the business's locations it is at (ADR 2452): what is sold there comes off it.
        location: {
          type: "relation",
          label: "Location",
          to: "location",
          description: "What is sold at this location comes off this place. Empty for a van.",
        },
      },
      order: ["name", "kind", "location", "inUse"],
    },
    holder: {
      label: "Place holder",
      plural: "Place holders",
      icon: "user",
      // Named after its place when nobody names it: "Van 2".
      titleField: "name",
      titleDefault: { from: ["place"] },
      byHand: { label: "New place holder", fields: ["place", "staff"] },
      description:
        "A staff account that holds a place (a {term:staffmember} and their van): they read its stock and " +
        "count it in a stocktake. A place has any number.",
      place: { key: "stock", order: 41 },
      fields: {
        name: { type: "text", label: "Name" },
        place: { type: "relation", label: "Place", to: "stockkeeping.place", required: true },
        staff: { type: "user", label: "Person", required: true },
      },
      indexes: [["staff"], ["place"]],
      unique: [{ fields: ["place", "staff"] }],
      order: ["place", "staff", "name"],
    },
    part: {
      label: "Part",
      plural: "Parts",
      icon: "package",
      titleField: "name",
      byHand: { label: "New part", fields: ["name", "code", "unit"] },
      description: "Something kept and used. The host keeps how many each place holds.",
      place: { key: "stock", order: 10 },
      fields: {
        name: { type: "text", label: "Name", required: true },
        code: { type: "text", label: "Code", description: "The supplier's or your own code." },
        unit: {
          type: "text",
          label: "Counted in",
          description: 'What one of it is: "Lengths", "Rolls", "Boxes of 50". Empty: each.',
        },
        notes: { type: "longText", label: "Notes" },
        inUse: { type: "boolean", label: "In use", default: true },
      },
      indexes: [["code"], ["name"]],
      order: ["name", "code", "unit", "notes", "inUse"],
      stock: { places: "stockkeeping.place", placesAt: "location" },
    },
    stocktake: {
      label: "Stocktake",
      plural: "Stocktakes",
      icon: "clipboard-list",
      titleField: "name",
      description:
        "One count of one place. Made, counted and finished only by the pack's tools; " +
        "finishing sets the place's stock to what was counted.",
      fields: {
        name: { type: "text", label: "Name", readOnly: true },
        place: { type: "relation", label: "Place", to: "stockkeeping.place", readOnly: true },
        state: {
          type: "select",
          label: "State",
          options: [
            { value: "counting", label: "Counting" },
            { value: "finished", label: "Finished" },
          ],
        },
        startedBy: { type: "user", label: "Started by", readOnly: true },
        startedByName: { type: "text", label: "Started by (name)", readOnly: true },
        startedAt: { type: "datetime", label: "Started", readOnly: true },
        finishedBy: { type: "user", label: "Finished by", readOnly: true },
        finishedByName: { type: "text", label: "Finished by (name)", readOnly: true },
        finishedAt: { type: "datetime", label: "Finished", readOnly: true },
        partsCounted: { type: "number", label: "Parts counted", readOnly: true, min: 0 },
        differences: {
          type: "number",
          label: "Differences",
          readOnly: true,
          min: 0,
          description: "Parts counted above or below what was recorded, kept when it finished.",
        },
        undoes: {
          type: "relation",
          label: "Undoes",
          to: "stockkeeping.stocktake",
          readOnly: true,
          description: "Set on the stocktake that put a place back after a finish was undone.",
        },
        continues: {
          type: "relation",
          label: "Continues",
          to: "stockkeeping.stocktake",
          readOnly: true,
          description: "Set on the stocktake that carries on the counts of an undone one.",
        },
        requestKey: { type: "text", label: "Request key", readOnly: true, internal: true },
      },
      indexes: [["place", "state"], ["state", "startedAt"], ["undoes"]],
      // A place has at most one stocktake not finished; a retried start makes one.
      // And a finish is undone once: two undos at once make one stocktake that puts it back.
      unique: [
        { fields: ["place"], states: ["counting"] },
        { fields: ["requestKey"] },
        { fields: ["undoes"] },
      ],
      states: {
        field: "state",
        initial: "counting",
        create: { requires: ["place"] },
        moves: [
          {
            from: "counting",
            to: "finished",
            by: ["host"],
            // startStocktake leaves the state only to send an undo's own stocktake, left by an
            // undo that died halfway, to Trash; it finishes nothing.
            tools: ["finishStocktake", "undoFinish", "startStocktake"],
            final: true,
          },
        ],
      },
      order: [
        "name",
        "place",
        "state",
        "startedBy",
        "startedByName",
        "startedAt",
        "finishedBy",
        "finishedByName",
        "finishedAt",
        "partsCounted",
        "differences",
        "undoes",
        "continues",
        "requestKey",
      ],
    },
    use: {
      label: "Part used",
      plural: "Parts used",
      icon: "package-minus",
      titleField: "name",
      description:
        "Some of one part taken from one place and used (on a job, from a van). Made only by " +
        "the pack's tools; being used takes it off the place.",
      navigation: "none",
      fields: {
        name: { type: "text", label: "Name", readOnly: true },
        part: { type: "relation", label: "Part", to: "stockkeeping.part", readOnly: true },
        place: { type: "relation", label: "Place", to: "stockkeeping.place", readOnly: true },
        quantity: { type: "number", label: "How many", readOnly: true, min: 1 },
        usedOn: {
          type: "text",
          label: "Used on",
          readOnly: true,
          description: "What it was used on, in words: a job's address or number.",
        },
        state: {
          type: "select",
          label: "State",
          options: [
            { value: "taking", label: "Being taken" },
            { value: "used", label: "Used" },
          ],
        },
        usedBy: { type: "user", label: "Used by", readOnly: true },
        usedByName: { type: "text", label: "Used by (name)", readOnly: true },
        usedAt: { type: "datetime", label: "Used", readOnly: true },
        requestKey: { type: "text", label: "Request key", readOnly: true, internal: true },
      },
      indexes: [["place", "usedAt"], ["part"], ["usedBy", "usedAt"]],
      // A press sent twice (poor signal) makes one.
      unique: [{ fields: ["requestKey"] }],
      states: {
        field: "state",
        initial: "taking",
        create: { requires: ["part", "place", "quantity"] },
        moves: [{ from: "taking", to: "used", by: ["host"], tools: ["useMine"], final: true }],
      },
      stockMoves: {
        move: "remove",
        on: "part",
        quantity: "quantity",
        when: "used",
        kind: "used",
        place: "place",
        note: "usedOn",
      },
      order: ["name", "part", "place", "quantity", "usedOn", "state", "usedByName", "usedAt"],
    },
    putback: {
      label: "Part put back",
      plural: "Parts put back",
      icon: "package-plus",
      titleField: "name",
      description:
        "A part used by mistake, put back where it came from. Made only by the pack's tool, " +
        "once for a use; being put back adds it to the place again.",
      navigation: "none",
      fields: {
        name: { type: "text", label: "Name", readOnly: true },
        use: { type: "relation", label: "Use", to: "stockkeeping.use", readOnly: true },
        part: { type: "relation", label: "Part", to: "stockkeeping.part", readOnly: true },
        place: { type: "relation", label: "Place", to: "stockkeeping.place", readOnly: true },
        quantity: { type: "number", label: "How many", readOnly: true, min: 1 },
        state: {
          type: "select",
          label: "State",
          options: [
            { value: "putting", label: "Being put back" },
            { value: "back", label: "Put back" },
          ],
        },
        putBackBy: { type: "user", label: "Put back by", readOnly: true },
        putBackByName: { type: "text", label: "Put back by (name)", readOnly: true },
        putBackAt: { type: "datetime", label: "Put back", readOnly: true },
      },
      indexes: [["use"], ["part"]],
      // A use is put back once: two presses of Undo make one.
      unique: [{ fields: ["use"] }],
      states: {
        field: "state",
        initial: "putting",
        create: { requires: ["use", "part", "place", "quantity"] },
        moves: [{ from: "putting", to: "back", by: ["host"], tools: ["putBackMine"], final: true }],
      },
      stockMoves: {
        move: "add",
        on: "part",
        quantity: "quantity",
        when: "back",
        kind: "returned",
        place: "place",
      },
      order: ["name", "use", "part", "place", "quantity", "state", "putBackByName", "putBackAt"],
    },
    countline: {
      label: "Count",
      plural: "Counts",
      icon: "hash",
      titleField: "name",
      description:
        "One part counted in one stocktake: what was counted, what the place held, and the " +
        "number the place is set to when the stocktake is finished.",
      navigation: "none",
      fields: {
        name: { type: "text", label: "Name", readOnly: true },
        stocktake: {
          type: "relation",
          label: "Stocktake",
          to: "stockkeeping.stocktake",
          readOnly: true,
        },
        part: { type: "relation", label: "Part", to: "stockkeeping.part", readOnly: true },
        counted: { type: "number", label: "Counted", readOnly: true, min: 0 },
        recorded: {
          type: "number",
          label: "Recorded",
          readOnly: true,
          description: "What the place held of the part when it was counted.",
        },
        moved: {
          type: "number",
          label: "Moved since",
          readOnly: true,
          description: "What came on or off the place after the part was counted.",
        },
        final: {
          type: "number",
          label: "Set to",
          readOnly: true,
          min: 0,
          description: "Counted, with what moved since: what finishing sets the place to.",
        },
        countedBy: { type: "user", label: "Counted by", readOnly: true },
        countedByName: { type: "text", label: "Counted by (name)", readOnly: true },
        countedAt: { type: "datetime", label: "Counted", readOnly: true },
        firstCountedBy: { type: "user", label: "First counted by", readOnly: true },
        firstCountedByName: { type: "text", label: "First counted by (name)", readOnly: true },
        countKey: { type: "text", label: "Count key", readOnly: true, internal: true },
      },
      indexes: [["stocktake"], ["part"]],
      unique: [{ fields: ["stocktake", "part"] }],
      stockMoves: {
        move: "set",
        on: "part",
        quantity: "final",
        when: "finished",
        through: "stocktake",
        place: "place",
      },
      order: [
        "name",
        "stocktake",
        "part",
        "counted",
        "recorded",
        "moved",
        "final",
        "countedBy",
        "countedByName",
        "countedAt",
        "firstCountedBy",
        "firstCountedByName",
        "countKey",
      ],
    },
    minimum: {
      label: "Minimum",
      plural: "Minimums",
      icon: "arrow-down-to-line",
      titleField: "name",
      description:
        "The fewest of one part one place should hold. Set by the pack's tool; a place below " +
        "it shows in the list of stock below minimum.",
      navigation: "none",
      fields: {
        name: { type: "text", label: "Name", readOnly: true },
        place: { type: "relation", label: "Place", to: "stockkeeping.place", readOnly: true },
        part: { type: "relation", label: "Part", to: "stockkeeping.part", readOnly: true },
        quantity: { type: "number", label: "Minimum", readOnly: true, min: 0 },
      },
      indexes: [["part"], ["place"]],
      unique: [{ fields: ["place", "part"] }],
      order: ["name", "place", "part", "quantity"],
    },
    transfer: {
      label: "Transfer",
      plural: "Transfers",
      icon: "arrow-left-right",
      titleField: "name",
      description:
        "Parts asked to go from one place to another. Made, sent, received and cancelled only " +
        "by the pack's tools. Being sent takes its parts off the place they leave; they are " +
        "added where they go when they are received.",
      navigation: "none",
      fields: {
        name: { type: "text", label: "Name", readOnly: true },
        from: { type: "relation", label: "From", to: "stockkeeping.place", readOnly: true },
        to: { type: "relation", label: "To", to: "stockkeeping.place", readOnly: true },
        state: {
          type: "select",
          label: "State",
          options: [
            { value: "asked", label: "Asked for" },
            { value: "sent", label: "Sent" },
            { value: "cancelled", label: "Cancelled" },
          ],
        },
        asked: {
          type: "text",
          label: "Asked for",
          readOnly: true,
          internal: true,
          description: "The parts and numbers its key was made for: the key asks for nothing else.",
        },
        ready: {
          type: "boolean",
          label: "Ready",
          readOnly: true,
          internal: true,
          description: "Its parts are all written: one not ready was left by a call that died.",
        },
        parts: { type: "number", label: "Parts", readOnly: true, min: 0 },
        items: { type: "number", label: "Items", readOnly: true, min: 0 },
        belowMinimum: {
          type: "boolean",
          label: "Leaves the place below minimum",
          readOnly: true,
          description:
            "Sending it left the place it came from below a part's minimum: one to order.",
        },
        askedBy: { type: "user", label: "Asked for by", readOnly: true },
        askedByName: { type: "text", label: "Asked for by (name)", readOnly: true },
        askedAt: { type: "datetime", label: "Asked for", readOnly: true },
        sentBy: { type: "user", label: "Sent by", readOnly: true },
        sentByName: { type: "text", label: "Sent by (name)", readOnly: true },
        sentAt: { type: "datetime", label: "Sent", readOnly: true },
        cancelledByName: { type: "text", label: "Cancelled by (name)", readOnly: true },
        cancelledAt: { type: "datetime", label: "Cancelled", readOnly: true },
        outcome: {
          type: "select",
          label: "Outcome",
          readOnly: true,
          description: "What became of a sent transfer: received where it went, or put back.",
          options: [
            { value: "received", label: "Received" },
            { value: "returned", label: "Put back" },
          ],
        },
        endedByName: { type: "text", label: "Received or put back by (name)", readOnly: true },
        endedAt: { type: "datetime", label: "Received or put back", readOnly: true },
        short: {
          type: "number",
          label: "Short",
          readOnly: true,
          min: 0,
          description: "Items sent that did not arrive.",
        },
        restOf: {
          type: "relation",
          label: "The rest of",
          to: "stockkeeping.transfer",
          readOnly: true,
          description: "The transfer sent with fewer than were asked for: this is what is left.",
        },
        again: {
          type: "relation",
          label: "Asked for again after",
          to: "stockkeeping.transfer",
          readOnly: true,
          description: "The transfer whose send was undone: this asks for the same parts again.",
        },
        requestKey: { type: "text", label: "Request key", readOnly: true, internal: true },
        token: {
          type: "text",
          label: "Being sent by call",
          readOnly: true,
          internal: true,
          description: "The call sending it: another call leaves it alone while it is new.",
        },
        tokenAt: { type: "datetime", label: "Being sent since", readOnly: true, internal: true },
      },
      indexes: [
        ["state", "askedAt"],
        ["from", "state"],
        ["to", "state"],
        ["outcome", "endedAt"],
      ],
      // A press sent twice makes one.
      unique: [{ fields: ["requestKey"] }],
      states: {
        field: "state",
        initial: "asked",
        create: { requires: ["from", "to"] },
        moves: [
          {
            from: "asked",
            to: "sent",
            by: ["host"],
            tools: ["sendTransfer", "sendMine"],
            final: true,
          },
          {
            from: "asked",
            to: "cancelled",
            by: ["host"],
            tools: ["cancelTransfer", "cancelAskMine"],
            final: true,
          },
        ],
      },
      order: [
        "name",
        "from",
        "to",
        "state",
        "parts",
        "items",
        "belowMinimum",
        "askedByName",
        "askedAt",
        "sentByName",
        "sentAt",
        "cancelledByName",
        "cancelledAt",
        "outcome",
        "endedByName",
        "endedAt",
        "short",
        "restOf",
        "again",
      ],
    },
    transferline: {
      label: "Transfer part",
      plural: "Transfer parts",
      icon: "package",
      titleField: "name",
      description:
        "One part of one transfer and how many of it. It comes off the place the transfer " +
        "leaves when the transfer is sent.",
      navigation: "none",
      fields: {
        name: { type: "text", label: "Name", readOnly: true },
        transfer: {
          type: "relation",
          label: "Transfer",
          to: "stockkeeping.transfer",
          readOnly: true,
        },
        part: { type: "relation", label: "Part", to: "stockkeeping.part", readOnly: true },
        quantity: { type: "number", label: "How many", readOnly: true, min: 1 },
        asked: {
          type: "number",
          label: "First asked for",
          readOnly: true,
          internal: true,
          min: 1,
          description: "What was asked for, where the place had fewer to send.",
        },
      },
      indexes: [["transfer"], ["part"]],
      unique: [{ fields: ["transfer", "part"] }],
      stockMoves: {
        move: "remove",
        on: "part",
        quantity: "quantity",
        when: "sent",
        through: "transfer",
        place: "from",
        kind: "moved_out",
      },
      order: ["name", "transfer", "part", "quantity"],
    },
    arrival: {
      label: "Transfer arrival",
      plural: "Transfer arrivals",
      icon: "package-check",
      titleField: "name",
      description:
        "Where a sent transfer's parts ended up, once for a transfer: received where it was " +
        "going, or put back where it came from when it was cancelled. Made only by the pack's " +
        "tools; arriving adds its parts to the place.",
      navigation: "none",
      fields: {
        name: { type: "text", label: "Name", readOnly: true },
        transfer: {
          type: "relation",
          label: "Transfer",
          to: "stockkeeping.transfer",
          readOnly: true,
        },
        place: { type: "relation", label: "Place", to: "stockkeeping.place", readOnly: true },
        kind: {
          type: "select",
          label: "Kind",
          readOnly: true,
          options: [
            { value: "received", label: "Received" },
            { value: "returned", label: "Put back" },
          ],
        },
        state: {
          type: "select",
          label: "State",
          options: [
            { value: "arriving", label: "Arriving" },
            { value: "arrived", label: "Arrived" },
          ],
        },
        by: { type: "user", label: "By", readOnly: true },
        byName: { type: "text", label: "By (name)", readOnly: true },
        at: { type: "datetime", label: "When", readOnly: true },
        token: {
          type: "text",
          label: "Made by call",
          readOnly: true,
          internal: true,
          description: "The call making it: another call leaves it alone while it is new.",
        },
        undo: {
          type: "boolean",
          label: "Made by an undone send",
          readOnly: true,
          internal: true,
          description: "Put back by Undo on a send, which asks for the transfer again.",
        },
        undoneOf: {
          type: "relation",
          label: "Undone receipt of",
          to: "stockkeeping.transfer",
          readOnly: true,
          description:
            "The transfer this received before the receipt was undone. It no longer ends it.",
        },
      },
      indexes: [["transfer"], ["place", "at"]],
      // A sent transfer ends once: received or put back, never both. An undone receipt lets go
      // of its transfer (undoneOf), which can then arrive again.
      unique: [{ fields: ["transfer"] }],
      states: {
        field: "state",
        initial: "arriving",
        create: { requires: ["transfer", "place", "kind"] },
        moves: [
          {
            from: "arriving",
            to: "arrived",
            by: ["host"],
            tools: [
              "receiveTransfer",
              "cancelTransfer",
              "receiveMine",
              "cancelMine",
              "undoSendMine",
            ],
            final: true,
          },
        ],
      },
      order: ["name", "transfer", "place", "kind", "state", "byName", "at"],
    },
    arrivalline: {
      label: "Arrived part",
      plural: "Arrived parts",
      icon: "package-plus",
      titleField: "name",
      description:
        "One part of one arrival and how many arrived. It is added to the arrival's place when " +
        "the arrival is made.",
      navigation: "none",
      fields: {
        name: { type: "text", label: "Name", readOnly: true },
        arrival: {
          type: "relation",
          label: "Arrival",
          to: "stockkeeping.arrival",
          readOnly: true,
        },
        part: { type: "relation", label: "Part", to: "stockkeeping.part", readOnly: true },
        quantity: { type: "number", label: "How many", readOnly: true, min: 1 },
      },
      indexes: [["arrival"], ["part"]],
      unique: [{ fields: ["arrival", "part"] }],
      stockMoves: {
        move: "add",
        on: "part",
        quantity: "quantity",
        when: "arrived",
        through: "arrival",
        place: "place",
        kind: "moved_in",
      },
      order: ["name", "arrival", "part", "quantity"],
    },
    unreceive: {
      label: "Undone receipt",
      plural: "Undone receipts",
      icon: "undo-2",
      titleField: "name",
      description:
        "A receipt of a transfer taken back by the one who made it, once for a receipt. Made " +
        "only by the pack's tools; being undone takes what arrived off the place again.",
      navigation: "none",
      fields: {
        name: { type: "text", label: "Name", readOnly: true },
        transfer: {
          type: "relation",
          label: "Transfer",
          to: "stockkeeping.transfer",
          readOnly: true,
        },
        arrival: {
          type: "relation",
          label: "Receipt",
          to: "stockkeeping.arrival",
          readOnly: true,
        },
        place: { type: "relation", label: "Place", to: "stockkeeping.place", readOnly: true },
        state: {
          type: "select",
          label: "State",
          options: [
            { value: "undoing", label: "Undoing" },
            { value: "undone", label: "Undone" },
          ],
        },
        by: { type: "user", label: "By", readOnly: true },
        byName: { type: "text", label: "By (name)", readOnly: true },
        at: { type: "datetime", label: "When", readOnly: true },
        finished: {
          type: "boolean",
          label: "Finished",
          readOnly: true,
          internal: true,
          description: "The transfer reads as sent again: one not finished was left by a call.",
        },
      },
      indexes: [["transfer"], ["place", "at"]],
      // A receipt is undone once.
      unique: [{ fields: ["arrival"] }],
      states: {
        field: "state",
        initial: "undoing",
        create: { requires: ["transfer", "arrival", "place"] },
        moves: [
          {
            from: "undoing",
            to: "undone",
            by: ["host"],
            tools: ["undoReceiveMine"],
            final: true,
          },
        ],
      },
      order: ["name", "transfer", "place", "state", "byName", "at"],
    },
    unreceiveline: {
      label: "Undone receipt part",
      plural: "Undone receipt parts",
      icon: "package-minus",
      titleField: "name",
      description:
        "One part of one undone receipt and how many had arrived. It comes off the place again " +
        "when the receipt is undone.",
      navigation: "none",
      fields: {
        name: { type: "text", label: "Name", readOnly: true },
        unreceive: {
          type: "relation",
          label: "Undone receipt",
          to: "stockkeeping.unreceive",
          readOnly: true,
        },
        part: { type: "relation", label: "Part", to: "stockkeeping.part", readOnly: true },
        quantity: { type: "number", label: "How many", readOnly: true, min: 1 },
      },
      indexes: [["unreceive"], ["part"]],
      unique: [{ fields: ["unreceive", "part"] }],
      stockMoves: {
        move: "remove",
        on: "part",
        quantity: "quantity",
        when: "undone",
        through: "unreceive",
        place: "place",
        kind: "moved_out",
      },
      order: ["name", "unreceive", "part", "quantity"],
    },
  },
  roles: {
    stockroom: {
      label: "Stockroom",
      description:
        "Sees parts, places and stocktakes, and counts stock. Nothing else: no people, jobs, " +
        "prices or settings.",
      permissions: [COUNT],
      read: [
        "stockkeeping.part",
        "stockkeeping.place",
        "stockkeeping.stocktake",
        "stockkeeping.countline",
        "stockkeeping.minimum",
        "stockkeeping.transfer",
        "stockkeeping.transferline",
        "stockkeeping.arrival",
        "stockkeeping.arrivalline",
        "stockkeeping.unreceive",
        "stockkeeping.unreceiveline",
      ],
    },
  },
  // Staff screens in the product's admin (ADR 0660).
  screens: {
    stock: {
      label: "Stock",
      block: "stockkeeping-stock",
      export: "Stock",
      width: "standard",
      skeleton: "table",
      place: { key: "stock", order: 5 },
      opens: ["stockList", "askTransfer"],
    },
    transfers: {
      label: "Transfers",
      block: "stockkeeping-transfers",
      export: "Transfers",
      width: "standard",
      skeleton: "table",
      place: { key: "stock", order: 20 },
      opens: ["transfers", "sendTransfer"],
    },
    stocktakes: {
      label: "Stocktakes",
      block: "stockkeeping-stocktakes",
      export: "Stocktakes",
      width: "standard",
      skeleton: "table",
      place: { key: "stock", order: 30 },
      opens: ["stocktakes", "startStocktake"],
    },
  },
  // A crew account (a pack role of Jobs) uses parts from its van once an admin ticks this for it;
  // admins and members have it. Either way the tools answer only for a place the caller holds.
  grantable: [USE],
  grantableLabels: {
    [USE]:
      "Stock: take parts off a van or place they hold as they use them and put one back, and " +
      "send and receive the transfers that leave it or come to it, and ask the warehouse for " +
      "parts. For a {term:staffmember} with a van, or anyone with " +
      "another role who carries stock.",
  },
  tools: {
    places,
    stockList,
    stockAt,
    stocktakes,
    stocktake,
    startStocktake,
    count,
    finishStocktake,
    undoFinish,
    myPlaces,
    myStockAt,
    myStocktake,
    countMine,
    useMine,
    putBackMine,
    setMinimum,
    transfers,
    askTransfer,
    sendTransfer,
    receiveTransfer,
    cancelTransfer,
    myTransfers,
    sendMine,
    undoSendMine,
    receiveMine,
    undoReceiveMine,
    cancelMine,
    partsToAsk,
    askMine,
    cancelAskMine,
  },
});
