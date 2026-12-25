// Keeping a room for something else (cleaning, a private party), or closing it for a day or more.
// When people have it booked then, who they are is shown first, and nothing changes until it is
// pressed again: each is then cancelled and told by the host.
import { formatClock } from "@composable-os/client";
import {
  type BookingsHooks,
  instantOn,
  type RoomOnDay,
  roomSpan,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { TriangleAlertIcon } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "../ui-alert/alert.tsx";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { DockPanel } from "../ui-side-dock/side-dock.tsx";
import { RoomPick, saidOf } from "./book-in.tsx";

type Answer = Awaited<ReturnType<ReturnType<BookingsHooks["useRoomBlock"]>["mutateAsync"]>>;
type Affected = Extract<Answer, { result: "affected" }>["bookings"];

/** A day and a time, side by side. */
function Moment({
  label,
  date,
  time,
  onDate,
  onTime,
}: {
  label: string;
  date: string;
  time: string;
  onDate: (date: string) => void;
  onTime: (time: string) => void;
}) {
  return (
    <fieldset className="grid gap-1.5">
      <legend className="mb-1.5 font-medium text-sm">{label}</legend>
      <div className="grid grid-cols-2 gap-3">
        <Input
          type="date"
          className="max-md:h-11"
          aria-label={`${label}, ${t("gym.roomDay.date").toLowerCase()}`}
          value={date}
          onChange={(e) => e.target.value && onDate(e.target.value)}
        />
        <Input
          type="time"
          className="max-md:h-11"
          aria-label={`${label}, ${t("gym.roomDay.time").toLowerCase()}`}
          step={300}
          value={time}
          onChange={(e) => onTime(e.target.value)}
        />
      </div>
    </fieldset>
  );
}

export function BlockTime({
  bookings,
  rooms,
  room: start,
  date,
  zone,
  onDone,
  onClose,
}: {
  bookings: Pick<BookingsHooks, "useRoomBlock">;
  rooms: readonly RoomOnDay[];
  room: RoomOnDay;
  date: string;
  zone: string;
  onDone: (said: string) => void;
  onClose: () => void;
}) {
  const id = useId();
  const [roomId, setRoomId] = useState(start.id);
  const room = rooms.find((r) => r.id === roomId) ?? start;
  const [from, setFrom] = useState({ date, time: "14:00" });
  const [until, setUntil] = useState({ date, time: "16:00" });
  const [reason, setReason] = useState("");
  const [affected, setAffected] = useState<Affected | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const block = bookings.useRoomBlock();
  const change = (what: () => void) => {
    setAffected(null);
    setProblem(null);
    what();
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (block.isPending || !reason.trim()) return;
    if (!from.time || !until.time) return setProblem(t("gym.roomDay.pickTime"));
    setProblem(null);
    const at = {
      startsAt: instantOn(from.date, from.time, zone),
      // Midnight at the end of the last day is written 00:00 of it: read as the day's end.
      endsAt: instantOn(until.date, until.time === "00:00" ? "24:00" : until.time, zone),
    };
    try {
      const answer = await block.mutateAsync({
        roomId: room.id,
        ...at,
        reason: reason.trim(),
        ...(affected ? { cancel: affected.map((b) => b.roomBookingId) } : {}),
      });
      if (answer.result === "affected") return setAffected(answer.bookings);
      if (answer.result === "refused") {
        setAffected(null);
        return setProblem(answer.message);
      }
      const said = { room: room.name, time: roomSpan(at, zone), count: answer.cancelled };
      onDone(t(answer.cancelled ? "gym.roomDay.blockedCancelled" : "gym.roomDay.blocked", said));
    } catch (error) {
      setProblem(saidOf(error));
    }
  }

  return (
    <Form className="contents" onSubmit={submit} id={id}>
      <DockPanel
        title={t("gym.roomDay.blockTime")}
        size="wide"
        onClose={onClose}
        footer={
          <Button
            type="submit"
            form={id}
            className="w-full max-md:h-11"
            variant={affected ? "destructive" : "default"}
            disabled={block.isPending}
          >
            {affected
              ? t("gym.roomDay.blockAnyway", { count: affected.length })
              : t("gym.roomDay.block")}
          </Button>
        }
      >
        <RoomPick
          rooms={rooms}
          value={room.id}
          onChange={(next) => change(() => setRoomId(next))}
        />
        <Moment
          label={t("gym.roomDay.from")}
          {...from}
          onDate={(next) =>
            change(() => {
              setFrom({ ...from, date: next });
              if (until.date < next) setUntil({ ...until, date: next });
            })
          }
          onTime={(next) => change(() => setFrom({ ...from, time: next }))}
        />
        <Moment
          label={t("gym.roomDay.until")}
          {...until}
          onDate={(next) => change(() => setUntil({ ...until, date: next }))}
          onTime={(next) => change(() => setUntil({ ...until, time: next }))}
        />
        <Field need="required" missing={t("gym.roomDay.whatForMissing")}>
          <FieldLabel>{t("gym.roomDay.whatFor")}</FieldLabel>
          <Input
            className="max-md:h-11"
            maxLength={200}
            value={reason}
            onChange={(e) => change(() => setReason(e.target.value))}
          />
        </Field>
        {affected ? (
          <Alert variant="warning">
            <TriangleAlertIcon />
            <AlertTitle className="line-clamp-none">
              {t("gym.roomDay.affected", { count: affected.length })}
            </AlertTitle>
            <AlertDescription>
              <ul className="grid gap-0.5">
                {affected.map((b) => (
                  <li key={b.roomBookingId}>
                    {[
                      b.name ?? t("gym.roomDay.busy"),
                      from.date === until.date ? formatClock(b.startsAt, zone) : roomSpan(b, zone),
                      b.paid ? t(b.byCard ? "gym.roomDay.byCard" : "gym.oneToOne.paid") : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        ) : null}
        {problem ? <FieldError>{problem}</FieldError> : null}
      </DockPanel>
    </Form>
  );
}
