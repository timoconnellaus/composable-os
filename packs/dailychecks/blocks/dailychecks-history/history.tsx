// How each day went (ADR 0651), for those who manage checklists: every checklist done on its own,
// day by day, done (by whom, for whom, when, and whether after its due time) or missed (with the
// steps nobody ticked). Opening a day shows its steps and who ticked each and when. Read-only: a
// finished or missed day never changes, and today's is ticked on Today's checklists.
//
// The host decides who reads this (checklists:write); anyone else is refused and sees that state.
// What someone wrote on a step is kept no longer than it is on screen (`gcTime: 0`).
import {
  addDays,
  type DailyChecksHooks,
  dateLabel,
  dayRefusal,
  dayStateLabel,
  type HistoryDay,
  historyEnd,
  shownDay,
  stepsOf,
  tickLabel,
  timeIn,
} from "@composable-os/pack-dailychecks/client";
import { useEffect, useId, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { Field, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui-table/table.tsx";

export type HistoryHooks = Pick<DailyChecksHooks, "useHistory" | "useDay">;

/** A cell of a day on a phone: a line of its block, in the left column, free to wrap. */
const STACKED = "max-md:col-start-1 max-md:block max-md:p-0 max-md:whitespace-normal";

export function ChecklistHistory({
  dailychecks,
  locale = "en-AU",
  days = 14,
}: {
  dailychecks: HistoryHooks;
  locale?: string;
  /** How many days back the list starts with (at most 62). */
  days?: number;
}) {
  const id = useId();
  // The list ends on the day the person chose, or today in the business's zone. The zone is the
  // host's (its answer names it) and is kept here, since an answer is not kept past its query;
  // before the first answer the device's own date stands in.
  const [picked, setPicked] = useState<string | null>(null);
  const [zone, setZone] = useState<string | null>(null);
  const to = historyEnd(picked, zone);
  const span = Math.min(Math.max(days, 1), 62);
  const from = addDays(to, -(span - 1));
  const answer = dailychecks.useHistory({ from, to });
  // The opened day is kept by its run and shown only while the list still has it.
  const [openRun, setOpenRun] = useState<string | null>(null);
  const data = answer.data;
  const open = shownDay(openRun, data?.days);
  const answeredZone = data?.zone;
  useEffect(() => {
    if (answeredZone) setZone(answeredZone);
  }, [answeredZone]);
  return (
    <section className="grid gap-3" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="text-lg font-semibold">
        Checklist history
      </h2>
      <div className="flex flex-wrap items-end gap-2">
        <Field className="gap-1 text-sm">
          <FieldLabel htmlFor={`${id}-to`}>Up to</FieldLabel>
          <Input
            id={`${id}-to`}
            type="date"
            value={to}
            onChange={(e) => e.target.value && setPicked(e.target.value)}
          />
        </Field>
        <Button type="button" variant="outline" onClick={() => setPicked(addDays(to, -span))}>
          Earlier
        </Button>
      </div>
      {answer.isPending ? <PageSkeleton inPage shape="table" label="how each day went" /> : null}
      {answer.error ? (
        <FieldError data-refusal={dayRefusal(answer.error).kind}>
          {dayRefusal(answer.error).message}
        </FieldError>
      ) : null}
      {data && !data.days.length ? (
        <EmptyState data-empty="history" title="No checklist was due in these days." />
      ) : null}
      {data?.days.length ? (
        // On a phone the five columns were wider than the screen and "Open" sat off its right
        // edge. Under 768 px each day is a block: the day and checklist, how it went and its
        // steps down the left, Open on the right. Still a table to a screen reader: the roles
        // are said outright, because a row drawn as a grid loses the table's own.
        <Table className="w-full text-sm max-md:block" role="table">
          <TableHeader className="max-md:sr-only" role="rowgroup">
            <TableRow className="text-left" role="row">
              <TableHead scope="col" role="columnheader">
                Day
              </TableHead>
              <TableHead scope="col" role="columnheader">
                Checklist
              </TableHead>
              <TableHead scope="col" role="columnheader">
                How it went
              </TableHead>
              <TableHead scope="col" role="columnheader">
                Steps
              </TableHead>
              <TableHead scope="col" role="columnheader">
                <span className="sr-only">Open</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="max-md:block" role="rowgroup">
            {data.days.map((d) => (
              <TableRow
                key={d.run}
                role="row"
                className="max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-x-3 max-md:py-3"
                data-history-run={d.run}
                data-state={d.state}
              >
                <TableCell role="cell" className={`${STACKED} max-md:text-muted-foreground`}>
                  {dateLabel(d.date, locale)}
                </TableCell>
                <TableCell role="cell" className={`${STACKED} max-md:font-medium`}>
                  {d.template.name}
                </TableCell>
                <TableCell role="cell" className={STACKED}>
                  {dayStateLabel(d.state)}
                  {d.state === "done" && d.finishedBy
                    ? ` by ${d.finishedBy}${d.finishedFor ? ` for ${d.finishedFor}` : ""}${
                        d.finishedAt ? ` at ${timeIn(d.finishedAt, data.zone, locale)}` : ""
                      }`
                    : ""}
                  {d.late ? (d.state === "done" ? " (after it was due)" : " (past due)") : ""}
                  {d.missed.length ? ` · Not done: ${d.missed.join("; ")}` : ""}
                  {d.notDone
                    ? ` · ${d.notDone} ${d.notDone === 1 ? "step" : "steps"} ticked not done`
                    : ""}
                  {d.onBehalf ? ` · ${d.onBehalf} ticked for someone` : ""}
                </TableCell>
                <TableCell role="cell" className={`${STACKED} max-md:text-muted-foreground`}>
                  {d.ticked} of {d.steps}
                  {/* The column's heading is not drawn on a phone, so the number says what it counts. */}
                  <span className="md:hidden"> steps</span>
                </TableCell>
                <TableCell
                  role="cell"
                  className="max-md:col-start-2 max-md:row-span-4 max-md:row-start-1 max-md:block max-md:self-center max-md:p-0"
                >
                  <Button
                    type="button"
                    variant="outline"
                    className="max-md:h-11"
                    aria-label={`${open?.run === d.run ? "Close" : "Open"} ${d.template.name} on ${dateLabel(d.date, locale)}`}
                    aria-expanded={open?.run === d.run}
                    onClick={() => setOpenRun(open?.run === d.run ? null : d.run)}
                  >
                    {open?.run === d.run ? "Close" : "Open"}
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : null}
      {data?.truncated ? (
        <p className="text-xs">Only the latest 500 are shown: choose fewer days.</p>
      ) : null}
      {open && data ? (
        <DayDetail hooks={dailychecks} day={open} zone={data.zone} locale={locale} />
      ) : null}
    </section>
  );
}

function DayDetail({
  hooks,
  day,
  zone,
  locale,
}: {
  hooks: HistoryHooks;
  day: HistoryDay;
  zone: string;
  locale: string;
}) {
  const answer = hooks.useDay({ template: day.template.id, date: day.date });
  const item = answer.data?.item;
  return (
    <section
      className="grid gap-2 rounded-md border p-3 text-sm"
      aria-label={`${day.template.name} on ${dateLabel(day.date, locale)}`}
      data-history-detail={day.run}
    >
      <h3 className="font-medium">
        {day.template.name}, {dateLabel(day.date, locale)}
      </h3>
      {answer.isPending ? <PageSkeleton inPage shape="list" label="the day" /> : null}
      {answer.error ? <FieldError>{dayRefusal(answer.error).message}</FieldError> : null}
      {item ? (
        <ol className="grid gap-1">
          {stepsOf(item).map((s) => (
            <li key={s.position} data-step={s.position}>
              <span className="font-medium">{s.text}</span>
              {s.tick
                ? ` · ${tickLabel(s.tick)} at ${timeIn(s.tick.at, zone, locale)}${
                    s.tick.why ? ` · Why: ${s.tick.why}` : ""
                  }${s.tick.note ? ` · Note: ${s.tick.note}` : ""}${
                    s.tick.onBehalfWhy ? ` · For them because: ${s.tick.onBehalfWhy}` : ""
                  }`
                : s.missed
                  ? " · Missed"
                  : " · Not ticked"}
            </li>
          ))}
        </ol>
      ) : null}
      {item?.run?.closedWhy ? (
        <p className="text-xs">Finished for them because: {item.run.closedWhy}</p>
      ) : null}
    </section>
  );
}
