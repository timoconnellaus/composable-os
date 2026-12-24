// Moving stock, on the phone (stage 105, ADR 1890): what comes to a place a person holds (its
// load list, received with one press, fewer where a part came short), what the place is asked to
// send, and what it has sent that is not received yet. Sending and receiving act at once and
// offer Undo; a sent transfer is cancelled from its own screen, which asks first because it puts
// the parts back. Whose place it is, what may be sent and every refusal are the pack's tools'
// (x.stockkeeping.myTransfers, sendMine, undoSendMine, receiveMine, undoReceiveMine, cancelMine).

import {
  askedWords,
  type MyTransfersHooks,
  refusalWords,
  sentWords,
  type Transfer,
  transferItems,
} from "@composable-os/pack-stockkeeping/client";
import { type ReactNode, useState } from "react";
import { View } from "react-native";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { EmptyState } from "../native-base/empty-state.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { ItemRow } from "../native-base/item-row.tsx";
import { Notice } from "../native-base/notice.tsx";
import { Screen } from "../native-base/screen.tsx";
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
>;

type View_ =
  | { at: "load" }
  | { at: "send"; toId: string }
  | { at: "sent"; transferId: string }
  | null;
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
/** What a place sends of a line now: all of it, or what it has. */
const gives = (line: Transfer["lines"][number]) =>
  Math.min(line.quantity, Math.max(0, line.atFrom ?? line.quantity));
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
  onMoved,
  children,
}: {
  stock: MovingHooks;
  place: { id: string; name: string | null };
  onMoved: () => void;
  children: (rows: ReactNode) => ReactNode;
}) {
  const list = stock.useMyTransfers();
  const send = stock.useSendMine();
  const undoSend = stock.useUndoSendMine();
  const receive = stock.useReceiveMine();
  const undoReceive = stock.useUndoReceiveMine();
  const cancel = stock.useCancelMine();
  const [view, setView] = useState<View_>(null);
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
    cancel.isPending;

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
  /** Undo calls each in turn; one the host turns down is said, and the rest are still tried. */
  const undoing = (ids: readonly string[], call: (transferId: string) => Promise<unknown>) =>
    async function undo() {
      let failed: string | null = null;
      for (const transferId of ids) {
        try {
          await call(transferId);
        } catch (error) {
          failed = refusalWords(error);
        }
      }
      setDone(failed ? { message: failed, failed: true } : null);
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
    setArrived({});
    leave({
      message: `${parts(lines)} received in ${name}${short ? `, ${short} short` : ""}`,
      undo: undoing(received, (transferId) => undoReceive.mutateAsync({ transferId })),
    });
  }

  async function sendAll(toId: string, toName: string) {
    setRefusal(null);
    const went: { line: Transfer["lines"][number]; n: number }[] = [];
    const sent: string[] = [];
    let later = 0;
    try {
      for (const transfer of toSend.filter((t) => t.to.id === toId)) {
        if (!transfer.lines.some((line) => gives(line) > 0)) continue;
        const answer = await send.mutateAsync({ transferId: transfer.id });
        sent.push(transfer.id);
        for (const line of answer.transfer.lines) went.push({ line, n: line.quantity });
        later += transfer.items - answer.transfer.items;
      }
    } catch (error) {
      setRefusal(refusalWords(error));
    }
    changed();
    if (!sent.length) return;
    const next: Done = {
      message: `${whatOf(went)} sent to ${toName}${later ? ` · ${later} still to send` : ""}`,
      undo: undoing(sent, (transferId) => undoSend.mutateAsync({ transferId })),
    };
    // The rest of a part send stays on this screen, still to send.
    if (later) setDone(next);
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
        <BackHeader back={name} onBack={() => leave(null)} title={`${name} load list`} />
        {said}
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
                detail={[transfer.restOf ? "Still to come" : "", askedWords(transfer)]
                  .filter(Boolean)
                  .join(" · ")}
                hasStatus
                status={String(line.quantity)}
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
    const ready = rows
      .filter(({ line }) => gives(line) > 0)
      .map(({ line }) => ({ line, n: gives(line) }));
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
                gives(line) < line.quantity
                  ? `${gives(line)} of ${line.quantity}`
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
    </>,
  );
}
