// Minimums and transfers (stage 105, ADR 1890): the fewest of a part a place should hold, and
// parts moved from one place to another.
//
// A transfer is asked for, then sent, then received. Asking moves no stock. Sending takes the
// parts off the place they leave (the transfer's lines' `stockMoves`, as the transfer becomes
// `sent`), and receiving adds what arrived where they were going (an arrival's lines, as the
// arrival is made). Between the two the parts are in neither place: they are on their way. No
// tool writes a number of stock.
//
// Taking one back:
//   - asked for and not sent: `cancelTransfer` cancels it. Nothing had moved.
//   - sent and not received: `cancelTransfer` refuses (`already_sent`) unless `putBack` is given,
//     which puts every part back where it came from (an arrival of the kind `returned`).
//   - received: refused. The parts go back by a transfer the other way.
// A sent transfer ends once: received or put back, never both (one arrival for a transfer).
//
// A minimum never holds a transfer up (the owner's correction of 2026-12-24: a minimum means
// order more, never don't transfer). A send that leaves its place below a part's minimum goes,
// and the transfer keeps that it did (`belowMinimum`); the place shows in the list of stock below
// minimum. One asked for more than the place has to give is refused (`not_enough`). A place that
// holds fewer than were asked for by the time it sends, sends what it has: the rest becomes a
// transfer of its own, still asked for (`restOf`), and only a place with none of any part is
// refused.
//
// The one who holds a place (ADR 1810's holder) sends what leaves it and receives what comes to
// it, from the phone: `myTransfers`, `sendMine`, `receiveMine`, `cancelMine`. A send and a
// receipt can each be undone for a few minutes by whoever made it: `undoSendMine` puts the parts
// back and asks for the transfer again, and `undoReceiveMine` takes what arrived off the place
// again and leaves the transfer sent. Both write ledger rows of their own.
import { defineTool, type ExtensionContext, OpsCallError, z } from "@composable-os/sdk";
import {
  all,
  byIds,
  COUNT,
  codeOf,
  type Filter,
  get,
  HOLDER,
  type HostRecord,
  id,
  idOf,
  levelsAt,
  mustHold,
  num,
  PART,
  type Page,
  PLACE,
  refuse,
  staffOf,
  text,
  UNDO_MINUTES,
  USE,
} from "./host.ts";
import { canGive, type PlaceStock } from "./minimums.ts";

export const MINIMUM = "stockkeeping.minimum";
export const TRANSFER = "stockkeeping.transfer";
export const TRANSFER_LINE = "stockkeeping.transferline";
export const ARRIVAL = "stockkeeping.arrival";
export const ARRIVAL_LINE = "stockkeeping.arrivalline";
export const UNRECEIVE = "stockkeeping.unreceive";
export const UNRECEIVE_LINE = "stockkeeping.unreceiveline";

/** The most parts one transfer moves. */
export const TRANSFER_MAX_LINES = 50;
/** The most transfers not ended that are read at once. */
export const TRANSFERS_OPEN_MAX = 500;
/** How many ended transfers the list answers, newest first. */
export const TRANSFERS_ENDED_SHOWN = 50;
/** How long an arrival left half made by a call that died is left alone before another takes it. */
const ARRIVAL_LEFT_MS = 60_000;

const one = async (ctx: ExtensionContext, object: string, filter: Filter) =>
  (await ctx.ops.call<Page>("record.list", { object, filter, limit: 1 })).items[0] ?? null;

/** Every record of `object` whose `field` is one of `ids`. */
async function among(
  ctx: ExtensionContext,
  object: string,
  field: string,
  ids: readonly string[],
  also?: Filter,
) {
  const found: HostRecord[] = [];
  const unique = [...new Set(ids)];
  for (let i = 0; i < unique.length; i += 100) {
    const within: Filter = { field, op: "in", value: unique.slice(i, i + 100) };
    found.push(...(await all(ctx, object, also ? { and: [within, also] } : within, 5000)));
  }
  return found;
}

function group(records: readonly HostRecord[], field: string) {
  const by = new Map<string, HostRecord[]>();
  for (const record of records) {
    const key = idOf(record.values[field]) ?? "";
    by.set(key, [...(by.get(key) ?? []), record]);
  }
  return by;
}

/** The staff accounts that hold each of `placeIds`, by place id. */
export async function holdersOf(ctx: ExtensionContext, placeIds: readonly string[]) {
  const by = new Map<string, string[]>();
  for (const holder of placeIds.length ? await among(ctx, HOLDER, "place", placeIds) : []) {
    const place = idOf(holder.values.place) ?? "";
    const staff = idOf(holder.values.staff);
    if (staff && !by.get(place)?.includes(staff)) by.set(place, [...(by.get(place) ?? []), staff]);
  }
  return by;
}

// ---------------------------------------------------------------------------------------------
// Minimums

/** Each part's minimum at each place: part id, then place id. Only those above nothing. */
export async function minimumsOf(ctx: ExtensionContext, partIds?: readonly string[]) {
  const above: Filter = { field: "quantity", op: "gt", value: 0 };
  const found = partIds
    ? await among(ctx, MINIMUM, "part", partIds, above)
    : await all(ctx, MINIMUM, above, 5000);
  const by = new Map<string, Map<string, number>>();
  for (const record of found) {
    const part = idOf(record.values.part) ?? "";
    const place = idOf(record.values.place) ?? "";
    if (!by.has(part)) by.set(part, new Map());
    by.get(part)?.set(place, num(record.values.quantity));
  }
  return by;
}

export const setMinimum = defineTool({
  description:
    "Sets the fewest of one part one stock place should hold. A place holding fewer shows in " +
    "the stock list as below minimum: one to move stock into, or to order more of. A minimum " +
    "never holds up a transfer. 0 clears it. Moves no stock.",
  input: z.object({
    placeId: id,
    partId: id,
    minimum: z.number().int().min(0).max(1_000_000).describe("Whole units; 0: no minimum"),
  }),
  output: z.object({ placeId: z.string(), partId: z.string(), minimum: z.number() }),
  risk: "write",
  permission: COUNT,
  async handler(input, ctx) {
    const [place, part] = await Promise.all([
      get(ctx, PLACE, input.placeId),
      get(ctx, PART, input.partId),
    ]);
    const mine = () =>
      one(ctx, MINIMUM, {
        and: [
          { field: "place", op: "eq", value: place.id },
          { field: "part", op: "eq", value: part.id },
        ],
      });
    const set = (record: HostRecord) =>
      num(record.values.quantity) === input.minimum
        ? record
        : ctx.ops.call<HostRecord>("record.update", {
            object: MINIMUM,
            id: record.id,
            values: { quantity: input.minimum },
          });
    const before = await mine();
    if (before) await set(before);
    else if (input.minimum > 0) {
      try {
        await ctx.ops.call<HostRecord>("record.create", {
          object: MINIMUM,
          values: {
            name: `${text(part.values.name) ?? "Part"}, ${text(place.values.name) ?? "place"}`,
            place: place.id,
            part: part.id,
            quantity: input.minimum,
          },
        });
      } catch (error) {
        // Set twice at once: the other call made it.
        if (codeOf(error) !== "conflict") throw error;
        const again = await mine();
        if (!again) throw error;
        await set(again);
      }
    }
    return { placeId: place.id, partId: part.id, minimum: input.minimum };
  },
});

// ---------------------------------------------------------------------------------------------
// What is moving

/** An arrival that has been made, by the transfer it ends. */
async function endedOf(ctx: ExtensionContext, transferIds: readonly string[]) {
  const arrivals = transferIds.length
    ? await among(ctx, ARRIVAL, "transfer", transferIds, {
        field: "state",
        op: "eq",
        value: "arrived",
      })
    : [];
  return new Map(arrivals.map((a) => [idOf(a.values.transfer) ?? "", a]));
}

/**
 * The transfers not ended: asked for, or sent and neither received nor put back. A sent one whose
 * arrival was made and whose own record was never marked (the call died between the two) is
 * ended: it is answered apart, as `unmarked`.
 */
async function openTransfers(ctx: ExtensionContext) {
  const newest = { field: "askedAt", direction: "desc" } as const;
  const [asked, sent] = await Promise.all([
    all(
      ctx,
      TRANSFER,
      {
        and: [
          { field: "state", op: "eq", value: "asked" },
          { field: "ready", op: "eq", value: true },
        ],
      },
      TRANSFERS_OPEN_MAX,
      newest,
    ),
    all(
      ctx,
      TRANSFER,
      {
        and: [
          { field: "state", op: "eq", value: "sent" },
          { field: "outcome", op: "is_null" },
        ],
      },
      TRANSFERS_OPEN_MAX,
      newest,
    ),
  ]);
  const ended = await endedOf(
    ctx,
    sent.map((t) => t.id),
  );
  return {
    open: [...asked, ...sent.filter((t) => !ended.has(t.id))].sort((a, b) =>
      (text(b.values.askedAt) ?? "").localeCompare(text(a.values.askedAt) ?? ""),
    ),
    // Ended, and never marked: still shown, among those that ended.
    unmarked: sent.filter((t) => ended.has(t.id)),
  };
}

const linesOf = async (ctx: ExtensionContext, transfers: readonly HostRecord[]) =>
  group(
    transfers.length
      ? await among(
          ctx,
          TRANSFER_LINE,
          "transfer",
          transfers.map((t) => t.id),
        )
      : [],
    "transfer",
  );

/** What is on its way in to and asked to go out of each place, by part id then place id. */
export async function movingOf(ctx: ExtensionContext) {
  const { open } = await openTransfers(ctx);
  const lines = await linesOf(ctx, open);
  const by = new Map<string, Map<string, { in: number; out: number }>>();
  const at = (part: string, place: string) => {
    if (!by.has(part)) by.set(part, new Map());
    const places = by.get(part) as Map<string, { in: number; out: number }>;
    if (!places.has(place)) places.set(place, { in: 0, out: 0 });
    return places.get(place) as { in: number; out: number };
  };
  for (const transfer of open) {
    for (const line of lines.get(transfer.id) ?? []) {
      const part = idOf(line.values.part) ?? "";
      const quantity = num(line.values.quantity);
      at(part, idOf(transfer.values.to) ?? "").in += quantity;
      // What is sent has left already: the place's own number says so.
      if (transfer.values.state === "asked")
        at(part, idOf(transfer.values.from) ?? "").out += quantity;
    }
  }
  return by;
}

// ---------------------------------------------------------------------------------------------
// What the tools answer

const placeOut = z.object({ id: z.string(), name: z.string().nullable() });
const transferOut = z.object({
  id: z.string(),
  from: placeOut,
  to: placeOut,
  state: z
    .enum(["asked", "sent", "received", "returned", "cancelled"])
    .describe(
      "asked: nothing has moved. sent: off the place it left, on its way. received: added " +
        "where it went. returned: cancelled after it was sent, and put back where it came from. " +
        "cancelled: cancelled before it was sent",
    ),
  parts: z.number(),
  items: z.number(),
  short: z.number().describe("Items sent that did not arrive"),
  belowMinimum: z
    .boolean()
    .describe("Sending it left the place it came from below a part's minimum: one to order"),
  restOf: z
    .string()
    .nullable()
    .describe("The transfer this is the rest of: that one was sent with fewer than asked for"),
  askedByName: z.string().nullable(),
  askedAt: z.string().nullable(),
  sentByName: z.string().nullable(),
  sentAt: z.string().nullable(),
  endedByName: z.string().nullable().describe("Who received it, put it back or cancelled it"),
  endedAt: z.string().nullable(),
  sendBy: z.array(z.string()).describe("The staff accounts that hold the place it leaves"),
  receiveBy: z.array(z.string()).describe("The staff accounts that hold the place it goes to"),
  lines: z.array(
    z.object({
      partId: z.string(),
      name: z.string().nullable(),
      unit: z.string().nullable(),
      quantity: z.number().describe("How many were asked for"),
      arrived: z.number().nullable().describe("How many arrived, once it has ended"),
      atFrom: z.number().nullable().describe("What the place it leaves holds now; open ones only"),
      atTo: z.number().nullable().describe("What the place it goes to holds now; open ones only"),
    }),
  ),
});
export type TransferOut = z.infer<typeof transferOut>;

/** Transfers as the tools answer them. `levels` adds what each place holds (open ones). */
async function describe(
  ctx: ExtensionContext,
  transfers: readonly HostRecord[],
  levels = false,
): Promise<TransferOut[]> {
  if (!transfers.length) return [];
  const ids = transfers.map((t) => t.id);
  const placeIds = transfers.flatMap((t) => [idOf(t.values.from) ?? "", idOf(t.values.to) ?? ""]);
  const [lines, arrivals, places, holding] = await Promise.all([
    linesOf(ctx, transfers),
    endedOf(
      ctx,
      transfers.filter((t) => t.values.state === "sent").map((t) => t.id),
    ),
    byIds(ctx, PLACE, placeIds),
    holdersOf(ctx, placeIds),
  ]);
  const arrived = group(
    arrivals.size
      ? await among(
          ctx,
          ARRIVAL_LINE,
          "arrival",
          [...arrivals.values()].map((a) => a.id),
        )
      : [],
    "arrival",
  );
  const parts = await byIds(
    ctx,
    PART,
    ids.flatMap((t) => (lines.get(t) ?? []).flatMap((l) => idOf(l.values.part) ?? [])),
  );
  const held = new Map<string, Map<string, number>>();
  if (levels) {
    for (const place of new Set(placeIds)) {
      const wanted = transfers
        .filter((t) => idOf(t.values.from) === place || idOf(t.values.to) === place)
        .flatMap((t) => (lines.get(t.id) ?? []).flatMap((l) => idOf(l.values.part) ?? []));
      held.set(place, await levelsAt(ctx, place, wanted));
    }
  }
  return transfers.map((t) => {
    const v = t.values;
    const from = idOf(v.from) ?? "";
    const to = idOf(v.to) ?? "";
    const arrival = arrivals.get(t.id);
    const came = new Map(
      (arrival ? (arrived.get(arrival.id) ?? []) : []).map((l) => [
        idOf(l.values.part) ?? "",
        num(l.values.quantity),
      ]),
    );
    const own = (lines.get(t.id) ?? []).map((l) => {
      const part = parts.get(idOf(l.values.part) ?? "");
      const partId = idOf(l.values.part) ?? "";
      return {
        partId,
        name: text(part?.values.name) ?? text(l.values.name),
        unit: text(part?.values.unit),
        quantity: num(l.values.quantity),
        arrived: arrival ? (came.get(partId) ?? 0) : null,
        atFrom: levels && !arrival ? (held.get(from)?.get(partId) ?? 0) : null,
        atTo: levels && !arrival ? (held.get(to)?.get(partId) ?? 0) : null,
      };
    });
    const items = own.reduce((sum, l) => sum + l.quantity, 0);
    // Its arrival says how it ended; marked as ended, it stays so whatever became of that record.
    const state: TransferOut["state"] = arrival
      ? arrival.values.kind === "returned"
        ? "returned"
        : "received"
      : v.outcome === "returned" || v.outcome === "received"
        ? v.outcome
        : v.state === "sent"
          ? "sent"
          : v.state === "cancelled"
            ? "cancelled"
            : "asked";
    return {
      id: t.id,
      from: { id: from, name: text(places.get(from)?.values.name) },
      to: { id: to, name: text(places.get(to)?.values.name) },
      state,
      parts: own.length,
      items,
      short:
        state !== "received"
          ? 0
          : arrival
            ? items - own.reduce((sum, l) => sum + (l.arrived ?? 0), 0)
            : num(v.short),
      belowMinimum: v.belowMinimum === true,
      restOf: idOf(v.restOf),
      askedByName: text(v.askedByName),
      askedAt: text(v.askedAt),
      sentByName: text(v.sentByName),
      sentAt: text(v.sentAt),
      endedByName: arrival
        ? text(arrival.values.byName)
        : (text(v.endedByName) ?? text(v.cancelledByName)),
      endedAt: arrival ? text(arrival.values.at) : (text(v.endedAt) ?? text(v.cancelledAt)),
      sendBy: holding.get(from) ?? [],
      receiveBy: holding.get(to) ?? [],
      lines: own.sort((a, b) => (a.name ?? "").localeCompare(b.name ?? "")),
    };
  });
}

const oneOut = async (ctx: ExtensionContext, transferId: string) => {
  const [out] = await describe(ctx, [await get(ctx, TRANSFER, transferId)], true);
  return out as TransferOut;
};

export const transfers = defineTool({
  description:
    "The transfers of parts between stock places: those not ended (asked for and not sent, or " +
    "sent and not received), newest first, each with its parts and what both places hold now; " +
    "and the last ones that ended (received, or put back after being sent). Who is to send and " +
    "receive each are the staff accounts that hold its places. Read-only.",
  input: z.object({}),
  output: z.object({
    open: z.array(transferOut),
    ended: z.array(transferOut),
    truncated: z.boolean().describe("There are more open transfers than one call answers"),
  }),
  risk: "read",
  permission: COUNT,
  async handler(_input, ctx) {
    const [{ open, unmarked }, marked] = await Promise.all([
      openTransfers(ctx),
      ctx.ops.call<Page>("record.list", {
        object: TRANSFER,
        filter: { field: "outcome", op: "is_not_null" },
        sort: { field: "endedAt", direction: "desc" },
        limit: TRANSFERS_ENDED_SHOWN,
      }),
    ]);
    const [openOut, endedOut] = await Promise.all([
      describe(ctx, open, true),
      describe(ctx, [...unmarked, ...marked.items]),
    ]);
    return {
      open: openOut,
      ended: endedOut
        .sort((a, b) => (b.endedAt ?? "").localeCompare(a.endedAt ?? ""))
        .slice(0, TRANSFERS_ENDED_SHOWN),
      truncated: open.length >= TRANSFERS_OPEN_MAX,
    };
  },
});

// ---------------------------------------------------------------------------------------------
// Asking for one

/**
 * A short fixed-length mark of a text (two FNV-1a sums and its length): enough to tell one set of
 * lines from another under one key. Not a secret and not for anything that must not collide.
 */
function digest(value: string) {
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let i = 0; i < value.length; i++) {
    a = Math.imul(a ^ value.charCodeAt(i), 0x01000193);
    b = Math.imul(b ^ value.charCodeAt(value.length - 1 - i), 0x811c9dc5);
  }
  return `${(a >>> 0).toString(16)}-${(b >>> 0).toString(16)}-${value.length}`;
}

const nameOf = (record: HostRecord | undefined, otherwise: string) =>
  text(record?.values.name) ?? otherwise;

const askLines = z
  .array(
    z.object({
      partId: id,
      quantity: z.number().int().min(1).max(100_000).describe("Whole units, one or more"),
    }),
  )
  .min(1)
  .max(TRANSFER_MAX_LINES)
  .describe("Each part once");
const askKey = z
  .string()
  .trim()
  .min(8)
  .max(64)
  .describe("A key made once where it was pressed: sent again, nothing changes");

export const askTransfer = defineTool({
  description:
    "Asks for parts to be moved from one stock place to another. Moves no stock: the parts come " +
    "off the place they leave when the transfer is sent (sendTransfer) and are added where they " +
    "go when it is received (receiveTransfer). Refused for more of a part than the place has to " +
    "give, counting what is already asked to leave it (`not_enough`). A minimum never holds it " +
    "up. Safe to send twice (requestId): the transfer already made is answered. cancelTransfer " +
    "takes it back.",
  input: z.object({
    fromId: id.describe("The place the parts leave"),
    toId: id.describe("The place they go to"),
    lines: askLines,
    requestId: askKey,
  }),
  output: transferOut,
  risk: "write",
  permission: COUNT,
  handler: (input, ctx) => ask(ctx, input, true),
});

/**
 * Makes the transfer a key asks for, once. `enough`: refused for more of a part than the place
 * has to give. Without it (the holder of a van asking the warehouse) the place may have fewer or
 * none: it sends what it has when it has it, and the part shows as one to order.
 */
async function ask(
  ctx: ExtensionContext,
  input: {
    fromId: string;
    toId: string;
    lines: readonly { partId: string; quantity: number }[];
    requestId: string;
  },
  enough: boolean,
) {
  {
    const staff = staffOf(ctx);
    if (input.fromId === input.toId) {
      throw new OpsCallError("invalid_input", "Choose two different places");
    }
    const wanted = new Map(input.lines.map((line) => [line.partId, line.quantity]));
    if (wanted.size !== input.lines.length) {
      throw new OpsCallError("invalid_input", "Name each part once");
    }
    // What the key asks for: the same key with other parts or numbers is refused, so a transfer is
    // only ever what was judged when it was made.
    // Kept as a digest: a fixed length, however many parts.
    const asked = digest(
      [...wanted]
        .map(([partId, quantity]) => `${partId}:${quantity}`)
        .sort()
        .join(","),
    );
    const mine = () =>
      one(ctx, TRANSFER, { field: "requestKey", op: "eq", value: input.requestId });
    /** Writes the lines a transfer not ready lacks, then makes it ready: the lists show it. */
    const finish = async (transfer: HostRecord) => {
      if (
        idOf(transfer.values.askedBy) !== staff.userId ||
        idOf(transfer.values.from) !== input.fromId ||
        idOf(transfer.values.to) !== input.toId ||
        text(transfer.values.asked) !== asked
      ) {
        throw new OpsCallError("invalid_input", "This key was used for another transfer");
      }
      if (transfer.values.ready === true) return oneOut(ctx, transfer.id);
      const parts = await byIds(ctx, PART, [...wanted.keys()]);
      const have = new Set(
        (await linesOf(ctx, [transfer])).get(transfer.id)?.map((l) => idOf(l.values.part)) ?? [],
      );
      for (const [partId, quantity] of wanted) {
        if (have.has(partId)) continue;
        try {
          await ctx.ops.call("record.create", {
            object: TRANSFER_LINE,
            values: {
              name: nameOf(parts.get(partId), "Part"),
              transfer: transfer.id,
              part: partId,
              quantity,
            },
          });
        } catch (error) {
          // Sent twice at once: the other call wrote this line.
          if (codeOf(error) !== "conflict") throw error;
        }
      }
      await ctx.ops.call("record.update", {
        object: TRANSFER,
        id: transfer.id,
        values: { ready: true },
      });
      return oneOut(ctx, transfer.id);
    };
    const before = await mine();
    if (before) return finish(before);

    const [from, to, parts, held, moving] = await Promise.all([
      get(ctx, PLACE, input.fromId),
      get(ctx, PLACE, input.toId),
      byIds(ctx, PART, [...wanted.keys()]),
      levelsAt(ctx, input.fromId, [...wanted.keys()]),
      movingOf(ctx),
    ]);
    const fromName = nameOf(from, "This place");
    if (from.values.inUse === false || to.values.inUse === false) {
      throw refuse("not_in_use", "One of these places is no longer in use");
    }
    for (const [partId, quantity] of wanted) {
      const part = parts.get(partId);
      if (!part) throw new OpsCallError("not_found", "No such part");
      const stock: PlaceStock = {
        onHand: held.get(partId) ?? 0,
        minimum: 0,
        in: 0,
        out: moving.get(partId)?.get(from.id)?.out ?? 0,
      };
      const has = canGive(stock);
      if (enough && quantity > has) {
        throw refuse(
          "not_enough",
          `${fromName} has ${has} of ${nameOf(part, "this part")} to give`,
          {
            partId,
            canGive: has,
          },
        );
      }
    }
    let made: HostRecord;
    try {
      made = await ctx.ops.call<HostRecord>("record.create", {
        object: TRANSFER,
        values: {
          name: `${fromName} to ${nameOf(to, "another place")}`,
          from: from.id,
          to: to.id,
          parts: wanted.size,
          items: [...wanted.values()].reduce((sum, n) => sum + n, 0),
          belowMinimum: false,
          asked,
          askedBy: staff.userId,
          askedByName: staff.name,
          askedAt: new Date().toISOString(),
          requestKey: input.requestId,
        },
      });
    } catch (error) {
      if (codeOf(error) !== "conflict") throw error;
      const again = await mine();
      if (!again) throw error;
      made = again;
    }
    return finish(made);
  }
}

// ---------------------------------------------------------------------------------------------
// Sending, receiving and taking one back

const stockRule = (error: unknown) =>
  (error as { details?: { rule?: string } })?.details?.rule === "stock";

/**
 * A transfer the pack makes itself after another (`of`): the rest of one sent in part, or one
 * asked for again when its send was undone. Made once under `key`, however often this runs, with
 * exactly `wanted`; not ready, so no list shows it, until `ready` is called.
 */
async function follow(
  ctx: ExtensionContext,
  key: string,
  of: HostRecord,
  wanted: ReadonlyMap<string, number>,
  link: { restOf?: string; again?: string },
) {
  const mine = () => one(ctx, TRANSFER, { field: "requestKey", op: "eq", value: key });
  let made = await mine();
  if (!made) {
    try {
      made = await ctx.ops.call<HostRecord>("record.create", {
        object: TRANSFER,
        values: {
          name: text(of.values.name) ?? "Transfer",
          from: idOf(of.values.from),
          to: idOf(of.values.to),
          parts: wanted.size,
          items: [...wanted.values()].reduce((sum, n) => sum + n, 0),
          belowMinimum: false,
          asked: digest(key),
          askedBy: idOf(of.values.askedBy),
          askedByName: text(of.values.askedByName),
          askedAt: text(of.values.askedAt) ?? new Date().toISOString(),
          requestKey: key,
          ...link,
        },
      });
    } catch (error) {
      if (codeOf(error) !== "conflict") throw error;
      made = await mine();
      if (!made) throw error;
    }
  }
  if (made.values.ready === true) return made;
  const [lines, parts] = await Promise.all([
    linesOf(ctx, [made]).then((by) => by.get(made.id) ?? []),
    byIds(ctx, PART, [...wanted.keys()]),
  ]);
  const have = new Map(lines.map((l) => [idOf(l.values.part) ?? "", l]));
  for (const line of lines) {
    const quantity = wanted.get(idOf(line.values.part) ?? "") ?? 0;
    if (quantity === num(line.values.quantity)) continue;
    if (quantity > 0) {
      await ctx.ops.call("record.update", {
        object: TRANSFER_LINE,
        id: line.id,
        values: { quantity },
      });
    } else await ctx.ops.call("record.delete", { object: TRANSFER_LINE, id: line.id });
  }
  for (const [partId, quantity] of wanted) {
    if (quantity < 1 || have.has(partId)) continue;
    try {
      await ctx.ops.call("record.create", {
        object: TRANSFER_LINE,
        values: {
          name: nameOf(parts.get(partId), "Part"),
          transfer: made.id,
          part: partId,
          quantity,
        },
      });
    } catch (error) {
      // Run twice at once: the other call wrote this line.
      if (codeOf(error) !== "conflict") throw error;
    }
  }
  const items = [...wanted.values()].reduce((sum, n) => sum + n, 0);
  if (num(made.values.items) !== items || num(made.values.parts) !== wanted.size) {
    await ctx.ops.call("record.update", {
      object: TRANSFER,
      id: made.id,
      values: { parts: wanted.size, items },
    });
  }
  return made;
}

/** Shows a transfer `follow` made, once it has parts: the lists read it from then on. */
async function ready(ctx: ExtensionContext, key: string) {
  const made = await one(ctx, TRANSFER, { field: "requestKey", op: "eq", value: key });
  if (!made || made.values.ready === true) return made;
  if (!(await linesOf(ctx, [made])).get(made.id)?.length) return null;
  return ctx.ops.call<HostRecord>("record.update", {
    object: TRANSFER,
    id: made.id,
    values: { ready: true },
  });
}

const restKey = (transferId: string) => `rest-${transferId}`;
const againKey = (transferId: string) => `again-${transferId}`;

/**
 * Sends a transfer: what the place has of each part goes now. A part it has fewer of than were
 * asked for goes as far as it can, and the rest is asked for still, as a transfer of its own that
 * shows once this one has gone. A line keeps what was first asked for (`asked`), so a send that
 * died halfway is worked out again from the same numbers.
 */
async function send(ctx: ExtensionContext, transfer: HostRecord) {
  const staff = staffOf(ctx);
  if (transfer.values.state === "sent") {
    // Sent by a call that died before the rest was shown: shown now.
    await ready(ctx, restKey(transfer.id));
    return oneOut(ctx, transfer.id);
  }
  if (transfer.values.state !== "asked") {
    throw refuse("cancelled", "This transfer was cancelled");
  }
  // Left by an ask that died before its parts were written: asking again finishes it.
  if (transfer.values.ready !== true) throw new OpsCallError("not_found", "No such transfer");
  // One call sends a transfer: it carries that call's token while its parts are worked out, and
  // another call leaves it alone for a minute, then takes it (the first died before the move).
  const sending = () =>
    refuse("sending", "Someone else is sending this transfer. Try again in a minute.");
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  if (
    text(transfer.values.token) &&
    Date.parse(text(transfer.values.tokenAt) ?? "") + ARRIVAL_LEFT_MS > Date.now()
  ) {
    throw sending();
  }
  /** Sent or cancelled by another call meanwhile: answered as that call left it. */
  const moved = async () => {
    const now = await get(ctx, TRANSFER, transfer.id);
    if (now.values.state === "sent") {
      await ready(ctx, restKey(transfer.id));
      return oneOut(ctx, transfer.id);
    }
    if (now.values.state === "cancelled") throw refuse("cancelled", "This transfer was cancelled");
    return null;
  };
  try {
    await ctx.ops.call("record.update", {
      object: TRANSFER,
      id: transfer.id,
      while: "asked",
      values: { token, tokenAt: new Date().toISOString() },
    });
  } catch (error) {
    const done = await moved();
    if (done) return done;
    throw error;
  }
  try {
    return await sendWith(ctx, transfer, token, staff, sending, moved);
  } catch (error) {
    // Refused or failed with nothing sent: the next try need not wait a minute.
    try {
      const now = await get(ctx, TRANSFER, transfer.id);
      if (now.values.state === "asked" && text(now.values.token) === token) {
        await ctx.ops.call("record.update", {
          object: TRANSFER,
          id: transfer.id,
          while: "asked",
          values: { token: null, tokenAt: null },
        });
      }
    } catch {
      // The refusal is what matters; the token runs out by itself.
    }
    throw error;
  }
}

async function sendWith(
  ctx: ExtensionContext,
  transfer: HostRecord,
  token: string,
  staff: { userId: string; name: string },
  sending: () => OpsCallError,
  moved: () => Promise<TransferOut | null>,
) {
  /** Refuses unless the transfer is still asked for and still this call's. */
  const mine = async () => {
    const now = await get(ctx, TRANSFER, transfer.id);
    if (now.values.state !== "asked") {
      const done = await moved();
      if (done) return done;
    }
    if (text(now.values.token) !== token) throw sending();
    return null;
  };
  const fromId = idOf(transfer.values.from) ?? "";
  const lines = (await linesOf(ctx, [transfer])).get(transfer.id) ?? [];
  const partIds = lines.flatMap((l) => idOf(l.values.part) ?? []);
  const [place, held, minimums, rest] = await Promise.all([
    get(ctx, PLACE, fromId),
    levelsAt(ctx, fromId, partIds),
    minimumsOf(ctx, partIds),
    one(ctx, TRANSFER, { field: "requestKey", op: "eq", value: restKey(transfer.id) }),
  ]);
  const plan = lines.map((line) => {
    const partId = idOf(line.values.part) ?? "";
    const full = num(line.values.asked) || num(line.values.quantity);
    const onHand = Math.max(0, held.get(partId) ?? 0);
    return { line, partId, full, onHand, give: Math.min(full, onHand) };
  });
  const going = plan.filter((p) => p.give > 0);
  if (!going.length) {
    const only = plan.length === 1 ? plan[0] : undefined;
    throw refuse(
      "not_enough",
      `${nameOf(place, "This place")} has none of ${
        only ? (text(only.line.values.name) ?? "this part") : "these parts"
      } to send`,
      only ? { partId: only.partId, onHand: 0 } : {},
    );
  }
  // Still asked for and still this call's, now that the stock is read: nothing below is written
  // under a transfer another call has sent.
  const gone = await mine();
  if (gone) return gone;
  if (rest || plan.some((p) => p.give < p.full || p.give !== num(p.line.values.quantity))) {
    // The rest first, where no list shows it yet: nothing is asked for twice if this dies.
    // Parts that went wholly to the rest on an earlier try stay there.
    const later = new Map(
      rest
        ? ((await linesOf(ctx, [rest])).get(rest.id) ?? []).map((l) => [
            idOf(l.values.part) ?? "",
            num(l.values.quantity),
          ])
        : [],
    );
    for (const p of plan) later.set(p.partId, p.full - p.give);
    for (const [partId, quantity] of later) if (quantity < 1) later.delete(partId);
    if (later.size || rest) {
      await follow(ctx, restKey(transfer.id), transfer, later, { restOf: transfer.id });
    }
    for (const p of plan) {
      if (p.give < 1) {
        await ctx.ops.call("record.delete", { object: TRANSFER_LINE, id: p.line.id });
      } else if (p.give !== num(p.line.values.quantity) || !num(p.line.values.asked)) {
        await ctx.ops.call("record.update", {
          object: TRANSFER_LINE,
          id: p.line.id,
          values: { asked: p.full, quantity: p.give },
        });
      }
    }
    await ctx.ops.call("record.update", {
      object: TRANSFER,
      id: transfer.id,
      values: { parts: going.length, items: going.reduce((sum, p) => sum + p.give, 0) },
    });
  }
  const taken = await mine();
  if (taken) return taken;
  // Kept for the list of what to order: never a reason not to send.
  const below = going.some((p) => {
    const minimum = minimums.get(p.partId)?.get(fromId) ?? 0;
    return minimum > 0 && p.onHand - p.give < minimum;
  });
  try {
    await ctx.ops.call("record.update", {
      object: TRANSFER,
      id: transfer.id,
      from: "asked",
      values: {
        state: "sent",
        belowMinimum: below,
        sentBy: staff.userId,
        sentByName: staff.name,
        sentAt: new Date().toISOString(),
      },
    });
  } catch (error) {
    const done = await moved();
    if (done) return done;
    if (!stockRule(error)) throw error;
    // The place gave some away between the count and the move: sent again, it sends what is left.
    throw refuse(
      "not_enough",
      `${nameOf(place, "This place")} no longer has all of these parts. Send it again.`,
    );
  }
  await ready(ctx, restKey(transfer.id));
  return oneOut(ctx, transfer.id);
}

const SEND_WORDS =
  "its parts come off the place they leave, one ledger row for each, and they are on their way " +
  "until the transfer is received. A minimum never holds it up: a send that leaves the place " +
  "below one goes, and the place shows as below minimum. A place with fewer of a part than " +
  "were asked for sends what it has, and the rest stays asked for as a transfer of its own " +
  "(restOf); a place with none of any part is refused (`not_enough`). Sent again, nothing changes.";

export const sendTransfer = defineTool({
  description: `Marks a transfer sent: ${SEND_WORDS} A person's act: an assistant's call waits for one.`,
  input: z.object({ transferId: id }),
  output: transferOut,
  permission: COUNT,
  personApproves: true,
  handler: async (input, ctx) => send(ctx, await get(ctx, TRANSFER, input.transferId)),
});

const sumOf = (records: readonly HostRecord[]) =>
  records.reduce((total, l) => total + num(l.values.quantity), 0);

/**
 * Writes on a transfer how it ended, from its arrival, for the lists. The arrival is what counts:
 * a transfer never marked is still read as ended.
 */
async function mark(ctx: ExtensionContext, transfer: HostRecord, arrival: HostRecord) {
  if (transfer.values.outcome) return;
  const received = arrival.values.kind !== "returned";
  const [sent, came] = await Promise.all([
    linesOf(ctx, [transfer]).then((by) => by.get(transfer.id) ?? []),
    all(ctx, ARRIVAL_LINE, { field: "arrival", op: "eq", value: arrival.id }),
  ]);
  await ctx.ops.call("record.update", {
    object: TRANSFER,
    id: transfer.id,
    values: {
      outcome: received ? "received" : "returned",
      endedByName: text(arrival.values.byName),
      endedAt: text(arrival.values.at) ?? new Date().toISOString(),
      short: received ? Math.max(0, sumOf(sent) - sumOf(came)) : 0,
    },
  });
}

/**
 * Ends a sent transfer: makes its one arrival at `place` with `wanted` of each part, which adds
 * them there. One call makes an arrival: it carries that call's token, and another call leaves it
 * alone for a minute, then takes it (the first died, and had moved nothing). Refused when the
 * transfer already ended the other way; ended the same way already, it is answered as it ended.
 */
async function end(
  ctx: ExtensionContext,
  transfer: HostRecord,
  kind: "received" | "returned",
  wanted: ReadonlyMap<string, number>,
  /** Made by an undone send: it asks for the transfer again, which a cancel does not. */
  undo = false,
) {
  const staff = staffOf(ctx);
  const place = idOf(kind === "received" ? transfer.values.to : transfer.values.from) ?? "";
  const mine = () => one(ctx, ARRIVAL, { field: "transfer", op: "eq", value: transfer.id });
  const other = () =>
    kind === "received"
      ? refuse("already_returned", "This transfer was cancelled and its parts were put back")
      : refuse(
          "already_received",
          "This transfer has been received. To return the parts, make a transfer back.",
        );
  const busy = () =>
    refuse("ending", "Someone else is finishing this transfer. Try again in a minute.");
  // Marked as ended: nothing more arrives, whatever became of its arrival's record.
  if (transfer.values.outcome) {
    if (transfer.values.outcome !== kind) throw other();
    return oneOut(ctx, transfer.id);
  }
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  let arrival = await mine();
  if (!arrival) {
    try {
      arrival = await ctx.ops.call<HostRecord>("record.create", {
        object: ARRIVAL,
        values: {
          name: text(transfer.values.name) ?? "Transfer",
          transfer: transfer.id,
          place,
          kind,
          by: staff.userId,
          byName: staff.name,
          at: new Date().toISOString(),
          token,
          undo,
        },
      });
    } catch (error) {
      if (codeOf(error) !== "conflict") throw error;
      arrival = await mine();
      if (!arrival) throw error;
    }
  }
  if (arrival.values.state !== "arrived") {
    try {
      if (text(arrival.values.token) !== token) {
        // Another call's. One just made is still running; an older one died, having moved
        // nothing, and this call takes it, with its own token and time.
        if (Date.parse(text(arrival.values.at) ?? "") + ARRIVAL_LEFT_MS > Date.now()) throw busy();
        arrival = await ctx.ops.call<HostRecord>("record.update", {
          object: ARRIVAL,
          id: arrival.id,
          while: "arriving",
          values: {
            kind,
            place,
            by: staff.userId,
            byName: staff.name,
            at: new Date().toISOString(),
            token,
            undo,
          },
        });
      }
      const lines = await all(ctx, ARRIVAL_LINE, {
        field: "arrival",
        op: "eq",
        value: arrival.id,
      });
      const have = new Map(lines.map((l) => [idOf(l.values.part) ?? "", l]));
      for (const line of lines) {
        const quantity = wanted.get(idOf(line.values.part) ?? "") ?? 0;
        if (quantity === num(line.values.quantity)) continue;
        if (quantity > 0) {
          await ctx.ops.call("record.update", {
            object: ARRIVAL_LINE,
            id: line.id,
            values: { quantity },
          });
        } else await ctx.ops.call("record.delete", { object: ARRIVAL_LINE, id: line.id });
      }
      for (const [partId, quantity] of wanted) {
        if (quantity < 1 || have.has(partId)) continue;
        await ctx.ops.call("record.create", {
          object: ARRIVAL_LINE,
          values: {
            name: text(transfer.values.name) ?? "Transfer",
            arrival: arrival.id,
            part: partId,
            quantity,
          },
        });
      }
      // Still this call's, just before the move: a call that took it over has its own lines.
      const now = await mine();
      if (now?.id !== arrival.id || text(now.values.token) !== token) throw busy();
      // And its lines are what this call asked for: none written by a call that lost it.
      const written = await all(ctx, ARRIVAL_LINE, {
        field: "arrival",
        op: "eq",
        value: arrival.id,
      });
      const asked = [...wanted].filter(([, quantity]) => quantity > 0);
      if (
        written.length !== asked.length ||
        written.some((l) => wanted.get(idOf(l.values.part) ?? "") !== num(l.values.quantity))
      ) {
        throw busy();
      }
      await ctx.ops.call("record.update", {
        object: ARRIVAL,
        id: arrival.id,
        from: "arriving",
        values: { state: "arrived", at: new Date().toISOString() },
      });
    } catch (error) {
      // Finished by another call meanwhile: answered as that call ended it, below.
      if ((await mine())?.values.state !== "arrived") throw error;
    }
  }
  const made = await mine();
  if (made?.values.state !== "arrived") throw busy();
  await mark(ctx, transfer, made);
  if (made.values.kind !== kind) throw other();
  return oneOut(ctx, transfer.id);
}

const receiveInput = z.object({
  transferId: id,
  arrived: z
    .array(z.object({ partId: id, quantity: z.number().int().min(0).max(100_000) }))
    .max(TRANSFER_MAX_LINES)
    .optional()
    .describe("Only the parts that came short, with how many of each arrived"),
});

async function receive(
  ctx: ExtensionContext,
  transfer: HostRecord,
  input: z.infer<typeof receiveInput>,
) {
  if (transfer.values.state !== "sent") {
    throw transfer.values.state === "cancelled"
      ? refuse("cancelled", "This transfer was cancelled")
      : refuse("not_sent", "This transfer has not been sent yet");
  }
  const lines = (await linesOf(ctx, [transfer])).get(transfer.id) ?? [];
  const wanted = new Map(lines.map((l) => [idOf(l.values.part) ?? "", num(l.values.quantity)]));
  for (const line of input.arrived ?? []) {
    const sent = wanted.get(line.partId);
    if (sent === undefined) {
      throw new OpsCallError("invalid_input", "That part is not in this transfer");
    }
    if (line.quantity > sent) {
      throw new OpsCallError("invalid_input", `Only ${sent} were sent`);
    }
    wanted.set(line.partId, line.quantity);
  }
  return end(ctx, transfer, "received", wanted);
}

const RECEIVE_WORDS =
  "what arrived is added to the place it was going to, one ledger row for each part. Without " +
  "arrived, everything sent arrived; with it, name the parts that came short and how many of " +
  "each did arrive (0 for none), and the rest stay as sent. What did not arrive is in neither " +
  "place: correct the stock where it turns up. Refused for a transfer not sent yet, and for one " +
  "cancelled and put back. Received again, nothing changes.";

export const receiveTransfer = defineTool({
  description: `Receives a sent transfer: ${RECEIVE_WORDS} A person's act: an assistant's call waits for one.`,
  input: receiveInput,
  output: transferOut,
  permission: COUNT,
  personApproves: true,
  handler: async (input, ctx) => receive(ctx, await get(ctx, TRANSFER, input.transferId), input),
});

/** Takes a transfer back: one not sent is cancelled, one sent is put back when `putBack`. */
async function cancel(ctx: ExtensionContext, transferId: string, putBack: boolean) {
  const staff = staffOf(ctx);
  let transfer = await get(ctx, TRANSFER, transferId);
  if (transfer.values.state === "asked") {
    try {
      await ctx.ops.call("record.update", {
        object: TRANSFER,
        id: transfer.id,
        from: "asked",
        values: {
          state: "cancelled",
          cancelledByName: staff.name,
          cancelledAt: new Date().toISOString(),
        },
      });
      return oneOut(ctx, transfer.id);
    } catch (error) {
      // Sent or cancelled by someone else at that moment.
      transfer = await get(ctx, TRANSFER, transferId);
      if (transfer.values.state === "asked") throw error;
    }
  }
  if (transfer.values.state === "cancelled") return oneOut(ctx, transfer.id);
  if (transfer.values.state !== "sent") throw new OpsCallError("not_found", "No such transfer");
  const received = () =>
    refuse(
      "already_received",
      "This transfer has been received. To return the parts, make a transfer back.",
    );
  if (transfer.values.outcome === "returned") return oneOut(ctx, transfer.id);
  if (transfer.values.outcome === "received") throw received();
  const arrival = await one(ctx, ARRIVAL, {
    and: [
      { field: "transfer", op: "eq", value: transfer.id },
      { field: "state", op: "eq", value: "arrived" },
    ],
  });
  if (arrival) await mark(ctx, transfer, arrival);
  if (arrival?.values.kind === "returned") return oneOut(ctx, transfer.id);
  if (arrival) throw received();
  if (!putBack) {
    throw refuse(
      "already_sent",
      `${text(transfer.values.sentByName) ?? "Someone"} has already sent this transfer`,
      { sentByName: text(transfer.values.sentByName), sentAt: text(transfer.values.sentAt) },
    );
  }
  const lines = (await linesOf(ctx, [transfer])).get(transfer.id) ?? [];
  return end(
    ctx,
    transfer,
    "returned",
    new Map(lines.map((l) => [idOf(l.values.part) ?? "", num(l.values.quantity)])),
  );
}

export const cancelTransfer = defineTool({
  description:
    "Takes a transfer back. One asked for and not sent is cancelled: nothing had moved. One " +
    "already sent is refused (`already_sent`) unless putBack is true, which adds every part " +
    "back to the place it came from, one ledger row for each: only when the parts really are " +
    "back there. One already received is refused (`already_received`): return the parts with a " +
    "transfer the other way. Cancelled again, nothing changes. A person's act: an assistant's " +
    "call waits for one.",
  input: z.object({
    transferId: id,
    putBack: z
      .boolean()
      .optional()
      .describe("For a transfer already sent: put its parts back where they came from"),
  }),
  output: transferOut,
  permission: COUNT,
  personApproves: true,
  handler: (input, ctx) => cancel(ctx, input.transferId, input.putBack === true),
});

// ---------------------------------------------------------------------------------------------
// The one who holds a place: sending what leaves it and receiving what comes to it

const tooLate = (what: string) =>
  refuse(
    "undo_too_late",
    `A ${what} is undone within ${UNDO_MINUTES} minutes. Ask the office to correct the stock.`,
  );

export const myTransfers = defineTool({
  description:
    "The transfers not ended that leave or come to a stock place you hold (your van): those " +
    "asked for and not sent, and those sent and not received, newest first, each with its " +
    "parts and what your own place holds of them. You send the ones that leave your place " +
    "(sendMine) and receive the ones that come to it (receiveMine); askMine asks the warehouse " +
    "for parts. A person's own read.",
  input: z.object({}),
  output: z.object({
    placeIds: z.array(z.string()).describe("The places you hold"),
    open: z.array(transferOut),
    askedByMe: z
      .array(z.string())
      .describe(
        "Those of them you asked a warehouse for yourself: cancelAskMine takes one not sent back",
      ),
  }),
  risk: "read",
  anyStaff: true,
  humanOnly: true,
  async handler(_input, ctx) {
    const staff = staffOf(ctx);
    const held = await all(ctx, HOLDER, { field: "staff", op: "eq", value: staff.userId }, 100);
    const mine = new Set(held.flatMap((h) => idOf(h.values.place) ?? []));
    if (!mine.size) return { placeIds: [], open: [], askedByMe: [] };
    const { open } = await openTransfers(ctx);
    const shown = open.filter(
      (t) => mine.has(idOf(t.values.from) ?? "") || mine.has(idOf(t.values.to) ?? ""),
    );
    const out = await describe(ctx, shown, true);
    const own = shown.filter((t) => idOf(t.values.askedBy) === staff.userId);
    // Only what askMine could ask again: a transfer from a warehouse.
    const sources = await byIds(
      ctx,
      PLACE,
      own.flatMap((t) => idOf(t.values.from) ?? []),
    );
    return {
      askedByMe: own
        .filter((t) => sources.get(idOf(t.values.from) ?? "")?.values.kind === "warehouse")
        .map((t) => t.id),
      placeIds: [...mine],
      // What another place holds is the office's to read, not the van's.
      open: out.map((t) => forHolder(t, (placeId) => mine.has(placeId))),
    };
  },
});

/** A transfer as the holder of `placeId` reads it: what another place holds is the office's. */
const forHolder = (t: TransferOut, mine: (placeId: string) => boolean): TransferOut => ({
  ...t,
  lines: t.lines.map((l) => ({
    ...l,
    atFrom: mine(t.from.id) ? l.atFrom : null,
    atTo: mine(t.to.id) ? l.atTo : null,
  })),
});

const undoUntil = (from: string | null) =>
  new Date(Date.parse(from ?? "") + UNDO_MINUTES * 60_000).toISOString();

export const sendMine = defineTool({
  description: `Sends a transfer that leaves a stock place you hold (your van): ${SEND_WORDS} Refused for a place you do not hold. undoSendMine takes it back for ${UNDO_MINUTES} minutes. A person's own act.`,
  input: z.object({ transferId: id }),
  output: z.object({
    transfer: transferOut,
    undoUntil: z.string().describe("Until when undoSendMine takes it back (ISO)"),
  }),
  permission: USE,
  humanOnly: true,
  async handler(input, ctx) {
    const transfer = await get(ctx, TRANSFER, input.transferId);
    const from = idOf(transfer.values.from) ?? "";
    await mustHold(ctx, from);
    const sent = forHolder(await send(ctx, transfer), (placeId) => placeId === from);
    return { transfer: sent, undoUntil: undoUntil(sent.sentAt) };
  },
});

export const undoSendMine = defineTool({
  description:
    `Undoes a send you made, within ${UNDO_MINUTES} minutes of it and before it is received: ` +
    "every part is put back in the place it left, by a ledger row of its own, and the transfer " +
    "is asked for again as a new one, which is answered. Refused for a transfer someone else " +
    "sent, one already received (`already_received`), and once you no longer hold the place. " +
    "Undone again, nothing changes. A person's own act.",
  input: z.object({ transferId: id }),
  output: transferOut,
  permission: USE,
  humanOnly: true,
  async handler(input, ctx) {
    const transfer = await get(ctx, TRANSFER, input.transferId);
    const staff = await mustHold(ctx, idOf(transfer.values.from) ?? "");
    if (transfer.values.state !== "sent") {
      throw refuse("not_sent", "This transfer has not been sent");
    }
    if (idOf(transfer.values.sentBy) !== staff.userId) {
      throw new OpsCallError("forbidden", "Someone else sent this transfer");
    }
    const from = idOf(transfer.values.from) ?? "";
    const key = againKey(transfer.id);
    const arrived = () =>
      one(ctx, ARRIVAL, {
        and: [
          { field: "transfer", op: "eq", value: transfer.id },
          { field: "state", op: "eq", value: "arrived" },
        ],
      });
    const lines = (await linesOf(ctx, [transfer])).get(transfer.id) ?? [];
    const wanted = new Map(lines.map((l) => [idOf(l.values.part) ?? "", num(l.values.quantity)]));
    let arrival = await arrived();
    if (!arrival) {
      // Marked as ended with no arrival to say how: nothing here is this undo's.
      if (transfer.values.outcome) {
        throw transfer.values.outcome === "received"
          ? refuse("already_received", "This transfer has been received")
          : refuse("already_returned", "This transfer was cancelled and its parts were put back");
      }
      if (!(Date.now() - Date.parse(text(transfer.values.sentAt) ?? "") <= UNDO_MINUTES * 60_000)) {
        throw tooLate("send");
      }
      await end(ctx, transfer, "returned", wanted, true);
      arrival = await arrived();
    }
    if (arrival?.values.kind === "received") {
      throw refuse("already_received", "This transfer has been received");
    }
    // Put back by a cancel, not by this undo: that stands, and nothing is asked for again.
    if (arrival?.values.undo !== true) {
      throw refuse("already_returned", "This transfer was cancelled and its parts were put back");
    }
    // The parts are back by this undo: asked for again, once, however often this runs.
    const again = await follow(ctx, key, transfer, wanted, {
      again: transfer.id,
      ...(idOf(transfer.values.restOf) ? { restOf: idOf(transfer.values.restOf) as string } : {}),
    });
    await ready(ctx, key);
    return forHolder(await oneOut(ctx, again.id), (placeId) => placeId === from);
  },
});

export const receiveMine = defineTool({
  description: `Receives a sent transfer that comes to a stock place you hold (your van): ${RECEIVE_WORDS} Refused for a place you do not hold. undoReceiveMine takes it back for ${UNDO_MINUTES} minutes. A person's own act.`,
  input: receiveInput,
  output: z.object({
    transfer: transferOut,
    undoUntil: z.string().describe("Until when undoReceiveMine takes it back (ISO)"),
  }),
  permission: USE,
  humanOnly: true,
  async handler(input, ctx) {
    const transfer = await get(ctx, TRANSFER, input.transferId);
    const to = idOf(transfer.values.to) ?? "";
    await mustHold(ctx, to);
    const received = forHolder(await receive(ctx, transfer, input), (placeId) => placeId === to);
    return { transfer: received, undoUntil: undoUntil(received.endedAt) };
  },
});

export const cancelMine = defineTool({
  description:
    "Cancels a transfer already sent from a stock place you hold, before it is received: every " +
    "part is added back to that place, one ledger row for each. Only when the parts really are " +
    "back there. Refused for a place you do not hold, for a transfer not sent yet (`not_sent`: " +
    "the office cancels those), and for one already received (`already_received`). Cancelled " +
    "again, nothing changes. A person's own act.",
  input: z.object({ transferId: id }),
  output: transferOut,
  permission: USE,
  humanOnly: true,
  async handler(input, ctx) {
    const transfer = await get(ctx, TRANSFER, input.transferId);
    await mustHold(ctx, idOf(transfer.values.from) ?? "");
    if (transfer.values.state !== "sent") {
      throw refuse("not_sent", "This transfer has not been sent");
    }
    const from = idOf(transfer.values.from) ?? "";
    return forHolder(await cancel(ctx, transfer.id, true), (placeId) => placeId === from);
  },
});

export const undoReceiveMine = defineTool({
  description:
    `Undoes a receipt you made, within ${UNDO_MINUTES} minutes of it: what arrived comes off ` +
    "your place again, by a ledger row for each part, and the transfer is sent and not " +
    "received, as it was, to be received again. Refused for a receipt someone else made, when a " +
    "part has been used since so the place cannot give it back (`used_since`), and once you no " +
    "longer hold the place. Undone again, nothing changes. A person's own act.",
  input: z.object({ transferId: id }),
  output: transferOut,
  permission: USE,
  humanOnly: true,
  async handler(input, ctx) {
    const transfer = await get(ctx, TRANSFER, input.transferId);
    const place = idOf(transfer.values.to) ?? "";
    const staff = await mustHold(ctx, place);
    const notMine = () => new OpsCallError("forbidden", "Someone else received this transfer");
    /** The transfer reads as sent again, and the undo is finished. */
    const reopen = async (undo: HostRecord) => {
      await ctx.ops.call("record.update", {
        object: TRANSFER,
        id: transfer.id,
        values: { outcome: null, endedByName: null, endedAt: null, short: 0 },
      });
      await ctx.ops.call("record.update", {
        object: UNRECEIVE,
        id: undo.id,
        values: { finished: true },
      });
      return forHolder(await oneOut(ctx, transfer.id), (placeId) => placeId === place);
    };
    const arrival = await one(ctx, ARRIVAL, {
      and: [
        { field: "transfer", op: "eq", value: transfer.id },
        { field: "state", op: "eq", value: "arrived" },
      ],
    });
    if (!arrival) {
      // An undo that died after it let go of the arrival is finished here.
      const left =
        transfer.values.outcome === "received"
          ? await one(ctx, UNRECEIVE, {
              and: [
                { field: "transfer", op: "eq", value: transfer.id },
                { field: "state", op: "eq", value: "undone" },
                { field: "finished", op: "eq", value: false },
              ],
            })
          : null;
      if (!left) {
        if (transfer.values.state === "sent" && !transfer.values.outcome) {
          return forHolder(await oneOut(ctx, transfer.id), (placeId) => placeId === place);
        }
        throw refuse("not_received", "This transfer has not been received");
      }
      if (idOf(left.values.by) !== staff.userId) throw notMine();
      return reopen(left);
    }
    if (arrival.values.kind !== "received") {
      throw refuse("already_returned", "This transfer was cancelled and its parts were put back");
    }
    if (idOf(arrival.values.by) !== staff.userId) throw notMine();
    const mine = () => one(ctx, UNRECEIVE, { field: "arrival", op: "eq", value: arrival.id });
    let undo = await mine();
    // Until the parts are off, the time counts: an undo the place refused is not kept for later.
    if (
      undo?.values.state !== "undone" &&
      !(Date.now() - Date.parse(text(arrival.values.at) ?? "") <= UNDO_MINUTES * 60_000)
    ) {
      throw tooLate("receipt");
    }
    if (!undo) {
      try {
        undo = await ctx.ops.call<HostRecord>("record.create", {
          object: UNRECEIVE,
          values: {
            name: text(transfer.values.name) ?? "Transfer",
            transfer: transfer.id,
            arrival: arrival.id,
            place,
            by: staff.userId,
            byName: staff.name,
            at: new Date().toISOString(),
            finished: false,
          },
        });
      } catch (error) {
        if (codeOf(error) !== "conflict") throw error;
        undo = await mine();
        if (!undo) throw error;
      }
    }
    if (undo.values.state !== "undone") {
      const [came, have] = await Promise.all([
        all(ctx, ARRIVAL_LINE, { field: "arrival", op: "eq", value: arrival.id }),
        all(ctx, UNRECEIVE_LINE, { field: "unreceive", op: "eq", value: undo.id }),
      ]);
      const written = new Set(have.map((l) => idOf(l.values.part) ?? ""));
      for (const line of came) {
        const part = idOf(line.values.part) ?? "";
        if (written.has(part)) continue;
        try {
          await ctx.ops.call("record.create", {
            object: UNRECEIVE_LINE,
            values: {
              name: text(line.values.name) ?? "Transfer",
              unreceive: undo.id,
              part,
              quantity: num(line.values.quantity),
            },
          });
        } catch (error) {
          // Undone twice at once: the other call wrote this line.
          if (codeOf(error) !== "conflict") throw error;
        }
      }
      try {
        await ctx.ops.call("record.update", {
          object: UNRECEIVE,
          id: undo.id,
          from: "undoing",
          values: { state: "undone" },
        });
      } catch (error) {
        if ((await mine())?.values.state !== "undone") {
          // The host refuses to take off more than the place has, in the batch of the move.
          if (stockRule(error)) {
            throw refuse(
              "used_since",
              "Some of these parts have been used since. Ask the office to correct the stock.",
            );
          }
          throw error;
        }
      }
    }
    // The arrival stands in the ledger and lets go of the transfer, which can arrive again.
    await ctx.ops.call("record.update", {
      object: ARRIVAL,
      id: arrival.id,
      values: { transfer: null, undoneOf: transfer.id },
    });
    return reopen(undo);
  },
});

// ---------------------------------------------------------------------------------------------
// The one who holds a van asking the warehouse for parts

/** The warehouse a van asks: the one named, or the first in use by name. Null: there is none. */
async function warehouseOf(ctx: ExtensionContext, fromId?: string) {
  if (fromId) {
    const place = await get(ctx, PLACE, fromId);
    if (place.values.kind !== "warehouse" || place.values.inUse === false) {
      throw refuse("not_a_warehouse", "Parts are asked for from a warehouse in use");
    }
    return place;
  }
  const found = await all(
    ctx,
    PLACE,
    {
      and: [
        { field: "kind", op: "eq", value: "warehouse" },
        { field: "inUse", op: "neq", value: false },
      ],
    },
    100,
  );
  return (
    found.sort((a, b) => (text(a.values.name) ?? "").localeCompare(text(b.values.name) ?? ""))[0] ??
    null
  );
}

/** The most parts partsToAsk answers. */
export const PARTS_TO_ASK_MAX = 200;

export const partsToAsk = defineTool({
  description:
    "The parts a stock place you hold (your van) can ask the warehouse for: each part by name, " +
    "with how many your place holds, how many the warehouse holds, and how many are already " +
    "asked for from the warehouse to your place and not sent. With search, the parts whose name " +
    `contains it; without, the first ${PARTS_TO_ASK_MAX} by name. \`from\` is null when there is ` +
    "no warehouse to ask. Refused for a place you do not hold. A person's own read.",
  input: z.object({
    placeId: id.describe("The place you hold that the parts are for"),
    fromId: id.optional().describe("The warehouse to ask; left out, the first in use by name"),
    search: z.string().trim().min(2).max(80).optional().describe("Part of a part's name"),
  }),
  output: z.object({
    from: placeOut.nullable().describe("The warehouse that is asked"),
    parts: z.array(
      z.object({
        id: z.string(),
        name: z.string().nullable(),
        unit: z.string().nullable(),
        onHand: z.number().describe("What your place holds"),
        atFrom: z.number().describe("What the warehouse holds"),
        asked: z.number().describe("Asked for from the warehouse to your place, not sent yet"),
      }),
    ),
  }),
  risk: "read",
  anyStaff: true,
  humanOnly: true,
  async handler(input, ctx) {
    await mustHold(ctx, input.placeId);
    const from = await warehouseOf(ctx, input.fromId);
    if (!from || from.id === input.placeId) return { from: null, parts: [] };
    const inUse: Filter = { field: "inUse", op: "neq", value: false };
    const parts = await all(
      ctx,
      PART,
      input.search
        ? { and: [inUse, { field: "name", op: "contains", value: input.search }] }
        : inUse,
      PARTS_TO_ASK_MAX,
      { field: "name", direction: "asc" },
    );
    const ids = parts.map((p) => p.id);
    const [here, there, waiting] = await Promise.all([
      ids.length ? levelsAt(ctx, input.placeId, ids) : new Map<string, number>(),
      ids.length ? levelsAt(ctx, from.id, ids) : new Map<string, number>(),
      all(
        ctx,
        TRANSFER,
        {
          and: [
            { field: "state", op: "eq", value: "asked" },
            { field: "ready", op: "eq", value: true },
            { field: "from", op: "eq", value: from.id },
            { field: "to", op: "eq", value: input.placeId },
          ],
        },
        TRANSFERS_OPEN_MAX,
      ),
    ]);
    const asked = new Map<string, number>();
    for (const lines of (await linesOf(ctx, waiting)).values()) {
      for (const line of lines) {
        const partId = idOf(line.values.part) ?? "";
        asked.set(partId, (asked.get(partId) ?? 0) + num(line.values.quantity));
      }
    }
    return {
      from: { id: from.id, name: text(from.values.name) },
      parts: parts.map((p) => ({
        id: p.id,
        name: text(p.values.name),
        unit: text(p.values.unit),
        onHand: here.get(p.id) ?? 0,
        atFrom: there.get(p.id) ?? 0,
        asked: asked.get(p.id) ?? 0,
      })),
    };
  },
});

export const askMine = defineTool({
  description:
    "Asks the warehouse for parts for a stock place you hold (your van). Moves no stock: the " +
    "warehouse sends them and you receive them (receiveMine). It is never refused for what the " +
    "warehouse holds: with fewer than asked it sends what it has and the rest stays to send, " +
    "and the part shows for the office as one to order. Refused for a place you do not hold and " +
    "for a place that is not a warehouse (`not_a_warehouse`). Safe to send twice (requestId). " +
    "cancelAskMine takes it back until it is sent. A person's own act.",
  input: z.object({
    toId: id.describe("The place you hold that the parts are for"),
    fromId: id.optional().describe("The warehouse to ask; left out, the one partsToAsk names"),
    lines: askLines,
    requestId: askKey,
  }),
  output: transferOut,
  permission: USE,
  humanOnly: true,
  async handler(input, ctx) {
    await mustHold(ctx, input.toId);
    const from = await warehouseOf(ctx, input.fromId);
    if (!from) throw refuse("not_a_warehouse", "There is no warehouse to ask");
    const made = await ask(
      ctx,
      { fromId: from.id, toId: input.toId, lines: input.lines, requestId: input.requestId },
      false,
    );
    return forHolder(made, (placeId) => placeId === input.toId);
  },
});

export const cancelAskMine = defineTool({
  description:
    "Cancels a transfer you asked for yourself, before it is sent: nothing had moved. Refused " +
    "for a transfer someone else asked for, and for one already sent (`already_sent`). " +
    "Cancelled again, nothing changes. A person's own act.",
  input: z.object({ transferId: id }),
  output: transferOut,
  permission: USE,
  humanOnly: true,
  async handler(input, ctx) {
    const staff = staffOf(ctx);
    const transfer = await get(ctx, TRANSFER, input.transferId);
    if (idOf(transfer.values.askedBy) !== staff.userId) {
      throw new OpsCallError("forbidden", "Someone else asked for this transfer");
    }
    // Sent and put back (the sender's undo, or a cancel): it was sent, and what stands now is
    // another transfer. `cancel` would answer this one as it is, which is not a cancel.
    if (transfer.values.state === "sent") {
      throw refuse(
        "already_sent",
        `${text(transfer.values.sentByName) ?? "Someone"} has already sent this transfer`,
        { sentByName: text(transfer.values.sentByName), sentAt: text(transfer.values.sentAt) },
      );
    }
    const out = await cancel(ctx, transfer.id, false);
    // What a place holds is its holder's to read: the asker may no longer hold it.
    const held = await all(ctx, HOLDER, { field: "staff", op: "eq", value: staff.userId }, 100);
    const mine = new Set(held.flatMap((h) => idOf(h.values.place) ?? []));
    return forHolder(out, (placeId) => mine.has(placeId));
  },
});
