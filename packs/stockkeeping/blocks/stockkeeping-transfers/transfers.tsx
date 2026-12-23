// Transfers (stage 105, ADR 1890): the parts asked to go from one place to another. Those not
// received yet, newest first, and the last that ended. One opens beside the page with its parts
// and what both places hold: mark it sent, mark it received, or cancel it. The stock moves in the
// host as a transfer is sent and received (x.stockkeeping.sendTransfer, receiveTransfer), never
// here; cancelling one already sent puts its parts back where they came from, so it asks first.

import {
  askedWords,
  countWords,
  endedWords,
  refusalRule,
  refusalWords,
  sentWords,
  shortWords,
  type Transfer,
  type TransfersHooks,
  transferItems,
  transferTitle,
  waitingOn,
} from "@composable-os/pack-stockkeeping/client";
import { useId, useState } from "react";
import { Alert, AlertTitle } from "../ui-alert/alert.tsx";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../ui-alert-dialog/alert-dialog.tsx";
import { Button } from "../ui-button/button.tsx";
import { Checkbox } from "../ui-checkbox/checkbox.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError, FieldLabel } from "../ui-field/field.tsx";
import { ItemSheet } from "../ui-item-sheet/item-sheet.tsx";
import { QueueGroup, WorkRow } from "../ui-queue/queue.tsx";

type Staff = readonly { id: string; name?: string | null }[] | undefined;

/** Who asked or sent, and who it waits on: "Asked for by Jo Marsh, Wed 9 Dec, 9:02 am". */
const progress = (transfer: Transfer) =>
  transfer.state === "asked" ? askedWords(transfer) : sentWords(transfer);

export function Transfers({ stockkeeping: stock }: { stockkeeping: TransfersHooks }) {
  const list = stock.useTransfers();
  const staff = stock.useStaff?.().data?.items;
  const [openId, setOpenId] = useState<string | null>(null);

  if (list.error && !list.data) return <FieldError>{refusalWords(list.error)}</FieldError>;
  const data = list.data;
  if (!data) return <p aria-busy="true">Loading the transfers…</p>;
  const open = [...data.open, ...data.ended].find((transfer) => transfer.id === openId) ?? null;

  if (data.open.length === 0 && data.ended.length === 0) {
    return <EmptyState title="No transfers yet" />;
  }
  const row = (transfer: Transfer, i: number, ended: boolean) => (
    <WorkRow
      key={transfer.id}
      divider={i > 0}
      className="self-stretch"
      state={transfer.id === openId ? "open" : "default"}
      title={transferTitle(transfer)}
      hasAttention={shortWords(transfer) !== ""}
      attention={shortWords(transfer)}
      hasLine
      // Who and when sit in the line, where there is room for them at any width.
      line={[
        transferItems(transfer),
        ended ? sentWords({ sentByName: transfer.sentByName, sentAt: null }) : progress(transfer),
      ].join(" · ")}
      hasFact1={ended || waitingOn(transfer, staff) !== null}
      fact1={ended ? endedWords(transfer) : (waitingOn(transfer, staff) ?? "")}
      hasFact2={false}
      hasFact3={false}
      hasAction
      action={
        <Button
          variant="outline"
          size="sm"
          aria-label={`Open ${transferTitle(transfer)}, ${transferItems(transfer)}`}
          onClick={() => setOpenId(transfer.id)}
        >
          Open
        </Button>
      }
    />
  );

  return (
    <div className="flex flex-col gap-6">
      {data.open.length === 0 ? (
        <EmptyState title="Every transfer is received" />
      ) : (
        <QueueGroup
          label="Transfers not received yet"
          count={data.open.length}
          hasNote={data.truncated}
          note="There are more than are shown here"
          rows={data.open.map((transfer, i) => row(transfer, i, false))}
        />
      )}
      {data.ended.length > 0 && (
        <QueueGroup
          label="Transfers received or cancelled"
          count={data.ended.length}
          rows={data.ended.map((transfer, i) => row(transfer, i, true))}
        />
      )}
      {open && (
        <TransferSheet
          key={open.id}
          stock={stock}
          transfer={open}
          staff={staff}
          onOpenChange={(next) => !next && setOpenId(null)}
          onChanged={() => void list.refetch?.()}
        />
      )}
    </div>
  );
}

/** One transfer: its parts, and what can be done with it now. */
function TransferSheet({
  stock,
  transfer,
  staff,
  onOpenChange,
  onChanged,
}: {
  stock: Pick<TransfersHooks, "useSendTransfer" | "useReceiveTransfer" | "useCancelTransfer">;
  transfer: Transfer;
  staff: Staff;
  onOpenChange: (open: boolean) => void;
  onChanged: () => void;
}) {
  const send = stock.useSendTransfer();
  const receive = stock.useReceiveTransfer();
  const cancel = stock.useCancelTransfer();
  const [refusal, setRefusal] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  // The host's words when sending now leaves the place below a minimum (the stock moved since the
  // transfer was asked for): said with a tick, and sent again with it.
  const [below, setBelow] = useState<string | null>(null);
  const [anyway, setAnyway] = useState(false);
  const anywayId = useId();
  const busy = send.isPending || receive.isPending || cancel.isPending;
  const from = transfer.from.name ?? "the place it left";
  const to = transfer.to.name ?? "the place it goes to";

  const run = async (act: () => Promise<unknown>) => {
    setRefusal(null);
    try {
      await act();
    } catch (error) {
      setRefusal(refusalWords(error));
    }
    // Read again either way: a refusal means the transfer or the stock moved meanwhile.
    onChanged();
  };
  const id = { transferId: transfer.id };
  const sendIt = async () => {
    if (below && !anyway) return setRefusal("Tick Send anyway, or cancel the transfer");
    setRefusal(null);
    try {
      await send.mutateAsync(below ? { ...id, anyway: true } : id);
    } catch (error) {
      if (refusalRule(error) === "below_minimum") setBelow(refusalWords(error));
      else setRefusal(refusalWords(error));
    }
    onChanged();
  };
  const ended = transfer.state !== "asked" && transfer.state !== "sent";

  return (
    <ItemSheet
      open
      onOpenChange={onOpenChange}
      title={transferTitle(transfer)}
      description={[
        ended ? endedWords(transfer) : progress(transfer),
        ended ? shortWords(transfer) : waitingOn(transfer, staff),
      ]
        .filter(Boolean)
        .join(" · ")}
      footer={
        ended ? undefined : (
          <>
            {transfer.state === "asked" ? (
              <Button disabled={busy} onClick={() => void sendIt()}>
                Mark transfer sent
              </Button>
            ) : (
              <Button disabled={busy} onClick={() => void run(() => receive.mutateAsync(id))}>
                Mark transfer received
              </Button>
            )}
            <Button
              variant="outline"
              disabled={busy}
              onClick={() =>
                transfer.state === "sent" ? setAsking(true) : void run(() => cancel.mutateAsync(id))
              }
            >
              Cancel transfer
            </Button>
          </>
        )
      }
    >
      {below && transfer.state === "asked" && (
        <>
          <Alert variant="warning">
            <AlertTitle>{below}.</AlertTitle>
          </Alert>
          <div className="flex items-center gap-2">
            <Checkbox
              id={anywayId}
              checked={anyway}
              onCheckedChange={(next: boolean | "indeterminate") => {
                setAnyway(next === true);
                setRefusal(null);
              }}
            />
            <FieldLabel htmlFor={anywayId}>Send anyway</FieldLabel>
          </div>
        </>
      )}
      {refusal && <FieldError>{refusal}</FieldError>}
      <QueueGroup
        label={ended ? "Parts" : transfer.state === "asked" ? "Parts to send" : "Parts sent"}
        count={transfer.lines.length}
        rows={transfer.lines.map((line, i) => (
          <WorkRow
            key={line.partId}
            divider={i > 0}
            className="self-stretch"
            title={line.name ?? "Part"}
            hasLine={line.atFrom !== null && line.atTo !== null}
            line={`In ${from}: ${countWords(line.atFrom ?? 0).toLowerCase()} · In ${to}: ${countWords(line.atTo ?? 0).toLowerCase()}`}
            fact1={
              line.arrived !== null && line.arrived !== line.quantity
                ? `${line.arrived} of ${line.quantity} arrived`
                : String(line.quantity)
            }
            hasFact2={Boolean(line.unit)}
            fact2={line.unit ?? ""}
            hasFact3={false}
          />
        ))}
      />
      {asking && (
        <AlertDialog open onOpenChange={(next) => (next ? undefined : setAsking(false))}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Cancel this transfer?</AlertDialogTitle>
              <AlertDialogDescription>
                It has been sent. Cancelling puts {transferItems(transfer)} back in {from}.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep transfer</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  setAsking(false);
                  void run(() => cancel.mutateAsync({ ...id, putBack: true }));
                }}
              >
                Cancel transfer
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </ItemSheet>
  );
}
