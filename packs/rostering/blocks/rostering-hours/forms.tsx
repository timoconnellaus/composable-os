// The two forms of Hours (stage 104 step 8, ADR 1389), each in the panel beside the page: a
// person's usual hours changed from a date, with the days not worked and why; and other hours for
// one day (an exception). Hours on a day marked not worked (a TAFE day) are refused once by the
// tool, shown here as a warning that can be gone past for that day only.
//
// The forms follow the form rule: only an optional field is marked, the button is always active,
// and what is missing is said at its field.
import { formatDay, momentAt } from "@composable-os/client";
import {
  clockWords,
  DAY_OFF_REASONS,
  type DayOffReason,
  daysWords,
  finishOf,
  type HoursPerson,
  hostDetails,
  hoursProblem,
  hoursWords,
  lengthBetween,
  paidMinutesAWeek,
  type RosteringHooks,
  rosterRefusal,
  usuallyOffWords,
  WEEKDAY_KEYS,
  type Weekday,
  weekdayName,
  weekdayOf,
} from "@composable-os/pack-rostering/client";
import { type FormEvent, useEffect, useId, useState } from "react";
import { Alert, AlertDescription } from "../ui-alert/alert.tsx";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldDescription, FieldError, FieldLabel, FieldNeed } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { DockPanel } from "../ui-side-dock/side-dock.tsx";
import { WeekdayButtons } from "../ui-weekly-times/weekly-times.tsx";

/** An exception just added, and what takes it back. */
export interface Undo {
  account: string;
  date: string;
  was: { startsAt: string; endsAt: string; breakMinutes: number } | null;
  said: string;
}

/** One set of hours as the form holds it. */
interface Row {
  id: string;
  days: Weekday[];
  starts: string;
  finishes: string;
  breakMinutes: string;
}

const asDays = (days: readonly string[]): Weekday[] =>
  WEEKDAY_KEYS.filter((day) => days.includes(day));
const lineOf = (row: Row) => ({
  days: row.days,
  starts: row.starts,
  length: row.starts && row.finishes ? lengthBetween(row.starts, row.finishes) : 0,
  breakMinutes: Number(row.breakMinutes) || 0,
});
const [hourOf, minuteOf] = [
  (time: string) => Number(time.split(":")[0]),
  (time: string) => Number(time.split(":")[1]),
];

export function ChangeUsualHours({
  rostering,
  account,
  name,
  today,
  onClose,
  onSaved,
}: {
  rostering: Pick<RosteringHooks, "useUsualHours" | "useSetUsualHours">;
  account: string;
  name: string;
  today: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const usual = rostering.useUsualHours(account);
  const save = rostering.useSetUsualHours();
  const id = useId();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [reasons, setReasons] = useState<Partial<Record<Weekday, DayOffReason>>>({});
  const [from, setFrom] = useState(today);
  const [problem, setProblem] = useState<string | null>(null);

  // The form starts from the hours the person has now.
  const loaded = usual.data;
  useEffect(() => {
    if (!loaded || rows) return;
    setRows(
      loaded.lines.length
        ? loaded.lines.map((line) => ({
            id: line.id,
            days: line.days,
            starts: line.starts,
            finishes: finishOf(line.starts, line.length),
            breakMinutes: line.breakMinutes ? String(line.breakMinutes) : "",
          }))
        : [
            {
              id: "new-0",
              days: ["mon", "tue", "wed", "thu", "fri"],
              starts: "07:00",
              finishes: "15:30",
              breakMinutes: "30",
            },
          ],
    );
    setReasons(Object.fromEntries(loaded.daysOff.map((d) => [d.weekday, d.reason])));
  }, [loaded, rows]);

  const all = rows ?? [];
  const set = (rowId: string, change: Partial<Row>) =>
    setRows(all.map((row) => (row.id === rowId ? { ...row, ...change } : row)));
  const worked = new Set(all.flatMap((row) => row.days));
  const idle = WEEKDAY_KEYS.filter((day) => !worked.has(day));
  const lines = all.map(lineOf);
  const daysOff = idle.flatMap((day) => {
    const reason = reasons[day];
    return reason ? [{ weekday: day, reason }] : [];
  });

  async function submit(event: FormEvent) {
    event.preventDefault();
    const wrong = hoursProblem(lines, daysOff);
    setProblem(wrong);
    if (wrong) return;
    try {
      await save.mutateAsync({ account, lines, daysOff, from });
      onSaved();
    } catch (error) {
      setProblem(rosterRefusal(error).message);
    }
  }

  return (
    <DockPanel
      title={`Change ${name}'s usual hours`}
      line={
        loaded?.lines.length
          ? `Now ${loaded.lines.map((l) => `${daysWords(l.days)}, ${clockWords(l)}`).join("; ")}`
          : undefined
      }
      size="wide"
      onClose={onClose}
      footer={
        <div className="flex flex-wrap gap-2">
          <Button type="submit" form={`${id}-form`} disabled={save.isPending}>
            Save
          </Button>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
        </div>
      }
    >
      {usual.isPending ? <p aria-busy="true">Loading…</p> : null}
      {usual.error ? <FieldError>{rosterRefusal(usual.error).message}</FieldError> : null}
      <form id={`${id}-form`} className="grid gap-4" onSubmit={submit} noValidate>
        {all.map((row, i) => (
          <fieldset key={row.id} className="grid gap-3">
            <legend className="sr-only">{i === 0 ? "Hours" : "Other hours"}</legend>
            <Field className="gap-1">
              <FieldLabel htmlFor={`${id}-days-${row.id}`}>Days</FieldLabel>
              <WeekdayButtons
                id={`${id}-days-${row.id}`}
                label="Days"
                value={row.days}
                onChange={(days) => set(row.id, { days: asDays(days) })}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field className="gap-1">
                <FieldLabel htmlFor={`${id}-starts-${row.id}`}>Starts</FieldLabel>
                <Input
                  id={`${id}-starts-${row.id}`}
                  type="time"
                  value={row.starts}
                  onChange={(e) => set(row.id, { starts: e.target.value })}
                />
              </Field>
              <Field className="gap-1">
                <FieldLabel htmlFor={`${id}-finishes-${row.id}`}>Finishes</FieldLabel>
                <Input
                  id={`${id}-finishes-${row.id}`}
                  type="time"
                  value={row.finishes}
                  onChange={(e) => set(row.id, { finishes: e.target.value })}
                />
              </Field>
            </div>
            <Field className="gap-1">
              <FieldLabel htmlFor={`${id}-break-${row.id}`}>
                Unpaid break <FieldNeed need="optional" />
              </FieldLabel>
              <Input
                id={`${id}-break-${row.id}`}
                type="number"
                inputMode="numeric"
                min={0}
                max={600}
                value={row.breakMinutes}
                onChange={(e) => set(row.id, { breakMinutes: e.target.value })}
              />
              <FieldDescription>Minutes</FieldDescription>
            </Field>
            {all.length > 1 ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="justify-self-start"
                onClick={() => setRows(all.filter((r) => r.id !== row.id))}
              >
                Remove these hours
              </Button>
            ) : null}
          </fieldset>
        ))}
        <Button
          type="button"
          variant="outline"
          className="justify-self-start"
          onClick={() =>
            setRows([
              ...all,
              { id: `new-${all.length}`, days: [], starts: "", finishes: "", breakMinutes: "" },
            ])
          }
        >
          Add other hours
        </Button>
        <p className="text-sm text-muted-foreground">
          {hoursWords(paidMinutesAWeek(lines.filter((line) => line.length > 0)))} paid a week
        </p>
        <Field className="gap-1">
          <FieldLabel htmlFor={`${id}-from`}>From</FieldLabel>
          <Input
            id={`${id}-from`}
            type="date"
            min={today}
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </Field>
        {idle.length ? (
          <fieldset className="grid gap-2">
            <legend className="text-sm font-medium">Days not worked</legend>
            {idle.map((day) => (
              <Field key={day} className="gap-1">
                <FieldLabel htmlFor={`${id}-why-${day}`}>
                  {weekdayName(day)} <FieldNeed need="optional" />
                </FieldLabel>
                <Select
                  value={reasons[day] ?? ""}
                  onValueChange={(value: string) =>
                    setReasons({
                      ...reasons,
                      [day]: DAY_OFF_REASONS.find((r) => r.value === value)?.value,
                    })
                  }
                  none="No reason"
                >
                  <SelectTrigger id={`${id}-why-${day}`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DAY_OFF_REASONS.map((reason) => (
                      <SelectItem key={reason.value} value={reason.value}>
                        {reason.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            ))}
          </fieldset>
        ) : null}
        {problem ? <FieldError>{problem}</FieldError> : null}
      </form>
    </DockPanel>
  );
}

export function AddException({
  rostering,
  people,
  account: given,
  week,
  zone,
  today,
  onClose,
  onAdded,
}: {
  rostering: Pick<RosteringHooks, "useAddException">;
  people: { account: string; name: string }[];
  /** Who it is for, when the form was opened from a person; null to choose. */
  account: string | null;
  /** The week on screen, to say what the person usually does on the day chosen. */
  week: readonly HoursPerson[];
  zone: string;
  today: string;
  onClose: () => void;
  onAdded: (undo: Undo) => void;
}) {
  const add = rostering.useAddException();
  const id = useId();
  const [account, setAccount] = useState(given ?? "");
  const [date, setDate] = useState(today);
  // Until typed in, the times and the break are the person's own: that weekday's usual hours,
  // else the first of their usual hours.
  const [typed, setTyped] = useState<{ starts?: string; finishes?: string; break?: string }>({});
  const [missing, setMissing] = useState<{ who?: string; day?: string; time?: string }>({});
  const [refusal, setRefusal] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const name = people.find((p) => p.account === account)?.name ?? "";
  const first = name.split(" ")[0] ?? name;
  const weekday = date ? weekdayOf(date) : null;
  const person = week.find((p) => p.account === account);
  const usual = person?.days.find((d) => d.weekday === weekday);
  const like = usual?.usual ??
    person?.lines[0] ?? { starts: "07:00", length: 510, breakMinutes: 0 };
  const starts = typed.starts ?? like.starts;
  const finishes = typed.finishes ?? finishOf(like.starts, like.length);
  const breakMinutes = typed.break ?? (like.breakMinutes ? String(like.breakMinutes) : "");
  const setStarts = (value: string) => setTyped({ ...typed, starts: value });
  const setFinishes = (value: string) => setTyped({ ...typed, finishes: value });
  const setBreakMinutes = (value: string) => setTyped({ ...typed, break: value });

  async function send(anyway: boolean) {
    const need = {
      ...(account ? {} : { who: "Choose who it is for" }),
      ...(date ? {} : { day: "Choose the day" }),
      ...(starts && finishes ? {} : { time: "Enter when it starts and finishes" }),
    };
    setMissing(need);
    setRefusal(null);
    if (Object.keys(need).length) return;
    const length = lengthBetween(starts, finishes);
    const startsAt = momentAt(date, hourOf(starts), minuteOf(starts), zone);
    const endsAt = new Date(Date.parse(startsAt) + length * 60_000).toISOString();
    try {
      const made = await add.mutateAsync({
        account,
        date,
        startsAt,
        endsAt,
        breakMinutes: Number(breakMinutes) || 0,
        ...(anyway ? { anyway: true } : {}),
      });
      onAdded({
        ...made,
        said: `${first}'s ${formatDay(date, { weekday: "long", year: false })} is ${clockWords({ starts, length })}, that day only.`,
      });
    } catch (error) {
      const said = rosterRefusal(error);
      const details = hostDetails(error);
      const why = DAY_OFF_REASONS.find((r) => r.value === details?.reason)?.value;
      if (details?.rule === "usually_off" && why && weekday) {
        setWarning(usuallyOffWords(first, weekday, why));
      } else setRefusal(said.message);
    }
  }

  return (
    <DockPanel
      title="Add an exception"
      line="Other hours for one day"
      size="wide"
      onClose={onClose}
      footer={
        <div className="flex flex-wrap gap-2">
          {warning ? (
            <Button type="button" disabled={add.isPending} onClick={() => void send(true)}>
              Add anyway
            </Button>
          ) : (
            <Button type="submit" form={`${id}-form`} disabled={add.isPending}>
              Add an exception
            </Button>
          )}
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
        </div>
      }
    >
      <form
        id={`${id}-form`}
        className="grid gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void send(false);
        }}
      >
        <Field className="gap-1">
          <FieldLabel htmlFor={`${id}-who`}>Who</FieldLabel>
          <Select
            value={account}
            onValueChange={(value: string) => {
              setAccount(value);
              setWarning(null);
            }}
          >
            <SelectTrigger id={`${id}-who`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {people.map((p) => (
                <SelectItem key={p.account} value={p.account}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {missing.who ? <FieldError>{missing.who}</FieldError> : null}
        </Field>
        <Field className="gap-1">
          <FieldLabel htmlFor={`${id}-day`}>Day</FieldLabel>
          <Input
            id={`${id}-day`}
            type="date"
            min={today}
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              setWarning(null);
            }}
          />
          {missing.day ? <FieldError>{missing.day}</FieldError> : null}
          {name && weekday && usual ? (
            <FieldDescription>
              {usual.usual
                ? `${first} usually works ${clockWords(usual.usual)} on ${weekdayName(weekday)}s.`
                : `${first} does not usually work ${weekdayName(weekday)}s.`}
            </FieldDescription>
          ) : null}
        </Field>
        {warning ? (
          <Alert variant="warning">
            <AlertDescription>{warning}</AlertDescription>
          </Alert>
        ) : null}
        <div className="grid grid-cols-2 gap-3">
          <Field className="gap-1">
            <FieldLabel htmlFor={`${id}-starts`}>Starts</FieldLabel>
            <Input
              id={`${id}-starts`}
              type="time"
              value={starts}
              onChange={(e) => setStarts(e.target.value)}
            />
          </Field>
          <Field className="gap-1">
            <FieldLabel htmlFor={`${id}-finishes`}>Finishes</FieldLabel>
            <Input
              id={`${id}-finishes`}
              type="time"
              value={finishes}
              onChange={(e) => setFinishes(e.target.value)}
            />
          </Field>
        </div>
        {missing.time ? <FieldError>{missing.time}</FieldError> : null}
        <Field className="gap-1">
          <FieldLabel htmlFor={`${id}-break`}>
            Unpaid break <FieldNeed need="optional" />
          </FieldLabel>
          <Input
            id={`${id}-break`}
            type="number"
            inputMode="numeric"
            min={0}
            max={600}
            value={breakMinutes}
            onChange={(e) => setBreakMinutes(e.target.value)}
          />
          <FieldDescription>Minutes</FieldDescription>
        </Field>
        {refusal ? <FieldError>{refusal}</FieldError> : null}
      </form>
    </DockPanel>
  );
}
