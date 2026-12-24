// Moving stock, on the phone (stage 105, ADR 1890): what comes to a place a person holds (its
// load list, received with one press, fewer where a part came short), what the place is asked to
// send, and what it has sent that is not received yet. Sending and receiving act at once and
// offer Undo; a sent transfer is cancelled from its own screen, which asks first because it puts
// the parts back. Whose place it is, what may be sent and every refusal are the pack's tools'
// (x.stockkeeping.myTransfers, sendMine, undoSendMine, receiveMine, undoReceiveMine, cancelMine).
// A van asks the warehouse for parts from a searched list that says what each of the two holds
// (partsToAsk, askMine); a request not sent yet is cancelled by whoever made it (cancelAskMine).

import {
  askedWords,
  type MyTransfersHooks,
  newTransferId,
  refusalWords,
  sentWords,
  type Transfer,
  transferItems,
} from "@composable-os/pack-stockkeeping/client";
import { type ReactNode, useRef, useState } from "react";
import { View } from "react-native";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { EmptyState } from "../native-base/empty-state.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { ItemRow } from "../native-base/item-row.tsx";
import { Notice } from "../native-base/notice.tsx";
import { Screen } from "../native-base/screen.tsx";
import { SearchField } from "../native-base/search-field.tsx";
import { Sheet } from "../native-base/sheet.tsx";
import { Stepper } from "../native-base/stepper.tsx";
import { Text } from "../native-base/text.tsx";

export type MovingHooks = Pick<
  MyTransfersHooks,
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

type View_ =
  | { at: "load" }
  | { at: "send"; toId: string }
  | { at: "sent"; transferId: string }
  | { at: "ask" }
  | { at: "asked"; transferId: string }
  | null;
/** A part being asked for: how many, and the warehouse that is asked. */
interface Asking {
  partId: string;
  name: string;
  onHand: number;
  atFrom: number;
  quantity: number;
  fromId: string;
}
/** What was just done, said on the place's screen, with what Undo calls. */
interface Done {
  message: string;
  failed?: boolean;
  undo?: () => Promise<void>;
}

const parts = (n: number) => `${n} ${n === 1 ? "part" : "parts"}`;
const linesOf = (transfers: readonly Transfer[]) =>
  transfers.flatMap((transfer) => transfer.lines.map((line) => ({ transfer, line })));
const lineKey = (transfer: Transfer, partId: string) => `${transfer.id}|${partId}`;
/**
 * What a place sends of each line now, in order: all of it, or what the place has left once the
 * lines before it have taken theirs (two transfers can ask for the same part).
 */
function givesOf(rows: readonly { transfer: Transfer; line: Transfer["lines"][number] }[]) {
  const left = new Map<string, number>();
  const gives = new Map<string, number>();
  for (const { transfer, line } of rows) {
    const has = left.get(line.partId) ?? Math.max(0, line.atFrom ?? line.quantity);
    const n = Math.min(line.quantity, has);
    left.set(line.partId, has - n);
    gives.set(lineKey(transfer, line.partId), n);
  }
  return gives;
}
/** "3 Junction box" for one part, else "3 parts". */
const whatOf = (rows: readonly { line: Transfer["lines"][number]; n: number }[]) => {
  const only = rows.length === 1 ? rows[0] : undefined;
  return only ? `${only.n} ${only.line.name ?? "part"}` : parts(rows.length);
};
const inPlace = (n: number, place: string) => (n > 0 ? `${n} in ${place}` : `None in ${place}`);

/**
 * A place's moving stock. `children` draws the place's own screen and is handed the rows to put
 * on it (the load list, what to send, what is sent); a row pressed, this draws that screen
 * instead. `onMoved` is called when the place's own numbers have changed.
 */
export function MovingStock({
  stock,
  place,
  counting = false,
  onMoved,
  children,
}: {
  stock: MovingHooks;
  place: { id: string; name: string | null; kind?: string | null };
  /** A stocktake of the place is open: counting it is the screen's main button. */
  counting?: boolean;
  onMoved: () => void;
  children: (rows: ReactNode) => ReactNode;
}) {
  const [view, setView] = useState<View_>(null);
  const [search, setSearch] = useState("");
  const [pick, setPick] = useState<Asking | null>(null);
  const askKeys = useRef(new Map<string, string>());
  const list = stock.useMyTransfers();
  const toAsk = stock.usePartsToAsk(place.id, search, view?.at === "ask");
  const askFor = stock.useAskMine();
  const cancelAsk = stock.useCancelAskMine();
  const send = stock.useSendMine();
  const undoSend = stock.useUndoSendMine();
  const receive = stock.useReceiveMine();
  const undoReceive = stock.useUndoReceiveMine();
  const cancel = stock.useCancelMine();
  const [done, setDone] = useState<Done | null>(null);
  // How many of each part arrived, where it is fewer than were sent.
  const [arrived, setArrived] = useState<Record<string, number>>({});
  const [editing, setEditing] = useState<{ key: string; value: number } | null>(null);
  const [asking, setAsking] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);

  const name = place.name ?? "Place";
  const open = list.data?.open ?? [];
  const coming = open.filter((t) => t.to.id === place.id && t.state === "sent");
  const waiting = open.filter((t) => t.to.id === place.id && t.state === "asked");
  const toSend = open.filter((t) => t.from.id === place.id && t.state === "asked");
  const sentOut = open.filter((t) => t.from.id === place.id && t.state === "sent");
  const busy =
    send.isPending ||
    undoSend.isPending ||
    receive.isPending ||
    undoReceive.isPending ||
    cancel.isPending ||
    askFor.isPending ||
    cancelAsk.isPending;
  const mine = new Set(list.data?.askedByMe ?? []);
  /** "Asked for by you, Thu 24 Dec, 7:44 am" for the person's own request. */
  const askedBy = (transfer: Transfer) =>
    mine.has(transfer.id)
      ? askedWords({ askedByName: "you", askedAt: transfer.askedAt })
      : askedWords(transfer);

  const changed = () => {
    void list.refetch?.();
    onMoved();
  };
  const leave = (next: Done | null) => {
    setView(null);
    setRefusal(null);
    setAsking(false);
    setDone(next);
  };
  /**
   * Undo calls each in turn. One the host turns down or cannot be reached for is said, the rest
   * are still tried, and Undo stays for those: the host answers one already undone as it is.
   */
  const undoing = (ids: readonly string[], call: (transferId: string) => Promise<unknown>) =>
    async function undo() {
      let failed: string | null = null;
      const left: string[] = [];
      for (const transferId of ids) {
        try {
          await call(transferId);
        } catch (error) {
          failed = refusalWords(error);
          left.push(transferId);
        }
      }
      setDone(failed ? { message: failed, failed: true, undo: undoing(left, call) } : null);
      changed();
    };
  const got = (transfer: Transfer, line: Transfer["lines"][number]) =>
    arrived[lineKey(transfer, line.partId)] ?? line.quantity;

  async function receiveAll() {
    setRefusal(null);
    const received: string[] = [];
    let short = 0;
    let lines = 0;
    try {
      for (const transfer of coming) {
        const fewer = transfer.lines
          .filter((line) => got(transfer, line) < line.quantity)
          .map((line) => ({ partId: line.partId, quantity: got(transfer, line) }));
        const answer = await receive.mutateAsync({
          transferId: transfer.id,
          ...(fewer.length ? { arrived: fewer } : {}),
        });
        received.push(transfer.id);
        short += answer.transfer.short;
        lines += transfer.lines.length;
      }
    } catch (error) {
      setRefusal(refusalWords(error));
    }
    changed();
    if (!received.length) return;
    // What was typed for a transfer not received yet is kept for the next press.
    setArrived(
      Object.fromEntries(
        Object.entries(arrived).filter(([key]) => !received.some((id) => key.startsWith(`${id}|`))),
      ),
    );
    const next: Done = {
      message: `${parts(lines)} received in ${name}${short ? `, ${short} short` : ""}`,
      undo: undoing(received, (transferId) => undoReceive.mutateAsync({ transferId })),
    };
    // One that failed stays on this screen with why, beside what was received.
    if (received.length < coming.length) setDone(next);
    else leave(next);
  }

  async function sendAll(toId: string, toName: string) {
    setRefusal(null);
    const went: { line: Transfer["lines"][number]; n: number }[] = [];
    const sent: string[] = [];
    // The parts fewer of which went than were asked for, and how many of each are still to send.
    const later: { name: string; n: number }[] = [];
    let failed = false;
    let waits = false;
    const going = toSend.filter((t) => t.to.id === toId);
    const gives = givesOf(linesOf(going));
    try {
      for (const transfer of going) {
        if (!transfer.lines.some((line) => (gives.get(lineKey(transfer, line.partId)) ?? 0) > 0)) {
          waits = true;
          continue;
        }
        const answer = await send.mutateAsync({ transferId: transfer.id });
        sent.push(transfer.id);
        for (const line of answer.transfer.lines) went.push({ line, n: line.quantity });
        for (const line of transfer.lines) {
          const n =
            line.quantity -
            (answer.transfer.lines.find((l) => l.partId === line.partId)?.quantity ?? 0);
          if (n > 0) later.push({ name: line.name ?? "part", n });
        }
      }
    } catch (error) {
      failed = true;
      setRefusal(refusalWords(error));
    }
    changed();
    if (!sent.length) return;
    const next: Done = {
      message: later.length
        ? `Sent to ${toName} · ${
            later.length === 1 && later[0]
              ? `${later[0].n} ${later[0].name}`
              : `some of ${later.length} parts`
          } still to send`
        : `${whatOf(went)} sent to ${toName}`,
      undo: undoing(sent, (transferId) => undoSend.mutateAsync({ transferId })),
    };
    // The rest of a part send, one the place has none for, or one that failed, stays on this screen.
    if (later.length || waits || failed) setDone(next);
    else leave(next);
  }

  async function cancelSent(transfer: Transfer) {
    setRefusal(null);
    try {
      await cancel.mutateAsync({ transferId: transfer.id });
      changed();
      leave({
        message: `Transfer cancelled. ${transferItems(transfer)} back in ${transfer.from.name ?? name}`,
      });
    } catch (error) {
      setAsking(false);
      setRefusal(refusalWords(error));
      changed();
    }
  }

  /**
   * An Undo of one call. Turned down or not reached, it says why and stays to be pressed again:
   * the host answers a cancel made twice, or an ask sent twice under its key, as the first.
   */
  const retrying = (call: () => Promise<unknown>) =>
    async function undo() {
      try {
        await call();
        setDone(null);
      } catch (error) {
        setDone({ message: refusalWords(error), failed: true, undo: retrying(call) });
      }
      changed();
      void toAsk.refetch?.();
    };

  /** Asks the warehouse for the picked part. The list stays open for the next one. */
  async function askPicked(asking: Asking) {
    setRefusal(null);
    // One key for this part and number until the host has answered: a press again after an
    // answer that was lost, the sheet closed in between or not, asks once.
    const of = `${asking.fromId}|${asking.partId}|${asking.quantity}`;
    const key = askKeys.current.get(of) ?? newTransferId();
    askKeys.current.set(of, key);
    try {
      const made = await askFor.mutateAsync({
        toId: place.id,
        fromId: asking.fromId,
        lines: [{ partId: asking.partId, quantity: asking.quantity }],
        requestId: key,
      });
      askKeys.current.delete(of);
      // Another part's sheet may be open by now: only this one's closes.
      setPick((open) => (open?.partId === asking.partId ? null : open));
      setDone({
        message: `${asking.quantity} ${asking.name} asked for from ${made.from.name ?? "the warehouse"}`,
        undo: retrying(() => cancelAsk.mutateAsync({ transferId: made.id })),
      });
    } catch (error) {
      setRefusal(refusalWords(error));
    }
    // After a failure too: the request may have been made, and the list then says so.
    changed();
    void toAsk.refetch?.();
  }

  /** Cancels the person's own request. Undo asks for the same parts again. */
  async function cancelAsked(transfer: Transfer) {
    setRefusal(null);
    try {
      await cancelAsk.mutateAsync({ transferId: transfer.id });
    } catch (error) {
      setRefusal(refusalWords(error));
      changed();
      return;
    }
    changed();
    const key = newTransferId();
    setView({ at: "load" });
    setDone({
      message: "Request cancelled",
      undo: retrying(() =>
        askFor.mutateAsync({
          toId: transfer.to.id,
          fromId: transfer.from.id,
          lines: transfer.lines.map((l) => ({ partId: l.partId, quantity: l.quantity })),
          requestId: key,
        }),
      ),
    });
  }

  const notice = done ? (
    <Notice
      tone={done.failed ? "failed" : "done"}
      message={done.message}
      hasAction={Boolean(done.undo)}
      action="Undo"
      onAction={done.undo && !busy ? () => void done.undo?.() : undefined}
    />
  ) : null;
  const said = refusal ? <Text accessibilityRole="alert">{refusal}</Text> : null;

  if (view?.at === "load") {
    const rows = linesOf(coming);
    const short = rows.reduce(
      (sum, { transfer, line }) => sum + line.quantity - got(transfer, line),
      0,
    );
    const from = [...new Set(coming.map((t) => t.from.name ?? "another place"))];
    const edited = editing
      ? rows.find((r) => lineKey(r.transfer, r.line.partId) === editing.key)
      : null;
    return (
      <Screen>
        <BackHeader back={name} onBack={() => leave(done)} title={`${name} load list`} />
        {said}
        {notice}
        {rows.length ? (
          <View>
            <GroupHeading
              label={from.length === 1 ? `Sent from ${from[0]}` : "Sent"}
              hasCount
              count={String(rows.length)}
            />
            {rows.map(({ transfer, line }, i) => {
              const n = got(transfer, line);
              return (
                <ItemRow
                  key={lineKey(transfer, line.partId)}
                  divider={i > 0}
                  title={line.name ?? "Part"}
                  hasDetail
                  detail={
                    n < line.quantity
                      ? `${n} arrived, ${line.quantity - n} short`
                      : sentWords(transfer)
                  }
                  hasStatus
                  status={String(n)}
                  onPress={() => setEditing({ key: lineKey(transfer, line.partId), value: n })}
                />
              );
            })}
          </View>
        ) : null}
        {waiting.length ? (
          <View>
            <GroupHeading label="Not sent yet" hasCount count={String(linesOf(waiting).length)} />
            {linesOf(waiting).map(({ transfer, line }, i) => (
              <ItemRow
                key={lineKey(transfer, line.partId)}
                divider={i > 0}
                title={line.name ?? "Part"}
                hasDetail
                detail={[transfer.restOf ? "Still to come" : "", askedBy(transfer)]
                  .filter(Boolean)
                  .join(" · ")}
                hasStatus
                status={String(line.quantity)}
                // A person's own request opens, to be cancelled there.
                onPress={
                  mine.has(transfer.id)
                    ? () => {
                        setDone(null);
                        setView({ at: "asked", transferId: transfer.id });
                      }
                    : undefined
                }
              />
            ))}
          </View>
        ) : null}
        {list.data && !rows.length && !waiting.length ? (
          <EmptyState title={`Nothing on its way to ${name}`} />
        ) : null}
        {rows.length ? (
          <Button
            label={`Receive ${parts(rows.length)}${short ? `, ${short} short` : ""}`}
            busy={receive.isPending}
            disabled={busy}
            onPress={() => void receiveAll()}
          />
        ) : null}
        <Sheet
          open={Boolean(edited)}
          title={edited?.line.name ?? "Part"}
          onClose={() => setEditing(null)}
        >
          {edited && editing ? (
            <>
              <Stepper
                size="large"
                label={edited.line.name ?? "Part"}
                value={editing.value}
                min={0}
                max={edited.line.quantity}
                caption={`Arrived of ${edited.line.quantity} sent`}
                onChange={(value) => setEditing({ ...editing, value })}
              />
              <Button
                label={
                  editing.value < edited.line.quantity
                    ? `Save ${editing.value} arrived, ${edited.line.quantity - editing.value} short`
                    : `Save ${editing.value} arrived`
                }
                onPress={() => {
                  setArrived({ ...arrived, [editing.key]: editing.value });
                  setEditing(null);
                }}
              />
            </>
          ) : null}
        </Sheet>
      </Screen>
    );
  }

  if (view?.at === "send") {
    const going = toSend.filter((t) => t.to.id === view.toId);
    const rows = linesOf(going);
    const gives = givesOf(rows);
    const give = (transfer: Transfer, line: Transfer["lines"][number]) =>
      gives.get(lineKey(transfer, line.partId)) ?? 0;
    const ready = rows
      .filter(({ transfer, line }) => give(transfer, line) > 0)
      .map(({ transfer, line }) => ({ line, n: give(transfer, line) }));
    const toName = going[0]?.to.name ?? "the other place";
    const askers = new Set(going.map((t) => t.askedByName));
    return (
      <Screen>
        <BackHeader
          back={name}
          onBack={() => leave(done)}
          title={`${name} to ${toName}`}
          line={askers.size === 1 && going[0] ? askedWords(going[0]) : null}
        />
        {said}
        {notice}
        <View>
          <GroupHeading label="Parts to send" hasCount count={String(rows.length)} />
          {rows.map(({ transfer, line }, i) => (
            <ItemRow
              key={lineKey(transfer, line.partId)}
              divider={i > 0}
              title={line.name ?? "Part"}
              hasDetail
              detail={[transfer.restOf ? "Still to send" : "", inPlace(line.atFrom ?? 0, name)]
                .filter(Boolean)
                .join(" · ")}
              hasStatus
              status={
                give(transfer, line) < line.quantity
                  ? `${give(transfer, line)} of ${line.quantity}`
                  : String(line.quantity)
              }
            />
          ))}
        </View>
        {list.data && !rows.length ? <EmptyState title={`Nothing to send to ${toName}`} /> : null}
        {ready.length ? (
          <Button
            label={`Send ${whatOf(ready)} to ${toName}`}
            busy={send.isPending}
            disabled={busy}
            onPress={() => void sendAll(view.toId, toName)}
          />
        ) : null}
      </Screen>
    );
  }

  if (view?.at === "sent") {
    const transfer = sentOut.find((t) => t.id === view.transferId);
    if (!transfer) {
      return (
        <Screen>
          <BackHeader back={name} onBack={() => leave(null)} title="Transfer" />
          {said}
          {list.data ? <EmptyState title="This transfer has been received or cancelled" /> : null}
        </Screen>
      );
    }
    const from = transfer.from.name ?? name;
    return (
      <Screen>
        <BackHeader
          back={name}
          onBack={() => leave(null)}
          title={`${from} to ${transfer.to.name ?? "another place"}`}
          line={sentWords(transfer)}
        />
        {said}
        <View>
          <GroupHeading label="Parts sent" hasCount count={String(transfer.lines.length)} />
          {transfer.lines.map((line, i) => (
            <ItemRow
              key={line.partId}
              divider={i > 0}
              title={line.name ?? "Part"}
              hasStatus
              status={String(line.quantity)}
            />
          ))}
        </View>
        <Button quiet label="Cancel transfer" disabled={busy} onPress={() => setAsking(true)} />
        <Sheet open={asking} title="Cancel this transfer?" onClose={() => setAsking(false)}>
          <Text>
            It has been sent. Cancelling puts {transferItems(transfer)} back in {from}.
          </Text>
          <Button
            destructive
            label="Cancel transfer"
            busy={cancel.isPending}
            disabled={busy}
            onPress={() => void cancelSent(transfer)}
          />
          <Button quiet label="Keep transfer" onPress={() => setAsking(false)} />
        </Sheet>
      </Screen>
    );
  }

  if (view?.at === "ask") {
    const from = toAsk.data?.from?.name ?? "the warehouse";
    const rows = toAsk.data?.parts ?? [];
    const both = (onHand: number, atFrom: number) =>
      `${inPlace(onHand, name)} · ${inPlace(atFrom, from)}`;
    return (
      <Screen>
        <BackHeader
          back={name}
          onBack={() => {
            setSearch("");
            leave(null);
          }}
          title="Ask for parts"
          line={toAsk.data?.from ? `From ${from}` : null}
        />
        <SearchField label="Search parts" value={search} onChangeText={setSearch} />
        {toAsk.error && !toAsk.data ? (
          <Text accessibilityRole="alert">{refusalWords(toAsk.error)}</Text>
        ) : null}
        {/* With the sheet closed, an ask that failed says so here. */}
        {pick ? null : said}
        {notice}
        <View>
          {rows.map((part, i) => (
            <ItemRow
              key={part.id}
              divider={i > 0}
              title={part.name ?? "Part"}
              hasDetail
              detail={[both(part.onHand, part.atFrom), part.asked ? `${part.asked} asked for` : ""]
                .filter(Boolean)
                .join(" · ")}
              onPress={() => {
                setRefusal(null);
                setPick({
                  partId: part.id,
                  name: part.name ?? "Part",
                  onHand: part.onHand,
                  atFrom: part.atFrom,
                  quantity: 1,
                  // The warehouse whose number is on the screen is the one asked.
                  fromId: toAsk.data?.from?.id ?? "",
                });
              }}
            />
          ))}
        </View>
        {toAsk.data && !toAsk.data.from ? <EmptyState title="No warehouse to ask" /> : null}
        {toAsk.data?.from && !rows.length ? (
          <EmptyState
            title={search.trim() ? `No part called "${search.trim()}"` : "No parts yet"}
          />
        ) : null}
        <Sheet open={Boolean(pick)} title={pick?.name ?? "Part"} onClose={() => setPick(null)}>
          {pick ? (
            <>
              <Stepper
                size="large"
                label={pick.name}
                value={pick.quantity}
                min={1}
                max={999}
                caption={both(pick.onHand, pick.atFrom)}
                onChange={(quantity) => setPick({ ...pick, quantity })}
              />
              {said}
              <Button
                label={`Ask for ${pick.quantity}`}
                busy={askFor.isPending}
                disabled={busy}
                onPress={() => void askPicked(pick)}
              />
            </>
          ) : null}
        </Sheet>
      </Screen>
    );
  }

  if (view?.at === "asked") {
    const transfer = waiting.find((t) => t.id === view.transferId);
    if (!transfer) {
      return (
        <Screen>
          <BackHeader
            back="Load list"
            onBack={() => {
              setRefusal(null);
              setView({ at: "load" });
            }}
            title="Transfer"
          />
          {said}
          {list.data ? <EmptyState title="This transfer has been sent or cancelled" /> : null}
        </Screen>
      );
    }
    return (
      <Screen>
        <BackHeader
          back="Load list"
          onBack={() => {
            setRefusal(null);
            setView({ at: "load" });
          }}
          title={`${transfer.from.name ?? "Another place"} to ${name}`}
          line={askedBy(transfer)}
        />
        {said}
        <View>
          <GroupHeading label="Parts asked for" hasCount count={String(transfer.lines.length)} />
          {transfer.lines.map((line, i) => (
            <ItemRow
              key={line.partId}
              divider={i > 0}
              title={line.name ?? "Part"}
              hasStatus
              status={String(line.quantity)}
            />
          ))}
        </View>
        <Button
          quiet
          label="Cancel request"
          busy={cancelAsk.isPending}
          disabled={busy}
          onPress={() => void cancelAsked(transfer)}
        />
      </Screen>
    );
  }

  const toPlaces = [...new Map(toSend.map((t) => [t.to.id, t.to])).values()];
  const comingParts = linesOf(coming).length;
  const waitingParts = linesOf(waiting).length;
  return children(
    <>
      {list.error && !list.data ? (
        <Text accessibilityRole="alert">{refusalWords(list.error)}</Text>
      ) : null}
      {notice}
      <ItemRow
        title="Load list"
        hasDetail
        detail={
          comingParts || waitingParts
            ? [
                comingParts ? `${parts(comingParts)} to receive` : "",
                waitingParts ? `${waitingParts} not sent yet` : "",
              ]
                .filter(Boolean)
                .join(" · ")
            : `Nothing on its way to ${name}`
        }
        onPress={() => {
          setDone(null);
          setView({ at: "load" });
        }}
      />
      {toPlaces.length ? (
        <View>
          <GroupHeading label="To send" hasCount count={String(linesOf(toSend).length)} />
          {toPlaces.map((to, i) => {
            const going = toSend.filter((t) => t.to.id === to.id);
            const rows = linesOf(going);
            const only = rows.length === 1 ? rows[0] : undefined;
            return (
              <ItemRow
                key={to.id}
                divider={i > 0}
                title={`${whatOf(rows.map(({ line }) => ({ line, n: line.quantity })))} to ${to.name ?? "another place"}`}
                hasDetail
                detail={
                  only?.transfer.restOf
                    ? `Still to send · ${inPlace(only.line.atFrom ?? 0, name).toLowerCase()}`
                    : going[0]
                      ? askedWords(going[0])
                      : ""
                }
                onPress={() => {
                  setDone(null);
                  setView({ at: "send", toId: to.id });
                }}
              />
            );
          })}
        </View>
      ) : null}
      {sentOut.length ? (
        <View>
          <GroupHeading label="Sent, not received yet" hasCount count={String(sentOut.length)} />
          {sentOut.map((transfer, i) => (
            <ItemRow
              key={transfer.id}
              divider={i > 0}
              title={`${transferItems(transfer)} to ${transfer.to.name ?? "another place"}`}
              hasDetail
              detail={sentWords(transfer)}
              onPress={() => {
                setDone(null);
                setView({ at: "sent", transferId: transfer.id });
              }}
            />
          ))}
        </View>
      ) : null}
      {/* A warehouse asks nobody: stock is ordered in to it. */}
      {place.kind !== "warehouse" ? (
        <Button
          label="Ask for parts"
          quiet={counting}
          onPress={() => {
            setDone(null);
            setSearch("");
            setView({ at: "ask" });
          }}
        />
      ) : null}
    </>,
  );
}
