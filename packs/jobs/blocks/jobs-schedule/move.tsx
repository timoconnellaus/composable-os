// The office moves a visit, and its whole crew, to another time (stage 104, ADR 1780).
//
// Agreed mock-up: .kim/mockups/trade/move-a-visit/times-that-work.html (the owner, 2026-12-24).
// Written by hand from the shared parts (ADR 1770); it took over from a view generated from a
// frame, which offered the same hour on the next three days without asking who was free.
//
// Every rule here is the host's. `moveTimes` says which times work for the whole crew on a day,
// what else they have on, and what a time the office chooses itself goes against. A time that
// would put someone in two places can't be used: there is no going past it, here or in the host.
// Anything less (someone away or outside their hours, a short drive between sites) is shown, and
// the visit moves only once "Move anyway" is ticked. The page that opened the sheet says what
// moved, with its undo.
//
// A visit booked for a whole day moves by its day and keeps its hours: the sheet offers days
// only, and the host judges each (someone away is shown, with the same tick).

import {
  dateIn,
  formatClock,
  formatClockRange,
  formatDay,
  formatMinutes,
  momentAt,
  todayIn,
} from "@composable-os/client";
import { type JobsHooks, workingDaysFrom } from "@composable-os/pack-jobs/client";
import { useId, useRef, useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "../ui-alert/alert.tsx";
import { Button } from "../ui-button/button.tsx";
import { Checkbox } from "../ui-checkbox/checkbox.tsx";
import { Field, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { ItemSheet } from "../ui-item-sheet/item-sheet.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";
import { ToldCard } from "../ui-told-card/told-card.tsx";

type Jobs = Pick<JobsHooks, "useMoveVisit" | "useMoveTimes">;
type Times = NonNullable<ReturnType<JobsHooks["useMoveTimes"]>["data"]>;
type Other = Times["others"][number];

/** The visit being moved, as the page that opened the sheet holds it. */
export interface MovingVisit {
  id: string;
  title: string;
  place: string | null;
  startsAt: string;
  endsAt: string;
  zone: string;
  /** The arrival window the customer was told, which a move clears and Undo puts back. */
  arrivalWindow?: string | null;
}

/** What was moved, for the page's note with its undo. */
export interface Moved {
  visitId: string;
  startsAt: string;
  endsAt: string;
  zone: string;
  /** Moves the visit back. */
  undo: () => Promise<unknown>;
}

/** How many working days the sheet offers, from the visit's own day. */
const DAYS = 5;
/** The times the office can choose itself: 5 am to 8 pm, every half hour. */
const OWN = { first: 5 * 60, last: 20 * 60, step: 30 };

function refusalOf(error: unknown): string {
  const e = error as { message?: unknown } | null;
  return typeof e?.message === "string" && e.message ? e.message : "That did not work. Try again.";
}

/** The host's rule behind a refusal: its own, or the one a pack tool's refusal carries inside. */
function ruleOf(error: unknown): string | null {
  const details = (error as { details?: { rule?: unknown; details?: { rule?: unknown } } } | null)
    ?.details;
  const rule = details?.rule ?? details?.details?.rule;
  return typeof rule === "string" ? rule : null;
}

/** "Sam", "Sam and Dale", "Sam, Dale and Kit". */
export function listed(names: readonly string[]): string {
  if (names.length < 2) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

/** What a time the office chose goes against, in the words the sheet shows. */
export function standing(
  checked: NonNullable<Times["checked"]>,
  about: { day: string; zone: string; gapMinutes: number; name: (staffId: string) => string },
): { clash: string[]; warnings: string[] } {
  const span = (o: { starts: string; ends: string }) =>
    formatClockRange(o.starts, o.ends, about.zone);
  const where = (o: Other) => (o.suburb ? ` in ${o.suburb}` : "");
  const who = (o: Other) => listed(o.staff.map(about.name));
  const clash = checked.clash.map((o) => {
    const has = o.staff.length > 1 ? "have" : "has";
    return o.visitId
      ? `${who(o)} ${has} another visit then: ${span(o)}${where(o)}.`
      : `${who(o)} ${has} a shift then: ${span(o)}.`;
  });
  const warnings: string[] = [];
  for (const n of checked.notWorking ?? []) {
    warnings.push(
      n.reason === "away"
        ? `${about.name(n.staffId)} is away on ${about.day}.`
        : `${span(checked)} is outside ${about.name(n.staffId)}'s usual hours.`,
    );
  }
  if (!checked.working && !checked.notWorking?.length) {
    warnings.push("Someone on the visit isn't working then.");
  }
  for (const o of checked.near) {
    warnings.push(
      `Less than ${about.gapMinutes} minutes from ${who(o)}'s ${span(o)} ${o.visitId ? "visit" : "shift"}${where(o)}.`,
    );
  }
  return { clash, warnings };
}

export function MoveVisit({
  jobs,
  visit,
  open,
  onOpenChange,
  onMoved,
}: {
  jobs: Jobs;
  visit: MovingVisit | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The visit moved: the page says so, with its undo. */
  onMoved?: (moved: Moved) => void;
}) {
  if (!open || !visit) return null;
  // A sheet opened for another visit starts again.
  return (
    <MoveSheet
      key={visit.id}
      jobs={jobs}
      visit={visit}
      onOpenChange={onOpenChange}
      onMoved={onMoved}
    />
  );
}

function MoveSheet({
  jobs,
  visit,
  onOpenChange,
  onMoved,
}: {
  jobs: Jobs;
  visit: MovingVisit;
  onOpenChange: (open: boolean) => void;
  onMoved?: ((moved: Moved) => void) | undefined;
}) {
  const ids = useId();
  const move = jobs.useMoveVisit();
  const today = todayIn(visit.zone);
  const booked = dateIn(visit.startsAt, visit.zone);
  const base = booked.localeCompare(today) < 0 ? today : booked;
  const [day, setDay] = useState(base);
  // Days shown beside the five working days: the first, when it is a weekend, and any gone to.
  const [extra, setExtra] = useState<string[]>([base]);
  const [reason, setReason] = useState("");
  // A time that works, pressed; or a time of the office's own, chosen from the list.
  const [pick, setPick] = useState<string | null>(null);
  const [own, setOwn] = useState(false);
  const [ownAt, setOwnAt] = useState<string | null>(null);
  const [anyway, setAnyway] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const times = jobs.useMoveTimes(visit.id, day);
  const judged = jobs.useMoveTimes(own && ownAt ? visit.id : null, day, ownAt);
  const data = times.data;
  const zone = data?.zone ?? visit.zone;
  // A whole day keeps its hours: the host judges them on the day chosen.
  const wholeDay = useRef(false);
  if (data) wholeDay.current = data.wholeDay === true;
  else if (judged.data?.wholeDay) wholeDay.current = true;
  const whole = wholeDay.current;
  const checked = whole
    ? (data?.checked ?? judged.data?.checked ?? null)
    : own &&
        ownAt &&
        judged.data?.checked &&
        Date.parse(judged.data.checked.starts) === Date.parse(ownAt)
      ? judged.data.checked
      : null;
  // The host does not judge times for this person (they neither roster nor are on the visit):
  // said plainly, and moved only with the tick. Any other failure sends nothing.
  const notTold = ruleOf(judged.error) === "move_times_reader";
  const failed = Boolean(judged.error) && !notTold;
  // A time of the office's own the host answered for, but could not judge.
  const unjudged = !whole && own && ownAt !== null && !checked && (Boolean(judged.data) || notTold);

  const crew = data?.crew ?? [];
  const name = (staffId: string) =>
    crew.find((c) => c.staffId === staffId)?.name ?? "Someone on the visit";
  const firsts = (staff: readonly string[]) => listed(staff.map((s) => firstName(name(s))));
  const everyone = firsts(crew.map((c) => c.staffId));
  const long = (date: string) => formatDay(date, { weekday: "long", month: "long", year: false });
  const short = (date: string) => formatDay(date, { weekday: "short", year: false });
  const offered = workingDaysFrom(base, DAYS, zone).map((d) => d.date);
  const days = [...new Set([...offered, ...extra, day])].sort();

  const stands = checked
    ? standing(checked, {
        day: long(day),
        zone,
        gapMinutes: data?.travelGapMinutes ?? 30,
        name,
      })
    : {
        clash: [],
        warnings: unjudged ? ["This time couldn't be checked for everyone on the visit."] : [],
      };

  const chooseDay = (date: string) => {
    setDay(date);
    setPick(null);
    setOwnAt(null);
    setAnyway(false);
    setMessage(null);
  };

  const goTo = (next: string | null) => {
    if (!next) return;
    setExtra((had) => (had.includes(next) ? had : [...had, next]));
    chooseDay(next);
  };

  const ownTimes: string[] = [];
  for (let m = OWN.first; m <= OWN.last; m += OWN.step) {
    const at = momentAt(day, Math.floor(m / 60), m % 60, zone);
    if (Date.parse(at) > Date.now() && Date.parse(at) !== Date.parse(visit.startsAt)) {
      ownTimes.push(at);
    }
  }

  const away = (data?.notWorking ?? []).map((n) =>
    n.reason === "away" ? `${name(n.staffId)} is away` : `${name(n.staffId)} isn't working`,
  );

  const submit = async () => {
    setMessage(null);
    if (whole) {
      if (times.isPending) return setMessage("Still checking that day. Try again in a moment.");
      if (!checked) return setMessage("Choose another day");
      if (stands.clash.length) return setMessage("Choose a day when everyone is free");
      if (stands.warnings.length && !anyway) {
        return setMessage("Tick Move anyway, or choose another day");
      }
    }
    // A time offered earlier that the host no longer offers is not sent.
    const offeredStill = pick !== null && (data?.times ?? []).some((t) => t.starts === pick);
    const starts = whole ? (checked?.starts ?? null) : own ? ownAt : offeredStill ? pick : null;
    if (!starts) return setMessage("Choose a time");
    if (!whole && own) {
      // The host has not said what the chosen time goes against: nothing is sent unjudged.
      // The failure is already shown under the time.
      if (failed) return;
      if (!judged.data && !notTold) {
        return setMessage("Still checking that time. Try again in a moment.");
      }
      if (stands.clash.length) return setMessage("Choose a time when everyone is free");
      if (stands.warnings.length && !anyway) {
        return setMessage("Tick Move anyway, or choose another time");
      }
    }
    const length = Date.parse(visit.endsAt) - Date.parse(visit.startsAt);
    const ends = new Date(Date.parse(starts) + length).toISOString();
    // Moved anyway only past what was shown and ticked.
    const past = (whole || own) && anyway && stands.warnings.length > 0;
    try {
      await move.mutateAsync({
        visitId: visit.id,
        starts,
        ends,
        zone,
        ...(reason.trim() ? { reason: reason.trim() } : {}),
        ...(past ? {} : { onlyIfClear: true }),
      });
    } catch (error) {
      // What the host refused is asked again, so the sheet shows why and the tick starts clear.
      setMessage(refusalOf(error));
      setAnyway(false);
      void times.refetch?.();
      void judged.refetch?.();
      return;
    }
    onOpenChange(false);
    onMoved?.({
      visitId: visit.id,
      startsAt: starts,
      endsAt: ends,
      zone,
      undo: () =>
        move.mutateAsync({
          visitId: visit.id,
          starts: visit.startsAt,
          ends: visit.endsAt,
          zone: visit.zone,
          ...(visit.arrivalWindow ? { arrivalWindow: visit.arrivalWindow } : {}),
        }),
    });
  };

  const warned =
    stands.clash.length > 0 ? (
      <Alert variant="warning">
        <AlertTitle className="line-clamp-none">
          {`${stands.clash.join(" ")} ${whole ? "This day" : "This time"} can't be used.`}
        </AlertTitle>
      </Alert>
    ) : stands.warnings.length > 0 ? (
      <>
        <Alert variant="warning">
          <AlertTitle className="line-clamp-none">Check before you move it:</AlertTitle>
          <AlertDescription className="text-warning-foreground">
            <ul className="ml-4 list-disc">
              {stands.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
        <Field orientation="horizontal">
          <Checkbox
            id={`${ids}-anyway`}
            checked={anyway}
            onCheckedChange={(on) => {
              setAnyway(on === true);
              setMessage(null);
            }}
          />
          <FieldLabel htmlFor={`${ids}-anyway`}>Move anyway</FieldLabel>
        </Field>
      </>
    ) : null;

  const client = data?.client ?? null;
  const about = [
    data?.title ?? visit.title,
    client?.name,
    data ? formatMinutes(data.minutes) : "",
    `booked ${short(booked)}, ${formatClock(visit.startsAt, visit.zone)}`,
    everyone,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <ItemSheet
      open
      onOpenChange={onOpenChange}
      title={visit.place ? `Move the visit at ${visit.place}` : "Move the visit"}
      description={about}
      footer={
        <>
          <Button onClick={() => void submit()} aria-busy={move.isPending}>
            Move visit
          </Button>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
        </>
      }
    >
      <Field need="optional">
        <FieldLabel htmlFor={`${ids}-reason`}>Reason</FieldLabel>
        <Input
          id={`${ids}-reason`}
          value={reason}
          maxLength={200}
          onChange={(event) => setReason(event.target.value)}
        />
      </Field>

      <section className="flex flex-col gap-2" aria-labelledby={`${ids}-day`}>
        <h3 id={`${ids}-day`} className="text-sm font-semibold text-foreground">
          Day
        </h3>
        <ToggleGroup
          type="single"
          variant="outline"
          spacing={2}
          className="w-full flex-wrap"
          aria-labelledby={`${ids}-day`}
          value={day}
          onValueChange={(value) => value && chooseDay(value)}
        >
          {days.map((date) => (
            <ToggleGroupItem key={date} value={date}>
              {short(date)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </section>

      <section className="flex flex-col gap-2" aria-labelledby={`${ids}-others`}>
        <h3 id={`${ids}-others`} className="text-sm font-semibold text-foreground">
          {everyone ? `${everyone} on ${long(day)}` : long(day)}
        </h3>
        {data && data.others.length > 0 ? (
          <ul className="divide-y divide-border rounded-md border border-border bg-card">
            {data.others.map((o) => (
              <li
                key={`${o.starts}:${o.visitId ?? o.staff.join()}`}
                className="flex justify-between gap-3 px-3 py-2 text-sm"
              >
                <span className="font-semibold text-foreground">
                  {formatClockRange(o.starts, o.ends, zone)}
                </span>
                <span className="text-right text-foreground">
                  {[firsts(o.staff), o.suburb ?? o.address].filter(Boolean).join(" · ")}
                </span>
              </li>
            ))}
          </ul>
        ) : data ? (
          <p className="text-sm text-muted-foreground">No other visits.</p>
        ) : null}
      </section>

      <section
        className="flex flex-col gap-2"
        aria-labelledby={`${ids}-times`}
        aria-busy={times.isPending}
      >
        <h3 id={`${ids}-times`} className="text-sm font-semibold text-foreground">
          {whole ? "All day" : "Times that work"}
        </h3>
        {times.error ? (
          <FieldError>{refusalOf(times.error)}</FieldError>
        ) : whole ? (
          <>
            <p className="text-sm text-foreground">
              {formatClockRange(visit.startsAt, visit.endsAt, visit.zone)}
            </p>
            {data?.next && data.times.length === 0 && (
              <Button variant="outline" className="self-start" onClick={() => goTo(data.next)}>
                {`Go to ${long(data.next as string)}`}
              </Button>
            )}
          </>
        ) : data && data.times.length > 0 ? (
          <ToggleGroup
            type="single"
            variant="outline"
            spacing={2}
            className="w-full flex-wrap"
            aria-labelledby={`${ids}-times`}
            value={own ? "" : (pick ?? "")}
            onValueChange={(value) => {
              setPick(value || null);
              setOwn(false);
              setMessage(null);
            }}
          >
            {data.times.map((t) => (
              <ToggleGroupItem key={t.starts} value={t.starts}>
                {formatClock(t.starts, zone)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        ) : data ? (
          <>
            <Alert variant="warning" role="status">
              <AlertTitle className="line-clamp-none">
                {`No time works on ${long(day)}${away.length ? `: ${away.join(", ")}` : ""}.`}
              </AlertTitle>
            </Alert>
            {data.next && (
              <Button variant="outline" className="self-start" onClick={() => goTo(data.next)}>
                {`Go to ${long(data.next)}`}
              </Button>
            )}
          </>
        ) : null}

        {whole ? (
          warned
        ) : own ? (
          <>
            <Field>
              <FieldLabel htmlFor={`${ids}-own`}>Another time</FieldLabel>
              <Select
                value={ownAt ?? ""}
                onValueChange={(value) => {
                  setOwnAt(value || null);
                  setAnyway(false);
                  setMessage(null);
                }}
              >
                <SelectTrigger id={`${ids}-own`} className="w-full">
                  <SelectValue placeholder="Choose a time" />
                </SelectTrigger>
                <SelectContent>
                  {ownTimes.map((at) => (
                    <SelectItem key={at} value={at}>
                      {formatClock(at, zone)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            {failed ? <FieldError>{refusalOf(judged.error)}</FieldError> : warned}
            {ownTimes.length === 0 && (
              <p className="text-sm text-muted-foreground">{`No times are left on ${long(day)}.`}</p>
            )}
          </>
        ) : (
          <Button
            variant="link"
            className="h-auto self-start p-0"
            onClick={() => {
              setOwn(true);
              setPick(null);
              setMessage(null);
            }}
          >
            Choose another time
          </Button>
        )}
        {message && <FieldError>{message}</FieldError>}
      </section>

      {(client?.name || everyone) && (
        <section className="flex flex-col gap-2" aria-labelledby={`${ids}-told`}>
          <h3 id={`${ids}-told`} className="text-sm font-semibold text-foreground">
            Who is told
          </h3>
          {client?.name && (
            <ToldCard
              told={false}
              who={client.name}
              how={
                client.phone ? `Not told by text. Ring first: ${client.phone}` : "Not told by text."
              }
            />
          )}
          {everyone && <ToldCard told={false} who={everyone} how="On their phones" />}
        </section>
      )}
    </ItemSheet>
  );
}
