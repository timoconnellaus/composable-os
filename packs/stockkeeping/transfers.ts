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
// A transfer that leaves the place it comes from below a part's minimum is refused
// (`below_minimum`) unless it is asked for `anyway`; one for more than the place has to give is
// refused whatever is said (`not_enough`). Both are judged again as it is sent: the host refuses
// more than the place holds, and `sendTransfer` refuses a send that now leaves the place below a
// minimum unless the transfer was asked for anyway or the send says `anyway`.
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
  num,
  PART,
  type Page,
  PLACE,
  refuse,
  staffOf,
  text,
} from "./host.ts";
import { canGive, leavesBelow, type PlaceStock } from "./minimums.ts";

export const MINIMUM = "stockkeeping.minimum";
export const TRANSFER = "stockkeeping.transfer";
export const TRANSFER_LINE = "stockkeeping.transferline";
export const ARRIVAL = "stockkeeping.arrival";
export const ARRIVAL_LINE = "stockkeeping.arrivalline";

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
    "the stock list as below minimum, and a transfer that would leave it below is refused " +
    "unless it is asked for anyway. 0 clears it. Moves no stock.",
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
  belowMinimum: z.boolean().describe("Asked for knowing it leaves the place below a minimum"),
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

export const askTransfer = defineTool({
  description:
    "Asks for parts to be moved from one stock place to another. Moves no stock: the parts come " +
    "off the place they leave when the transfer is sent (sendTransfer) and are added where they " +
    "go when it is received (receiveTransfer). Refused for more of a part than the place has to " +
    "give, counting what is already asked to leave it (`not_enough`). Refused when it leaves " +
    "that place below a part's minimum (`below_minimum`), unless anyway is true. Safe to send " +
    "twice (requestId): the transfer already made is answered. cancelTransfer takes it back.",
  input: z.object({
    fromId: id.describe("The place the parts leave"),
    toId: id.describe("The place they go to"),
    lines: z
      .array(
        z.object({
          partId: id,
          quantity: z.number().int().min(1).max(100_000).describe("Whole units, one or more"),
        }),
      )
      .min(1)
      .max(TRANSFER_MAX_LINES)
      .describe("Each part once"),
    anyway: z
      .boolean()
      .optional()
      .describe("Ask for it although it leaves the place it comes from below a minimum"),
    requestId: z
      .string()
      .trim()
      .min(8)
      .max(64)
      .describe("A key made once where it was pressed: sent again, nothing changes"),
  }),
  output: transferOut,
  risk: "write",
  permission: COUNT,
  async handler(input, ctx) {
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

    const [from, to, parts, held, moving, minimums] = await Promise.all([
      get(ctx, PLACE, input.fromId),
      get(ctx, PLACE, input.toId),
      byIds(ctx, PART, [...wanted.keys()]),
      levelsAt(ctx, input.fromId, [...wanted.keys()]),
      movingOf(ctx),
      minimumsOf(ctx, [...wanted.keys()]),
    ]);
    const fromName = nameOf(from, "This place");
    if (from.values.inUse === false || to.values.inUse === false) {
      throw refuse("not_in_use", "One of these places is no longer in use");
    }
    let below = false;
    for (const [partId, quantity] of wanted) {
      const part = parts.get(partId);
      if (!part) throw new OpsCallError("not_found", "No such part");
      const stock: PlaceStock = {
        onHand: held.get(partId) ?? 0,
        minimum: minimums.get(partId)?.get(from.id) ?? 0,
        in: 0,
        out: moving.get(partId)?.get(from.id)?.out ?? 0,
      };
      const has = canGive(stock);
      if (quantity > has) {
        throw refuse(
          "not_enough",
          `${fromName} has ${has} of ${nameOf(part, "this part")} to give`,
          {
            partId,
            canGive: has,
          },
        );
      }
      if (leavesBelow(stock, quantity)) {
        if (!input.anyway) {
          throw refuse(
            "below_minimum",
            `This leaves ${fromName} with ${has - quantity} of ${nameOf(part, "this part")}, below its minimum of ${stock.minimum}`,
            { partId, left: has - quantity, minimum: stock.minimum },
          );
        }
        below = true;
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
          belowMinimum: below,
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
  },
});

// ---------------------------------------------------------------------------------------------
// Sending, receiving and taking one back

const stockRule = (error: unknown) =>
  (error as { details?: { rule?: string } })?.details?.rule === "stock";

export const sendTransfer = defineTool({
  description:
    "Marks a transfer sent: its parts come off the place they leave, one ledger row for each, " +
    "and they are on their way until the transfer is received. Refused when the place no longer " +
    "has them all (`not_enough`). Refused when sending now leaves that place below a part's " +
    "minimum (`below_minimum`: the stock moved since it was asked for), unless it was asked for " +
    "anyway or anyway is true here. Sent again, nothing changes. A person's act: an " +
    "assistant's call waits for one.",
  input: z.object({
    transferId: id,
    anyway: z
      .boolean()
      .optional()
      .describe("Send it although it now leaves the place it comes from below a minimum"),
  }),
  output: transferOut,
  permission: COUNT,
  personApproves: true,
  async handler(input, ctx) {
    const staff = staffOf(ctx);
    const transfer = await get(ctx, TRANSFER, input.transferId);
    if (transfer.values.state === "sent") return oneOut(ctx, transfer.id);
    if (transfer.values.state !== "asked") {
      throw refuse("cancelled", "This transfer was cancelled");
    }
    // Left by an ask that died before its parts were written: asking again finishes it.
    if (transfer.values.ready !== true) throw new OpsCallError("not_found", "No such transfer");
    // The minimum is judged again as it is sent: the place may hold fewer than when it was asked.
    let below = transfer.values.belowMinimum === true;
    if (!below) {
      const fromId = idOf(transfer.values.from) ?? "";
      const lines = (await linesOf(ctx, [transfer])).get(transfer.id) ?? [];
      const partIds = lines.flatMap((l) => idOf(l.values.part) ?? []);
      const [held, minimums] = await Promise.all([
        levelsAt(ctx, fromId, partIds),
        minimumsOf(ctx, partIds),
      ]);
      const leftOf = (line: HostRecord) =>
        (held.get(idOf(line.values.part) ?? "") ?? 0) - num(line.values.quantity);
      // Holding fewer than it sends is the host's refusal, below, and comes before any minimum.
      for (const line of lines.some((l) => leftOf(l) < 0) ? [] : lines) {
        const partId = idOf(line.values.part) ?? "";
        const minimum = minimums.get(partId)?.get(fromId) ?? 0;
        const left = leftOf(line);
        if (!minimum || left >= minimum) continue;
        if (!input.anyway) {
          const place = await get(ctx, PLACE, fromId);
          throw refuse(
            "below_minimum",
            `Sending this leaves ${nameOf(place, "this place")} with ${left} of ${text(line.values.name) ?? "a part"}, below its minimum of ${minimum}`,
            { partId, left, minimum },
          );
        }
        below = true;
      }
    }
    try {
      await ctx.ops.call("record.update", {
        object: TRANSFER,
        id: transfer.id,
        from: "asked",
        values: {
          state: "sent",
          ...(below && transfer.values.belowMinimum !== true ? { belowMinimum: true } : {}),
          sentBy: staff.userId,
          sentByName: staff.name,
          sentAt: new Date().toISOString(),
        },
      });
    } catch (error) {
      const now = await get(ctx, TRANSFER, transfer.id);
      if (now.values.state === "sent") return oneOut(ctx, transfer.id);
      if (now.values.state === "cancelled")
        throw refuse("cancelled", "This transfer was cancelled");
      if (!stockRule(error)) throw error;
      // The host refuses to take more than the place has, in the batch of the move. Say which.
      const from = idOf(transfer.values.from) ?? "";
      const lines = (await linesOf(ctx, [transfer])).get(transfer.id) ?? [];
      const [place, held] = await Promise.all([
        get(ctx, PLACE, from),
        levelsAt(
          ctx,
          from,
          lines.flatMap((l) => idOf(l.values.part) ?? []),
        ),
      ]);
      const short = lines.find(
        (l) => (held.get(idOf(l.values.part) ?? "") ?? 0) < num(l.values.quantity),
      );
      const onHand = held.get(idOf(short?.values.part) ?? "") ?? 0;
      throw refuse(
        "not_enough",
        short
          ? `${nameOf(place, "This place")} has ${onHand} of ${text(short.values.name) ?? "a part"} now`
          : `${nameOf(place, "This place")} no longer has all of these parts`,
        short ? { partId: idOf(short.values.part), onHand } : {},
      );
    }
    return oneOut(ctx, transfer.id);
  },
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
  if (!made || made.values.state !== "arrived") throw busy();
  await mark(ctx, transfer, made);
  if (made.values.kind !== kind) throw other();
  return oneOut(ctx, transfer.id);
}

export const receiveTransfer = defineTool({
  description:
    "Receives a sent transfer: what arrived is added to the place it was going to, one ledger " +
    "row for each part. Without arrived, everything sent arrived; with it, name the parts that " +
    "came short and how many of each did arrive (0 for none), and the rest stay as sent. What " +
    "did not arrive is in neither place: correct the stock where it turns up. Refused for a " +
    "transfer not sent yet, and for one cancelled and put back. Received again, nothing " +
    "changes. A person's act: an assistant's call waits for one.",
  input: z.object({
    transferId: id,
    arrived: z
      .array(z.object({ partId: id, quantity: z.number().int().min(0).max(100_000) }))
      .max(TRANSFER_MAX_LINES)
      .optional()
      .describe("Only the parts that came short, with how many of each arrived"),
  }),
  output: transferOut,
  permission: COUNT,
  personApproves: true,
  async handler(input, ctx) {
    const transfer = await get(ctx, TRANSFER, input.transferId);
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
  },
});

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
  async handler(input, ctx) {
    const staff = staffOf(ctx);
    let transfer = await get(ctx, TRANSFER, input.transferId);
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
        transfer = await get(ctx, TRANSFER, input.transferId);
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
    if (!input.putBack) {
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
  },
});
