// One warning, opened (stage 180): what happened and its photo, for staff only; what they were told
// and what was said since, with a box to answer; the bookings it took; and taking it back, which says
// which bookings could be made again and which could not.
import { Button } from "@composable-os/ui/components/button";
import { Field, FieldError, FieldLabel } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { ItemSheet } from "@composable-os/ui/components/item-sheet";
import { TextMessage } from "@composable-os/ui/components/messages";
import { DetailItem, DetailList } from "@composable-os/ui/components/record";
import { Textarea } from "@composable-os/ui/components/textarea";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { formatDateTime, holdDay } from "#/lib/format";
import { callOp } from "#/lib/operations";
import { errorMessage, invalidateOps, useOp, useOpMutation } from "#/lib/query";
import { CHANGES, sayUnpaid } from "./warning-banner";
import { didWords, feeState, mayWords, titleOf, type Warning } from "./words";

export function WarningSheet({
  warning,
  name,
  mayDecide,
  zone,
  onClose,
}: {
  warning: Warning;
  name: string;
  /** This person may take it back and let them join again. */
  mayDecide: boolean;
  zone: string | undefined;
  onClose: () => void;
}) {
  const [takingBack, setTakingBack] = useState(false);
  const letBack = useOpMutation("warning.letBack", { invalidates: CHANGES });
  const [again, setAgain] = useState<Again[] | null>(null);
  const kept = !warning.takenBack;

  async function onLetBack() {
    try {
      const may = await letBack.mutateAsync({ id: warning.id });
      toast.success(may.book ? `${name} can join again` : `Done. ${mayWords(name, may)}`);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  const footer =
    takingBack || again ? undefined : (
      <>
        {warning.barred && warning.ending !== "due" && mayDecide ? (
          <Button variant="outline" disabled={letBack.isPending} onClick={() => void onLetBack()}>
            Let them join again
          </Button>
        ) : null}
        {kept && mayDecide ? (
          <Button variant="outline" onClick={() => setTakingBack(true)}>
            Take it back
          </Button>
        ) : null}
      </>
    );
  return (
    <ItemSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title={titleOf(warning)}
      description={didWords(warning, zone)}
      footer={footer}
    >
      {again ? (
        <GivenBack items={again} />
      ) : takingBack ? (
        <TakeBack
          warning={warning}
          name={name}
          onCancel={() => setTakingBack(false)}
          onDone={(items) => {
            setTakingBack(false);
            if (items.length) setAgain(items);
          }}
        />
      ) : null}
      <DetailList className="grid gap-3">
        {warning.note ? (
          <DetailItem label="What happened, only for staff" value={warning.note} />
        ) : null}
        {warning.photo ? <WarningPhoto id={warning.photo} /> : null}
        <DetailItem
          label="By"
          value={[warning.givenBy?.name, formatDateTime(warning.givenAt, zone ?? null)]
            .filter(Boolean)
            .join(", ")}
        />
        {warning.fee ? (
          <DetailItem
            label="The fee"
            value={
              warning.fee.orderId ? (
                <Link
                  to="/orders/$id"
                  params={{ id: warning.fee.orderId }}
                  className="underline underline-offset-4"
                >
                  {feeState(warning)}
                </Link>
              ) : (
                feeState(warning)
              )
            }
          />
        ) : null}
        {warning.bookings.length ? (
          <DetailItem
            label={
              warning.bookings.some((b) => b.how === "lost")
                ? "Bookings they lost"
                : "Bookings cancelled"
            }
            value={warning.bookings
              .map(
                (b) =>
                  `${b.title}, ${formatDateTime(b.startsAt, b.zone)}${b.againId ? " (booked again)" : ""}`,
              )
              .join("\n")}
          />
        ) : null}
        {warning.takenBack ? (
          <DetailItem
            label="Taken back"
            value={[
              [warning.takenBack.by?.name, holdDay(warning.takenBack.at, zone)]
                .filter(Boolean)
                .join(", "),
              warning.takenBack.why,
            ]
              .filter(Boolean)
              .join("\n")}
          />
        ) : null}
        {warning.told ? <DetailItem label="They were told" value={warning.told} /> : null}
      </DetailList>
      {warning.does === "note" ? null : <Talk warning={warning} name={name} zone={zone} />}
    </ItemSheet>
  );
}

/** What was said since, and the box to answer in. */
function Talk({
  warning,
  name,
  zone,
}: {
  warning: Warning;
  name: string;
  zone: string | undefined;
}) {
  const [words, setWords] = useState("");
  const [missed, setMissed] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const reply = useOpMutation("warning.reply");
  async function onSend() {
    if (!words.trim()) {
      setMissed(true);
      box.current?.focus();
      return;
    }
    try {
      await reply.mutateAsync({ id: warning.id, words: words.trim() });
      setWords("");
      toast.success("Sent");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }
  return (
    <section className="grid gap-3" aria-label="What was said">
      {warning.messages.map((m) => (
        <TextMessage
          key={`${m.at} ${m.words}`}
          from={m.byStaff ? "us" : "them"}
          text={m.words}
          meta={[m.name, formatDateTime(m.at, zone ?? null)].filter(Boolean).join(", ")}
        />
      ))}
      <Field need="optional" className="grid gap-2">
        <FieldLabel htmlFor="warning-reply">{`Write to ${name}`}</FieldLabel>
        <Textarea
          id="warning-reply"
          ref={box}
          aria-invalid={missed || undefined}
          aria-describedby={missed ? "warning-reply-missed" : undefined}
          rows={3}
          maxLength={2000}
          value={words}
          onChange={(event) => {
            setWords(event.target.value);
            setMissed(false);
          }}
        />
        {missed ? <FieldError id="warning-reply-missed">Write something first</FieldError> : null}
      </Field>
      <Button
        className="justify-self-start max-md:h-11"
        variant="outline"
        disabled={reply.isPending}
        onClick={() => void onSend()}
      >
        Send
      </Button>
    </section>
  );
}

function WarningPhoto({ id }: { id: string }) {
  const opened = useOp("photo.open", { ids: [id] }, { staleTime: 4 * 60_000 });
  const photo = opened.data?.items[0];
  if (opened.isPending) return null;
  return (
    <DetailItem
      label="Photo, only for staff"
      value={
        photo ? (
          <a href={photo.url} target="_blank" rel="noreferrer" className="block w-fit">
            {photo.smallUrl ? (
              <img
                src={photo.smallUrl}
                alt="What happened. Open it larger"
                className="max-h-64 rounded-md border border-border"
              />
            ) : (
              "Open the file"
            )}
          </a>
        ) : (
          "The photo can't be opened."
        )
      }
    />
  );
}

/** A booking the warning took, and why it could not be made again (null: it was). */
export interface Again {
  id: string;
  words: string;
  why: string | null;
}

function TakeBack({
  warning,
  name,
  onCancel,
  onDone,
}: {
  warning: Warning;
  name: string;
  onCancel: () => void;
  onDone: (again: Again[]) => void;
}) {
  const client = useQueryClient();
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function onTakeBack() {
    setBusy(true);
    setProblem(null);
    try {
      const done = await callOp("warning.takeBack", {
        id: warning.id,
        ...(why.trim() ? { why: why.trim() } : {}),
      });
      // One at a time, as each could take the place or the use the next one needs.
      const again: Again[] = [];
      for (const b of done.bookings) {
        const words = `${b.title}, ${formatDateTime(b.startsAt, b.zone)}`;
        try {
          await callOp("warning.giveBack", { id: warning.id, object: b.object, bookingId: b.id });
          again.push({ id: b.id, words, why: null });
        } catch (error) {
          again.push({ id: b.id, words, why: errorMessage(error) });
        }
      }
      sayUnpaid(done.payments);
      if (done.fee?.state === "paid") {
        toast.warning("The fee was already paid. Open its order to pay it back.");
      }
      if (done.refunded) toast.success("What they paid for single bookings is being paid back");
      if (done.stillEnded.length) {
        toast.warning(
          `Already ended, so they join again to have it: ${done.stillEnded.join(", ")}`,
        );
      }
      toast.success(warning.does === "note" ? "Taken back" : `Taken back. ${name} is being told.`);
      onDone(again);
    } catch (error) {
      setProblem(errorMessage(error));
    } finally {
      setBusy(false);
      for (const prefix of ["warning.", ...CHANGES, "order.", "activity."]) {
        void invalidateOps(client, prefix);
      }
    }
  }

  return (
    <div className="grid gap-3 rounded-lg border p-4">
      <p className="text-sm">{takeBackWords(warning, name)}</p>
      <Field need="optional" className="grid gap-2">
        <FieldLabel htmlFor="take-back-why">Why, only for staff</FieldLabel>
        <Input
          id="take-back-why"
          maxLength={500}
          value={why}
          onChange={(event) => setWhy(event.target.value)}
        />
      </Field>
      {problem ? <FieldError>{problem}</FieldError> : null}
      <div className="flex justify-end gap-2">
        <Button variant="outline" className="max-md:h-11" onClick={onCancel} disabled={busy}>
          Not now
        </Button>
        <Button className="max-md:h-11" onClick={() => void onTakeBack()} disabled={busy}>
          {busy ? "Taking it back…" : "Take it back"}
        </Button>
      </div>
    </div>
  );
}

/** What taking it back does, before it is done. */
export function takeBackWords(warning: Warning, name: string): string {
  const parts = ["It won't count any more."];
  if (warning.does === "suspend" && warning.after) {
    parts.push(mayWords(name, warning.after));
    if (warning.after?.payments) parts.push("Payments start again.");
  }
  if (warning.does === "end") {
    parts.push(
      warning.ending === "due"
        ? "The membership carries on."
        : `The membership has ended and stays ended. ${warning.after?.book ? `${name} can join again.` : mayWords(name, warning.after)}`,
    );
  }
  if (warning.does === "fee") parts.push("The fee comes off if it isn't paid yet.");
  if (warning.bookings.length) parts.push("Bookings that still have a place are booked again.");
  if (warning.does !== "note") parts.push("They are told.");
  return parts.join(" ");
}

function GivenBack({ items }: { items: Again[] }) {
  const made = items.filter((b) => !b.why);
  const not = items.filter((b) => b.why);
  return (
    <div className="grid gap-3 rounded-lg border p-4 text-sm" role="status">
      {made.length ? (
        <div className="grid gap-1">
          <p className="font-medium">Booked again</p>
          {made.map((b) => (
            <p key={b.id}>{b.words}</p>
          ))}
        </div>
      ) : null}
      {not.length ? (
        <div className="grid gap-1">
          <p className="font-medium">Not booked again</p>
          {not.map((b) => (
            <p key={b.id}>{`${b.words}. ${b.why}`}</p>
          ))}
        </div>
      ) : null}
    </div>
  );
}
