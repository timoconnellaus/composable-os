// Hours (stage 104 step 8, ADR 1389), for someone who rosters: the week of everyone's hours, each
// person's line saying what they usually work, and the days that differ marked "this week only".
// A person's name opens their usual hours beside the page; from there, or from the button above,
// the usual hours are changed from a date and one day is given other hours (forms.tsx).
//
// For a business whose people work the same hours every week: there is nothing to fill, offer or
// take here. Which hours apply, which day differs and what a week adds up to are the tools'
// answers (`hoursWeek`); this screen only says them.
import { addDays, formatClockRange, formatDay, plural, weekOf } from "@composable-os/client";
import {
  clockWords,
  daysWords,
  type HoursDay,
  type HoursPerson,
  hoursWords,
  notWorkedWords,
  type RosteringHooks,
  reasonLabel,
  rosterRefusal,
  usualWords,
  WEEKDAY_KEYS,
  weekdayName,
} from "@composable-os/pack-rostering/client";
import { useId, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { ItemButton } from "../ui-item/item.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { DockPanel } from "../ui-side-dock/side-dock.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui-table/table.tsx";
import { AddException, ChangeUsualHours, type Undo } from "./forms.tsx";

type Hooks = Pick<
  RosteringHooks,
  | "useMe"
  | "useHoursWeek"
  | "usePeople"
  | "useUsualHours"
  | "useSetUsualHours"
  | "useAddException"
  | "useUndoException"
>;

type Open =
  | { panel: "person"; account: string }
  | { panel: "change"; account: string }
  | { panel: "exception"; account: string | null };

/** What one day of one person's week says: their hours, or why there are none. */
function DayCell({ day, zone }: { day: HoursDay; zone: string }) {
  if (!day.hours.length) {
    return <p className="text-sm text-muted-foreground">{notWorkedWords(day.off)}</p>;
  }
  return (
    <ul className="grid gap-1">
      {day.hours.map((span) => (
        <li key={span.startsAt} className="text-sm">
          <span className="block">{formatClockRange(span.startsAt, span.endsAt, zone)}</span>
          <span className="block text-muted-foreground">
            {[hoursWords(span.paidMinutes), span.asUsual ? null : "this week only"]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function Hours({ rostering }: { rostering: Hooks }) {
  const me = rostering.useMe();
  const rosters = me.data?.rosters === true;
  const [picked, setPicked] = useState<string | null>(null);
  const [open, setOpen] = useState<Open | null>(null);
  const [undo, setUndo] = useState<Undo | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const first = weekOf(picked ?? me.data?.today ?? "1970-01-05");
  const week = rostering.useHoursWeek(first, rosters);
  const everyone = rostering.usePeople(rosters);
  const takeBack = rostering.useUndoException();
  const headingId = useId();

  if (me.isPending) return <PageSkeleton shape="table" label="hours" />;
  if (me.error || !me.data) return <FieldError>{rosterRefusal(me.error).message}</FieldError>;
  if (!rosters) {
    return (
      <p role="status" data-refusal="rostering">
        Hours are for whoever rosters. Your own shifts are on My shifts.
      </p>
    );
  }
  const zone = week.data?.zone ?? me.data.zone;
  const today = me.data.today;
  const people = week.data?.people ?? [];
  // Monday to Friday, and the weekend only when somebody works it.
  const dates = (week.data?.dates ?? []).filter(
    (_, i) => i < 5 || people.some((p) => (p.days[i]?.hours.length ?? 0) > 0),
  );
  const names = everyone.data?.people ?? [];
  const nameOf = (account: string) =>
    people.find((p) => p.account === account)?.name ??
    names.find((p) => p.account === account)?.name ??
    "This person";
  const person = open && open.account ? people.find((p) => p.account === open.account) : undefined;
  const changed = () => void week.refetch?.();

  async function undoIt() {
    if (!undo) return;
    setRefusal(null);
    try {
      await takeBack.mutateAsync({ account: undo.account, date: undo.date, was: undo.was });
      setUndo(null);
      changed();
    } catch (error) {
      setRefusal(rosterRefusal(error).message);
    }
  }

  return (
    <section className="grid gap-4" aria-labelledby={headingId}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={headingId} className="text-lg font-medium">
          Week of {formatDay(first, { weekday: "long", month: "long", year: false })}
        </h2>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setPicked(addDays(first, -7))}>
            Previous week
          </Button>
          <Button variant="outline" onClick={() => setPicked(addDays(first, 7))}>
            Next week
          </Button>
          <Button onClick={() => setOpen({ panel: "exception", account: null })}>
            Add an exception
          </Button>
        </div>
      </div>
      {week.isPending ? <PageSkeleton shape="table" label="the week" /> : null}
      {week.error ? <FieldError>{rosterRefusal(week.error).message}</FieldError> : null}
      {refusal ? <FieldError>{refusal}</FieldError> : null}
      {undo ? (
        <p role="status" className="flex flex-wrap items-center gap-3 text-sm">
          <span>{undo.said}</span>
          <Button variant="outline" size="sm" disabled={takeBack.isPending} onClick={undoIt}>
            Undo
          </Button>
        </p>
      ) : null}
      {week.data && people.length === 0 ? (
        <div className="grid justify-items-start gap-2">
          <p className="text-sm text-muted-foreground">Nobody has usual hours yet.</p>
          <ul className="grid gap-1">
            {names.map((p) => (
              <li key={p.account}>
                <Button
                  variant="outline"
                  onClick={() => setOpen({ panel: "change", account: p.account })}
                >
                  Set {p.name}'s usual hours
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {people.length > 0 ? (
        <div>
          <Table className="min-w-[48rem]">
            <TableHeader>
              <TableRow>
                <TableHead scope="col" className="w-64 font-normal text-muted-foreground">
                  {plural(people.length, "person", "people")}
                </TableHead>
                {dates.map((date) => {
                  const i = week.data?.dates.indexOf(date) ?? 0;
                  const working = people.filter((p) => (p.days[i]?.hours.length ?? 0) > 0);
                  const minutes = working.reduce(
                    (sum, p) =>
                      sum + (p.days[i]?.hours ?? []).reduce((s, x) => s + x.paidMinutes, 0),
                    0,
                  );
                  return (
                    <TableHead key={date} scope="col" className="h-auto py-2 align-top">
                      <span className="block">
                        {formatDay(date, { weekday: "short", year: false })}
                        {date === today ? " (today)" : ""}
                      </span>
                      <span className="block font-normal text-muted-foreground">
                        {plural(working.length, "person", "people")}, {hoursWords(minutes)}
                      </span>
                    </TableHead>
                  );
                })}
              </TableRow>
            </TableHeader>
            <TableBody>
              {people.map((p) => (
                <TableRow key={p.account}>
                  <TableHead
                    scope="row"
                    className="h-auto py-2 align-top font-normal whitespace-normal"
                  >
                    <ItemButton
                      className="block p-2 text-left"
                      aria-label={`${p.name ?? "This person"}'s usual hours`}
                      onClick={() => setOpen({ panel: "person", account: p.account })}
                    >
                      <span className="block font-medium">{p.name ?? "This person"}</span>
                      <span className="block text-xs text-muted-foreground">
                        {usualWords(
                          p.lines,
                          p.days.flatMap((d) =>
                            d.off ? [{ weekday: d.weekday, reason: d.off }] : [],
                          ),
                        )}{" "}
                        · {hoursWords(p.weekMinutes)} this week
                      </span>
                    </ItemButton>
                  </TableHead>
                  {dates.map((date) => {
                    const day = p.days.find((d) => d.date === date);
                    return (
                      <TableCell key={date} className="align-top">
                        {day ? <DayCell day={day} zone={zone} /> : null}
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : null}
      {week.data && people.length > 0 ? (
        <ul className="flex flex-wrap gap-2">
          {names
            .filter((n) => !people.some((p) => p.account === n.account))
            .map((p) => (
              <li key={p.account}>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setOpen({ panel: "change", account: p.account })}
                >
                  Set {p.name}'s usual hours
                </Button>
              </li>
            ))}
        </ul>
      ) : null}

      {open?.panel === "person" && person ? (
        <UsualPanel
          person={person}
          zone={zone}
          onClose={() => setOpen(null)}
          onChange={() => setOpen({ panel: "change", account: person.account })}
          onException={() => setOpen({ panel: "exception", account: person.account })}
        />
      ) : null}
      {open?.panel === "change" ? (
        <ChangeUsualHours
          rostering={rostering}
          account={open.account}
          name={nameOf(open.account)}
          today={today}
          onClose={() => setOpen(null)}
          onSaved={() => {
            setOpen(null);
            changed();
          }}
        />
      ) : null}
      {open?.panel === "exception" ? (
        <AddException
          rostering={rostering}
          people={names}
          account={open.account}
          week={people}
          zone={zone}
          today={today}
          onClose={() => setOpen(null)}
          onAdded={(added) => {
            setOpen(null);
            setUndo(added);
            changed();
          }}
        />
      ) : null}
    </section>
  );
}

/** One person's usual hours, beside the week. */
function UsualPanel({
  person,
  zone,
  onClose,
  onChange,
  onException,
}: {
  person: HoursPerson;
  zone: string;
  onClose: () => void;
  onChange: () => void;
  onException: () => void;
}) {
  const worked = new Set(person.lines.flatMap((line) => line.days));
  const idle = WEEKDAY_KEYS.filter((day) => !worked.has(day));
  const reasons = new Map(person.days.flatMap((d) => (d.off ? [[d.weekday, d.off] as const] : [])));
  const plain = idle.filter((day) => !reasons.has(day));
  const breaks = [...new Set(person.lines.map((line) => line.breakMinutes))];
  const exceptions = person.days.flatMap((day) =>
    day.hours.filter((span) => !span.asUsual).map((span) => ({ day, span })),
  );
  return (
    <DockPanel
      title={`${person.name ?? "This person"}'s usual hours`}
      onClose={onClose}
      footer={
        <div className="flex flex-wrap gap-2">
          <Button onClick={onChange}>Change usual hours</Button>
          <Button variant="outline" onClick={onException}>
            Add an exception
          </Button>
        </div>
      }
    >
      <dl className="grid gap-3 text-sm">
        {person.lines.map((line) => (
          <div key={line.id}>
            <dt className="font-medium">{daysWords(line.days, true)}</dt>
            <dd className="text-muted-foreground">{clockWords(line)}</dd>
          </div>
        ))}
        {plain.length ? (
          <div>
            <dt className="font-medium">{daysWords(plain, true)}</dt>
            <dd className="text-muted-foreground">Not working</dd>
          </div>
        ) : null}
        {[...reasons].map(([day, reason]) => (
          <div key={day}>
            <dt className="font-medium">{weekdayName(day)}</dt>
            <dd className="text-muted-foreground">Not working · {reasonLabel(reason)}</dd>
          </div>
        ))}
        <div>
          <dt className="font-medium">Break</dt>
          <dd className="text-muted-foreground">
            {breaks.length === 1 && breaks[0]
              ? `${plural(breaks[0], "minute")}, not paid`
              : breaks.length > 1
                ? "Not the same every day, not paid"
                : "None"}
          </dd>
        </div>
        <div>
          <dt className="font-medium">Paid hours</dt>
          <dd className="text-muted-foreground">{hoursWords(person.usualMinutes)} a week</dd>
        </div>
        <div>
          <dt className="font-medium">Exceptions this week</dt>
          {exceptions.length ? (
            exceptions.map(({ day, span }) => (
              <dd key={span.startsAt} className="text-muted-foreground">
                {formatDay(day.date, { weekday: "short", year: false })},{" "}
                {formatClockRange(span.startsAt, span.endsAt, zone)}, {hoursWords(span.paidMinutes)}
              </dd>
            ))
          ) : (
            <dd className="text-muted-foreground">None</dd>
          )}
        </div>
      </dl>
    </DockPanel>
  );
}
