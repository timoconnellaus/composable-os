// Book a visit (stage 96 step 3): the sheet that books a job's visit at a time with its crew. The
// sheet is generated from the design (book-view.tsx); the page it opens over is whichever page
// opened it (the day by person, the visits to arrange), so the view's page places are left empty and
// only the sheet, drawn in a portal, shows.
//
// What is booked is the host's answer: x.jobs.bookVisit refuses the whole booking when anyone would
// be in two places at once, and the sheet shows that refusal. Its undo cancels the visit. Who is
// told, and the words they get, wait for texts and mail on a job (stage 36 step 4; stage 39 step
// 7): until then nobody is listed.
//
// Whole days (stage 104 step 7): the time's last choice is the day itself, and the length is then
// a number of days. x.jobs.bookDays books one visit a day, all or none; its undo cancels each.

import { formatClockRange, formatDay, formatMinutes, plural } from "@composable-os/client";
import {
  bookingRequestId,
  bookingWindows,
  type CrewLoad,
  crewChoices,
  crewLoad,
  crewsOf,
  type JobsHooks,
  leftOffWords,
  notWorkingWords,
  visitLengths,
  visitTypeOf,
  workingDaysFrom,
} from "@composable-os/pack-jobs/client";
import type { RosteringHooks } from "@composable-os/pack-rostering/client";
import { useState } from "react";
import { SelectItem } from "../ui-select/select.tsx";
import { BookVisitView } from "./book-view.tsx";

type Jobs = Pick<JobsHooks, "useVisitTypes" | "useJobSummary" | "useBookVisit" | "useCancelVisit"> &
  // With the crews, a crew is chosen and its usual people go (stage 104 step 7).
  Partial<Pick<JobsHooks, "useCrews" | "useCrewMembers" | "useBookDays" | "useCrewDays">>;

/** The time picker's choice for whole days. */
const WHOLE_DAYS = "days";
/** How many days one booking can be made for here. */
const DAY_COUNTS = [1, 2, 3, 4, 5, 10];

/** "Thu 10 and Fri 11 Dec" for two days, "Thu 10 to Wed 16 Dec" for more, one day as it is. */
export function daysWords(dates: string[]): string {
  const day = (date: string) => formatDay(date, { weekday: "short", year: false });
  const first = dates[0];
  const last = dates[dates.length - 1];
  if (!first || !last) return "";
  if (dates.length === 1) return `${day(first)}, all day`;
  return `${day(first)} ${dates.length === 2 ? "and" : "to"} ${day(last)}`;
}
// With the roster's week, each crew's line says whether it is free (stage 104 step 7).
type Rostering = Pick<RosteringHooks, "usePeople"> & Partial<Pick<RosteringHooks, "useWeek">>;

/**
 * What a crew's line says about the time asked for: "Free then", "On another visit then", or for
 * whole days "Free both days", "Free on Fri. 4 visits on Thu would have to move."
 */
export function loadWords(load: CrewLoad, whole: boolean): string {
  const day = (date: string) => formatDay(date, { weekday: "short", year: false, month: false });
  if (!whole) return load.free ? "Free then" : "On another visit then";
  const busy = load.days.filter((d) => d.visits > 0);
  const clear = load.days.filter((d) => d.visits === 0);
  if (!busy.length) {
    return load.days.length === 1
      ? "Free that day"
      : load.days.length === 2
        ? "Free both days"
        : `Free all ${load.days.length} days`;
  }
  const move = busy.map((d) => `${plural(d.visits, "visit")} on ${day(d.date)}`).join(", ");
  const freeOn = clear.length ? `Free on ${clear.map((d) => day(d.date)).join(", ")}. ` : "";
  return `${freeOn}${move} would have to move.`;
}

/** What was booked, for the page's note with its undo. */
export interface Booked {
  visitId: string;
  startsAt: string;
  endsAt: string;
  zone: string;
  crew: string[];
  /** Who of the crew does not work a day of it and was left off (`leftOffWords`); "" for nobody. */
  leftOff: string;
  /**
   * Cancels what this booking made. None when the host found the visit already there (the same
   * booking sent twice): that visit was not this booking's to cancel.
   */
  undo?: () => Promise<unknown>;
}

/** The host's words for a refusal, else the error's own. */
function refusalOf(error: unknown): string {
  const e = error as { message?: unknown } | null;
  return typeof e?.message === "string" && e.message ? e.message : "That did not work. Try again.";
}

export function BookVisit({
  jobs,
  rostering,
  jobId,
  date,
  zone,
  open,
  onOpenChange,
  onBooked,
}: {
  jobs: Jobs;
  rostering: Rostering;
  /** The job the visit is for. */
  jobId: string;
  /** The day to book on (YYYY-MM-DD, in the business's zone). */
  date: string;
  zone: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** A visit was booked: the page says so, with its undo. */
  onBooked?: (booked: Booked) => void;
}) {
  const job = jobs.useJobSummary(open ? jobId : null);
  const types = jobs.useVisitTypes();
  const people = rostering.usePeople();
  const teams = jobs.useCrews?.();
  const members = jobs.useCrewMembers?.();
  const book = jobs.useBookVisit();
  const bookDays = jobs.useBookDays?.();
  const [dayCount, setDayCount] = useState(1);
  const cancel = jobs.useCancelVisit();
  const [typeId, setTypeId] = useState<string | null>(null);
  const [windowKey, setWindowKey] = useState<string | null>(null);
  const [minutes, setMinutes] = useState<number | null>(null);
  const [lead, setLead] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const whole = windowKey === WHOLE_DAYS && bookDays !== undefined;
  const days = workingDaysFrom(date, dayCount, zone);
  const lastDay = days[days.length - 1]?.date ?? date;
  // The roster over the time asked for: what each crew is already on.
  const roster = rostering.useWeek?.({ from: date, to: whole ? lastDay : date }, open);
  const windows = bookingWindows(date, zone);
  const slot = windows.find((w) => w.key === windowKey) ?? windows[0] ?? null;
  // Who of each crew does not work the days asked for: the host says, before anything is booked.
  const asked = whole ? days.map((d) => d.starts) : slot ? [slot.startsAt] : [];
  const working = jobs.useCrewDays?.(
    (teams?.data?.items ?? []).map((team) => team.id),
    asked,
    zone,
    open,
  );
  if (!open) return null;

  const kinds = (types.data?.items ?? []).map(visitTypeOf);
  const type = kinds.find((k) => k.id === typeId) ?? kinds[0] ?? null;
  const length = minutes ?? type?.minutes ?? 60;
  const windowEnd = slot ? new Date(Date.parse(slot.startsAt) + length * 60_000).toISOString() : "";
  const staff = people.data?.people ?? [];
  const choices = crewChoices(crewsOf(teams?.data?.items ?? [], members?.data?.items ?? []), staff);
  const chosen = choices.find((c) => c.value === lead) ?? null;
  const shifts = roster?.data?.shifts;
  const offOf = (crewId: string | null) =>
    notWorkingWords(
      working?.data?.crews.find((crew) => crew.crewTeamId === crewId)?.days ?? [],
      staff,
      zone,
    );
  const lineOf = (accounts: string[]) =>
    shifts
      ? loadWords(
          crewLoad(accounts, shifts, zone, {
            ...(slot ? { at: { startsAt: slot.startsAt, endsAt: windowEnd } } : {}),
            dates: days.map((d) => d.date),
          }),
          whole,
        )
      : "";
  const summary = job.data;
  const place = [summary?.site?.address ?? summary?.site?.name, summary?.title]
    .filter(Boolean)
    .join(" · ");

  const crewOf = () => ({
    // A crew's usual people go, its lead leading; a person on no crew goes alone and leads.
    ...(chosen?.crewId ? { crewTeamId: chosen.crewId } : {}),
    crew:
      chosen && !chosen.crewId ? chosen.accounts.map((staffId) => ({ staffId, lead: true })) : [],
  });
  const submitDays = async () => {
    const first = days[0];
    const last = days[days.length - 1];
    if (!type || !bookDays || !first || !last) return;
    setRefusal(null);
    try {
      const answer = await bookDays.mutateAsync({
        jobId,
        visitTypeId: type.id,
        days: days.map(({ starts, ends }) => ({ starts, ends })),
        zone,
        ...crewOf(),
        requestId: bookingRequestId(first.starts, lead, days.length),
      });
      onOpenChange(false);
      onBooked?.({
        visitId: answer.visits[0]?.visitId ?? "",
        startsAt: first.starts,
        endsAt: last.ends,
        zone,
        crew: staff.filter((p) => chosen?.accounts.includes(p.account)).map((p) => p.name),
        leftOff: leftOffWords(
          staff.map((p) => ({
            name: p.name,
            starts: answer.visits
              .filter((v) => v.notWorking.includes(p.account))
              .map((v) => v.starts),
          })),
          answer.visits.length,
          zone,
        ),
        ...(answer.visits.some((visit) => !visit.existing)
          ? {
              undo: async () => {
                for (const visit of answer.visits) {
                  if (!visit.existing) await cancel.mutateAsync({ visitId: visit.visitId });
                }
              },
            }
          : {}),
      });
    } catch (error) {
      setRefusal(refusalOf(error));
    }
  };
  const submit = async () => {
    if (whole) return submitDays();
    if (!type || !slot) return;
    setRefusal(null);
    const startsAt = slot.startsAt;
    const endsAt = new Date(Date.parse(startsAt) + length * 60_000).toISOString();
    try {
      const answer = await book.mutateAsync({
        jobId,
        visitTypeId: type.id,
        starts: startsAt,
        ends: endsAt,
        zone,
        ...crewOf(),
        requestId: bookingRequestId(startsAt, lead),
      });
      onOpenChange(false);
      onBooked?.({
        visitId: answer.visitId,
        startsAt,
        endsAt,
        zone,
        crew: staff.filter((p) => chosen?.accounts.includes(p.account)).map((p) => p.name),
        leftOff: leftOffWords(
          staff
            .filter((p) => answer.notWorking.includes(p.account))
            .map((p) => ({ name: p.name, starts: [startsAt] })),
          1,
          zone,
        ),
        ...(answer.existing ? {} : { undo: () => cancel.mutateAsync({ visitId: answer.visitId }) }),
      });
    } catch (error) {
      setRefusal(refusalOf(error));
    }
  };

  return (
    // The page the sheet opens over is the caller's: only the sheet (a portal) is this block's.
    <div hidden>
      <BookVisitView
        // The refused state's alert draws the design's sample words, not the host's (a design fault
        // sent): until its layers are fields, the host's refusal is said in the sheet's description.
        refused={false}
        pageHeader={null}
        body={null}
        title={summary?.customer ?? summary?.title ?? ""}
        description={refusal ?? place}
        // Who is told waits for texts and mail on a job.
        names=""
        toldCards={[]}
        itemSheetOnOpenChange={onOpenChange}
        bookPress={{
          onClick: submit,
          disabled: !type || !slot || book.isPending || bookDays?.isPending === true,
          "aria-busy": book.isPending || bookDays?.isPending === true,
        }}
        cancelPress={{ onClick: () => onOpenChange(false) }}
        workSelect={{
          value: type?.id ?? "",
          onValueChange: (id) => {
            setTypeId(id);
            setMinutes(null);
          },
        }}
        workOptions={kinds.map((k) => (
          <SelectItem key={k.id} value={k.id}>
            {k.name}
          </SelectItem>
        ))}
        windowSelect={{
          value: whole ? WHOLE_DAYS : (slot?.key ?? ""),
          onValueChange: setWindowKey,
        }}
        windowOptions={[
          ...windows.map((w) => (
            <SelectItem key={w.key} value={w.key}>
              {`${formatDay(date, { weekday: "short", year: false })}, ${formatClockRange(w.startsAt, w.endsAt, zone)}`}
            </SelectItem>
          )),
          ...(bookDays
            ? [
                <SelectItem key={WHOLE_DAYS} value={WHOLE_DAYS}>
                  {daysWords(days.map((d) => d.date))}
                </SelectItem>,
              ]
            : []),
        ]}
        lengthSelect={
          whole
            ? { value: String(dayCount), onValueChange: (n) => setDayCount(Number(n)) }
            : { value: String(length), onValueChange: (m) => setMinutes(Number(m)) }
        }
        lengthOptions={
          whole
            ? DAY_COUNTS.map((n) => (
                <SelectItem key={n} value={String(n)}>
                  {plural(n, "day")}
                </SelectItem>
              ))
            : visitLengths(type?.minutes ?? null).map((m) => (
                <SelectItem key={m} value={String(m)}>
                  {formatMinutes(m)}
                </SelectItem>
              ))
        }
        // The chosen choice's words, drawn until a select has its value.
        typeOfWork={type?.name ?? ""}
        window={
          whole
            ? daysWords(days.map((d) => d.date))
            : slot
              ? `${formatDay(date, { weekday: "short", year: false })}, ${formatClockRange(slot.startsAt, slot.endsAt, zone)}`
              : ""
        }
        length={whole ? plural(dayCount, "day") : formatMinutes(length)}
        // Who is told, and the refused and booked states' data, wait for texts and mail on a job
        // (the refused state is not drawn: its refusal is said in the description).
        how=""
        who=""
        words=""
        crew=""
        address=""
        crew2=""
        minutes=""
        otherAddress=""
        workOrder=""
        name=""
        day=""
        radioGroupRadioGroup={{ "aria-label": "Crew" }}
        radioGroupValue={lead ?? ""}
        radioGroupOnValueChange={setLead}
        optionCards={choices.map((choice) => {
          const on = choice.value === lead;
          return {
            id: choice.value,
            title: choice.title,
            // A crew's people, and whether they are free; the host still decides on booking.
            line: [choice.line, lineOf(choice.accounts), offOf(choice.crewId)]
              .filter(Boolean)
              .join(" · "),
            value: choice.value,
            kind: on ? "chosen" : "open",
            optionCardPress: {
              role: "radio",
              "aria-checked": on,
              tabIndex: 0,
              onClick: () => setLead(choice.value),
            },
          };
        })}
      />
    </div>
  );
}
