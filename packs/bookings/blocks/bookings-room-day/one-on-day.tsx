// One thing on a room's day, beside it: someone's booking, to mark as paid, move or cancel; or a
// time kept for something else, to open again.
import { dateIn, formatClock, type ScreenLinks } from "@composable-os/client";
import {
  type BookingsHooks,
  dayAndTime,
  gearToHandOver,
  instantOn,
  type RoomDayItem,
  type RoomOnDay,
  roomSpan,
  shortPrice,
  timeOfDay,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { TriangleAlertIcon } from "lucide-react";
import { useId, useState } from "react";
import { Facts, Loading, Tiles } from "../bookings-one-to-one-parts/parts.tsx";
import { Alert, AlertDescription } from "../ui-alert/alert.tsx";
import { Button } from "../ui-button/button.tsx";
import { FieldError, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import type { AnywayCall } from "../ui-let-past/let-past.tsx";
import { DockPanel } from "../ui-side-dock/side-dock.tsx";
import { LetThemPast, type Stopped, saidOf, stoppedBy } from "./book-in.tsx";

type Hooks = Pick<
  BookingsHooks,
  | "useRoomSlots"
  | "useRoomMoveFor"
  | "useRoomCancelFor"
  | "useRoomPaid"
  | "useGearPaid"
  | "useRoomUnblock"
>;

interface Props {
  bookings: Hooks;
  room: RoomOnDay;
  item: RoomDayItem;
  zone: string;
  currency: string | null;
  links?: ScreenLinks;
  /** It changed and stays open. */
  onChanged: (said: string) => void;
  /** It changed and is not here any more. */
  onDone: (said: string) => void;
  onClose: () => void;
}

export function OneOnDay(props: Props) {
  return props.item.kind === "block" ? <Kept {...props} /> : <Booking {...props} />;
}

function Kept({ bookings, room, item, zone, onDone, onClose }: Props) {
  const open = bookings.useRoomUnblock();
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <DockPanel
      title={item.title || t("gym.roomDay.busy")}
      line={room.name}
      onClose={onClose}
      footer={
        <Button
          type="button"
          variant="outline"
          className="w-full max-md:h-11"
          disabled={open.isPending}
          onClick={async () => {
            if (!item.id) return;
            setProblem(null);
            try {
              await open.mutateAsync({ blockId: item.id });
              onDone(t("gym.roomDay.opened"));
            } catch (error) {
              setProblem(saidOf(error));
            }
          }}
        >
          {t("gym.roomDay.openAgain")}
        </Button>
      }
    >
      <Facts facts={[{ label: t("gym.roomDay.when"), value: roomSpan(item, zone) }]} />
      {problem ? <FieldError>{problem}</FieldError> : null}
    </DockPanel>
  );
}

function Booking({
  bookings,
  room,
  item,
  zone,
  currency,
  links,
  onChanged,
  onDone,
  onClose,
}: Props) {
  const [doing, setDoing] = useState<"look" | "move" | "cancel">("look");
  const [problem, setProblem] = useState<string | null>(null);
  const paid = bookings.useRoomPaid();
  const gearPaid = bookings.useGearPaid();
  const cancel = bookings.useRoomCancelFor();
  const roomBookingId = item.id ?? "";
  const name = item.title ?? t("gym.roomDay.busy");
  const over = Date.parse(item.startsAt) <= Date.now();
  const price = item.owes === null ? "" : shortPrice(item.owes, currency);

  async function run(what: () => Promise<void>) {
    setProblem(null);
    try {
      await what();
    } catch (error) {
      setProblem(saidOf(error));
    }
  }
  const setPaid = (value: boolean) =>
    run(async () => {
      const answer = await paid.mutateAsync({ roomBookingId, paid: value });
      if (answer.result === "refused") return setProblem(answer.message);
      onChanged(t(value ? "gym.oneToOne.paid" : "gym.roomDay.undoPaid"));
    });
  const setGearPaid = (value: boolean) =>
    run(async () => {
      const answer = await gearPaid.mutateAsync({ roomBookingId, paid: value });
      if (answer.result === "refused") return setProblem(answer.message);
      onChanged(t(value ? "gym.oneToOne.paid" : "gym.roomDay.undoPaid"));
    });
  const gearPrice = item.gearDue > 0 ? shortPrice(item.gearDue, currency) : "";
  const cancelIt = () =>
    run(async () => {
      const answer = await cancel.mutateAsync({ roomBookingId });
      if (answer.result === "refused") return setProblem(answer.message);
      onDone(
        [
          t("gym.roomDay.cancelled", { name }),
          answer.refund
            ? t("gym.roomDay.refundWaits")
            : answer.paid
              ? t("gym.roomDay.giveBack")
              : "",
        ]
          .filter(Boolean)
          .join(". "),
      );
    });

  if (doing === "move") {
    return (
      <Move
        bookings={bookings}
        room={room}
        item={item}
        zone={zone}
        onDone={onDone}
        onBack={() => setDoing("look")}
      />
    );
  }
  return (
    <DockPanel
      title={doing === "cancel" ? t("gym.roomDay.cancelTitle") : name}
      line={doing === "cancel" ? `${name}, ${roomSpan(item, zone)}` : room.name}
      onClose={onClose}
      footer={
        doing === "cancel" ? (
          <>
            <Button
              type="button"
              variant="outline"
              className="flex-1 max-md:h-11"
              onClick={() => setDoing("look")}
            >
              {t("gym.roomDay.keep")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="flex-1 max-md:h-11"
              disabled={cancel.isPending}
              onClick={() => void cancelIt()}
            >
              {t("gym.roomDay.cancelBooking")}
            </Button>
          </>
        ) : over || item.paying ? null : (
          <>
            <Button
              type="button"
              variant="outline"
              className="flex-1 max-md:h-11"
              onClick={() => setDoing("move")}
            >
              {t("gym.roomDay.move")}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="flex-1 max-md:h-11"
              onClick={() => setDoing("cancel")}
            >
              {t("gym.roomDay.cancelBooking")}
            </Button>
          </>
        )
      }
    >
      {doing === "cancel" ? (
        <p className="text-sm">
          {t(
            item.byCard
              ? "gym.roomDay.cancelCard"
              : item.paid
                ? "gym.roomDay.cancelPaid"
                : "gym.roomDay.cancelLine",
            { name },
          )}
        </p>
      ) : (
        <>
          <Facts
            facts={[
              { label: t("gym.roomDay.when"), value: roomSpan(item, zone) },
              {
                label: t("gym.room.howManyCome"),
                value: item.people ? t("gym.room.people", { count: item.people }) : "",
              },
              {
                label: t("gym.roomDay.pays"),
                value: [
                  item.included ? t("gym.roomDay.plan") : "",
                  item.owes !== null
                    ? t("gym.roomDay.toPay", { price })
                    : item.paying
                      ? t("gym.roomDay.paying")
                      : item.paid
                        ? t(item.byCard ? "gym.roomDay.byCard" : "gym.oneToOne.paid")
                        : "",
                ]
                  .filter(Boolean)
                  .join(", "),
              },
              {
                label: t("gym.bring.gear"),
                value: [
                  ...gearToHandOver(item.gear),
                  gearPrice && (item.gearPaid ? t("gym.oneToOne.paid") : ""),
                ]
                  .filter(Boolean)
                  .join(", "),
              },
              { label: t("gym.roomDay.note"), value: item.note ?? "" },
            ]}
          />
          {item.owes !== null || (item.paid && !item.byCard) ? (
            <Button
              type="button"
              variant={item.paid ? "ghost" : "default"}
              className="w-fit max-md:h-11"
              disabled={paid.isPending}
              onClick={() => void setPaid(!item.paid)}
            >
              {t(item.paid ? "gym.roomDay.undoPaid" : "gym.roomDay.setPaid")}
            </Button>
          ) : null}
          {gearPrice && item.gearPaid !== "with_booking" ? (
            <Button
              type="button"
              variant={item.gearPaid ? "ghost" : "default"}
              className="w-fit max-md:h-11"
              disabled={gearPaid.isPending}
              onClick={() => void setGearPaid(!item.gearPaid)}
            >
              {item.gearPaid
                ? t("gym.bring.undoGearPaid")
                : t("gym.bring.takeGearPaid", { price: gearPrice })}
            </Button>
          ) : null}
          {links && item.personId ? (
            <Button asChild variant="link" className="h-auto w-fit p-0 max-md:min-h-11">
              <a href={links.record("person", item.personId)}>{t("gym.roomDay.profile")}</a>
            </Button>
          ) : null}
        </>
      )}
      {problem ? <FieldError>{problem}</FieldError> : null}
    </DockPanel>
  );
}

/** Moving one: a day and a time, or one of the free ones pressed. */
function Move({
  bookings,
  room,
  item,
  zone,
  onDone,
  onBack,
}: {
  bookings: Hooks;
  room: RoomOnDay;
  item: RoomDayItem;
  zone: string;
  onDone: (said: string) => void;
  onBack: () => void;
}) {
  const id = useId();
  const [date, setDate] = useState(dateIn(item.startsAt, zone));
  const [time, setTime] = useState(timeOfDay(item.startsAt, zone));
  const [warnings, setWarnings] = useState<string[]>([]);
  const [stopped, setStopped] = useState<Stopped | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const move = bookings.useRoomMoveFor();
  const roomBookingId = item.id ?? "";
  const slots = bookings.useRoomSlots({
    roomId: room.id,
    roomBookingId,
    from: instantOn(date, "00:00", zone),
  });
  const free = slots.data?.days.find((d) => d.date === date)?.times ?? [];
  const change = (what: () => void) => {
    setWarnings([]);
    setStopped(null);
    setProblem(null);
    what();
  };
  async function send(anyway?: AnywayCall) {
    if (!time) return setProblem(t("gym.roomDay.pickTime"));
    setProblem(null);
    try {
      const answer = await move.mutateAsync({
        roomBookingId,
        startsAt: instantOn(date, time, zone),
        sure: warnings.length > 0 || anyway !== undefined,
        ...(anyway ? { anyway } : {}),
      });
      if (answer.result === "ask") return setWarnings(answer.warnings);
      if (answer.result === "refused") {
        const rule = stoppedBy(answer, anyway);
        setStopped(rule);
        return rule ? undefined : setProblem(answer.message);
      }
      onDone(t("gym.roomDay.moved", { time: dayAndTime(answer.startsAt, zone) }));
    } catch (error) {
      setProblem(saidOf(error));
    }
  }
  return (
    <DockPanel
      title={t("gym.room.moveBooking")}
      line={`${item.title ?? t("gym.roomDay.busy")}, ${roomSpan(item, zone)}`}
      onClose={onBack}
      footer={
        stopped ? null : (
          <Button
            type="button"
            className="w-full max-md:h-11"
            disabled={move.isPending}
            onClick={() => void send()}
          >
            {t(warnings.length ? "gym.roomDay.moveAnyway" : "gym.roomDay.move")}
          </Button>
        )
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <div className="grid gap-1.5">
          <FieldLabel htmlFor={`${id}-date`}>{t("gym.roomDay.date")}</FieldLabel>
          <Input
            id={`${id}-date`}
            type="date"
            className="max-md:h-11"
            value={date}
            onChange={(e) => e.target.value && change(() => setDate(e.target.value))}
          />
        </div>
        <div className="grid gap-1.5">
          <FieldLabel htmlFor={`${id}-time`}>{t("gym.roomDay.time")}</FieldLabel>
          <Input
            id={`${id}-time`}
            type="time"
            className="max-md:h-11"
            step={300}
            value={time}
            onChange={(e) => change(() => setTime(e.target.value))}
          />
        </div>
      </div>
      {!slots.data ? (
        slots.error ? null : (
          <Loading />
        )
      ) : free.length ? (
        <Tiles
          label={t("gym.roomDay.freeTimes")}
          choices={free.map((x) => ({
            key: timeOfDay(x.startsAt, zone),
            label: formatClock(x.startsAt, zone),
          }))}
          chosen={free.some((x) => timeOfDay(x.startsAt, zone) === time) ? time : ""}
          onChoose={(next) => change(() => setTime(next))}
        />
      ) : (
        <p className="text-muted-foreground text-sm">{t("gym.roomDay.noneFree")}</p>
      )}
      {warnings.length ? (
        <Alert variant="warning">
          <TriangleAlertIcon />
          <AlertDescription>{warnings.join(" ")}</AlertDescription>
        </Alert>
      ) : null}
      {stopped ? (
        <LetThemPast
          stopped={stopped}
          action={t("gym.roomDay.moveAnyway")}
          busy={move.isPending}
          problem={problem}
          onGo={(anyway) => void send(anyway)}
        />
      ) : problem ? (
        <FieldError>{problem}</FieldError>
      ) : null}
    </DockPanel>
  );
}
