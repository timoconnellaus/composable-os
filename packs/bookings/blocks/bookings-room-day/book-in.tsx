// Booking someone into a room at the desk: which room, who, how long, how many, when and what
// pays. A time is typed, or one of the free ones pressed. What it passes (the room's hours, how far
// ahead, how often) is said once and booked anyway; its ages, what it needs, a hold or a limit on the person are let
// past with a reason. Which of these there is to say is the host's.
import { formatClock } from "@composable-os/client";
import {
  type AdultAnswer,
  type AdultRefused,
  adultAsk,
  type BookingsHooks,
  instantOn,
  type RoomOnDay,
  roomSpan,
  shortPrice,
  timeOfDay,
  whereLabel,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { TriangleAlertIcon } from "lucide-react";
import { useId, useState } from "react";
import { Rows, Tiles } from "../bookings-one-to-one-parts/parts.tsx";
import { AdultStep } from "../bookings-parts/adult-step.tsx";
import { Alert, AlertDescription } from "../ui-alert/alert.tsx";
import { Button } from "../ui-button/button.tsx";
import { FieldError, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import {
  type AnywayCall,
  type AnywayRule,
  anywayNeedsReason,
  LetPast,
  passAlso,
} from "../ui-let-past/let-past.tsx";
import { SearchSelect } from "../ui-search-select/search-select.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { DockPanel } from "../ui-side-dock/side-dock.tsx";

type Hooks = Pick<BookingsHooks, "useRoomSlots" | "useRoomFor" | "useFindPeople">;
type Person = { id: string; name: string | null; email: string | null };
type Pays = "plan" | "there" | "paid";

/** The room a panel is about, where there is more than one. */
export function RoomPick({
  rooms,
  value,
  onChange,
}: {
  rooms: readonly Pick<RoomOnDay, "id" | "name" | "location">[];
  value: string;
  onChange: (id: string) => void;
}) {
  const id = useId();
  if (rooms.length < 2) return null;
  return (
    <div className="grid gap-1.5">
      <FieldLabel htmlFor={id}>{t("gym.room.room")}</FieldLabel>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="w-full max-md:min-h-11">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {rooms.map((r) => (
            <SelectItem key={r.id} value={r.id}>
              {whereLabel({ room: r.name, location: r.location })}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

/** A rule about the person that refused: staff may let them past it. */
export interface Stopped {
  message: string;
  rule: AnywayRule;
  tried: AnywayCall | undefined;
  /** Which adult comes with a child, or what must be ticked (stage 167): asked for in place. */
  adult?: AdultRefused | null;
}

const ABOUT_THEM = new Set([
  "ages",
  "birth_date_needed",
  "needs",
  "on_hold",
  "limited",
  ...["adult_needed", "adult_full", "adult_place", "tick_needed"],
]);

/** The rule about the person in a refusal, or null when it is about something else. */
export function stoppedBy(
  answer: Parameters<typeof adultAsk>[0] & {
    reason: string;
    message: string;
    code: string | null;
  },
  tried: AnywayCall | undefined,
): Stopped | null {
  if (!ABOUT_THEM.has(answer.reason) || !answer.code) return null;
  return {
    message: answer.message,
    rule: answer.code as AnywayRule,
    tried,
    adult: adultAsk(answer),
  };
}

/** Why they are refused, the reason to go on, and the button. */
export function LetThemPast({
  stopped,
  action,
  busy,
  problem,
  onGo,
  onAdult,
}: {
  stopped: Stopped;
  action: string;
  busy: boolean;
  problem: string | null;
  onGo: (anyway: AnywayCall) => void;
  /** Where they can say here which adult comes. */
  onAdult?: (answer: AdultAnswer) => void;
}) {
  return (
    <LetPast
      key={stopped.message}
      message={stopped.message}
      action={action}
      reasonNeeded={anywayNeedsReason(stopped.tried, stopped.rule)}
      busy={busy}
      problem={problem}
      onLetPast={(reason) => onGo(passAlso(stopped.tried, stopped.rule, reason))}
    >
      {onAdult && stopped.adult ? (
        <AdultStep
          key={stopped.adult.reason}
          inside
          asked={stopped.adult}
          busy={busy}
          continueLabel={t("gym.roomDay.book")}
          onAnswer={onAdult}
        />
      ) : null}
    </LetPast>
  );
}

/** What went wrong, in the host's words, or that it could not be reached. */
export const saidOf = (error: unknown): string => {
  const { code, message } = (error ?? {}) as { code?: string; message?: string };
  return code && message ? message : t("gym.oneToOne.offline");
};

export function BookIn({
  bookings,
  rooms,
  room: start,
  date: startDate,
  time: startTime,
  zone,
  currency,
  onDone,
  onClose,
}: {
  bookings: Hooks;
  rooms: readonly RoomOnDay[];
  room: RoomOnDay;
  date: string;
  /** The time pressed on the day, or empty. */
  time: string;
  zone: string;
  currency: string | null;
  onDone: (said: string) => void;
  onClose: () => void;
}) {
  const id = useId();
  const [roomId, setRoomId] = useState(start.id);
  const room = rooms.find((r) => r.id === roomId) ?? start;
  const [query, setQuery] = useState("");
  const [person, setPerson] = useState<Person | null>(null);
  const [lengthId, setLengthId] = useState<string | null>(null);
  const [minutes, setMinutes] = useState("60");
  const [people, setPeople] = useState(1);
  const [date, setDate] = useState(startDate);
  const [time, setTime] = useState(startTime);
  const [pays, setPays] = useState<Pays | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [stopped, setStopped] = useState<Stopped | null>(null);
  const [comes, setComes] = useState<AdultAnswer>({});
  const [problem, setProblem] = useState<string | null>(null);

  const found = bookings.useFindPeople({ query });
  const length = room.lengths.find((l) => l.id === lengthId) ?? room.lengths[0] ?? null;
  const slots = bookings.useRoomSlots(
    length
      ? {
          roomId: room.id,
          lengthId: length.id,
          people,
          from: instantOn(date, "00:00", zone),
          ...(person ? { personId: person.id } : {}),
        }
      : null,
  );
  const free = slots.data?.days.find((d) => d.date === date)?.times ?? [];
  const chosen = free.find((x) => timeOfDay(x.startsAt, zone) === time) ?? null;
  const included = Boolean(person && slots.data?.included);
  const pay: Pays = pays && (pays !== "plan" || included) ? pays : included ? "plan" : "there";
  const book = bookings.useRoomFor();
  const options = [
    ...(person ? [person] : []),
    ...(found.data?.people ?? []).filter((p) => p.id !== person?.id),
  ];
  /** Anything changed is asked about again. */
  const change = (what: () => void) => {
    setWarnings([]);
    setStopped(null);
    setProblem(null);
    setComes({});
    what();
  };

  async function send(sure: boolean, anyway?: AnywayCall, answered: AdultAnswer = {}) {
    setProblem(null);
    const given = { ...comes, ...answered };
    setComes(given);
    if (!person) return setProblem(t("gym.roomDay.pickPerson"));
    if (!time) return setProblem(t("gym.roomDay.pickTime"));
    try {
      const answer = await book.mutateAsync({
        roomId: room.id,
        personId: person.id,
        startsAt: instantOn(date, time, zone),
        ...(length ? { lengthId: length.id } : { minutes: Number(minutes) || 0 }),
        people,
        pays: pay,
        sure,
        ...given,
        ...(anyway ? { anyway } : {}),
      });
      if (answer.result === "ask") {
        setStopped(null);
        return setWarnings(answer.warnings);
      }
      if (answer.result === "refused") {
        const rule = stoppedBy(answer, anyway);
        setStopped(rule);
        return rule ? undefined : setProblem(answer.message);
      }
      onDone(
        t("gym.roomDay.booked", {
          name: person.name ?? t("gym.roomDay.busy"),
          time: roomSpan(answer, zone),
        }),
      );
    } catch (error) {
      setProblem(saidOf(error));
    }
  }

  return (
    <DockPanel
      title={t("gym.roomDay.bookSomeone")}
      size="wide"
      onClose={onClose}
      footer={
        stopped ? null : (
          <Button
            type="button"
            className="w-full max-md:h-11"
            disabled={book.isPending}
            onClick={() => void send(warnings.length > 0)}
          >
            {t(warnings.length ? "gym.roomDay.bookAnyway" : "gym.roomDay.book")}
          </Button>
        )
      }
    >
      <div className="grid gap-1.5">
        <FieldLabel htmlFor={`${id}-who`}>{t("gym.timetable.member")}</FieldLabel>
        <SearchSelect
          id={`${id}-who`}
          label={t("gym.timetable.member")}
          placeholder={t("gym.roomDay.findPerson")}
          options={options.map((p) => ({
            value: p.id,
            label: p.name ?? p.email ?? "",
            ...(p.name && p.email ? { detail: p.email } : {}),
          }))}
          value={person?.id ?? null}
          onValueChange={(next) =>
            change(() => setPerson(options.find((p) => p.id === next) ?? null))
          }
          onQueryChange={setQuery}
        />
      </div>
      <RoomPick
        rooms={rooms}
        value={room.id}
        onChange={(next) =>
          change(() => {
            setRoomId(next);
            setLengthId(null);
            setPeople(1);
          })
        }
      />
      {length ? (
        <Tiles
          label={t("gym.oneToOne.howLong")}
          choices={room.lengths.map((l) => ({ key: l.id, label: `${l.minutes} min` }))}
          chosen={length.id}
          onChoose={(key) => change(() => setLengthId(key))}
        />
      ) : (
        <div className="grid w-32 gap-1.5">
          <FieldLabel htmlFor={`${id}-minutes`}>{t("gym.roomDay.minutesLong")}</FieldLabel>
          <Input
            id={`${id}-minutes`}
            className="max-md:h-11"
            inputMode="numeric"
            value={minutes}
            onChange={(e) => change(() => setMinutes(e.target.value))}
          />
        </div>
      )}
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
      {length && slots.data ? (
        free.length ? (
          <Tiles
            label={t("gym.roomDay.freeTimes")}
            choices={free.map((x) => ({
              key: timeOfDay(x.startsAt, zone),
              label: formatClock(x.startsAt, zone),
            }))}
            chosen={chosen ? time : ""}
            onChoose={(next) => change(() => setTime(next))}
          />
        ) : (
          <p className="text-muted-foreground text-sm">{t("gym.roomDay.noneFree")}</p>
        )
      ) : null}
      {(room.most ?? 1) > 1 ? (
        <div className="grid gap-1.5">
          <FieldLabel htmlFor={`${id}-people`}>{t("gym.room.howMany")}</FieldLabel>
          <Select
            value={String(people)}
            onValueChange={(next) => change(() => setPeople(Number(next)))}
          >
            <SelectTrigger id={`${id}-people`} className="w-32 max-md:min-h-11">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Array.from({ length: Math.min(room.most ?? 1, 60) }, (_, i) => String(i + 1)).map(
                (n) => (
                  <SelectItem key={n} value={n}>
                    {n}
                  </SelectItem>
                ),
              )}
            </SelectContent>
          </Select>
        </div>
      ) : null}
      <Rows
        label={t("gym.roomDay.pays")}
        choices={[
          ...(included ? [{ key: "plan", label: t("gym.roomDay.plan") }] : []),
          ...(["there", "paid"] as const).map((key) => ({
            key,
            label: t(key === "there" ? "gym.roomDay.payThere" : "gym.roomDay.paidNow"),
            ...(chosen?.price ? { line: shortPrice(chosen.price, currency) } : {}),
          })),
        ]}
        chosen={pay}
        onChoose={(key) => setPays(key as Pays)}
      />
      {warnings.length ? (
        <Alert variant="warning">
          <TriangleAlertIcon />
          <AlertDescription>{warnings.join(" ")}</AlertDescription>
        </Alert>
      ) : null}
      {stopped ? (
        <LetThemPast
          stopped={stopped}
          action={t("gym.roomDay.bookAnyway")}
          busy={book.isPending}
          problem={problem}
          onGo={(anyway) => void send(true, anyway)}
          onAdult={(answer) => void send(warnings.length > 0, stopped.tried, answer)}
        />
      ) : problem ? (
        <FieldError>{problem}</FieldError>
      ) : null}
    </DockPanel>
  );
}
