// The Schedule (stage 104 step 7): the office's page for booking. It joins the block's parts: the
// week by crew and the day by crew (the Week and Day tabs), "Book a visit" (which job and which day, then the Book sheet), a visit pressed to
// move it or change who goes, and a note of what was just booked or moved with its undo.
//
// The week is the roster's (Rostering's hooks), the visits and crews are Jobs': the page is given
// both. Which jobs wait for a visit is the host's answer (x.jobs.visitsToArrange); the page works
// nothing out.

import { dateIn, formatDay } from "@composable-os/client";
import { type JobsHooks, visitWhen, workingDaysFrom } from "@composable-os/pack-jobs/client";
import type { RosteringHooks } from "@composable-os/pack-rostering/client";
import { useEffect, useId, useState } from "react";
import { Alert, AlertAction, AlertTitle } from "../ui-alert/alert.tsx";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { Field, FieldDescription, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { ItemSheet } from "../ui-item-sheet/item-sheet.tsx";
import { OptionCard } from "../ui-option-card/option-card.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { RadioGroup } from "../ui-radio-group/radio-group.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { Tabs, TabsList, TabsTrigger } from "../ui-tabs/tabs.tsx";
import { BookVisit } from "./book.tsx";
import { ScheduleDay } from "./day.tsx";
import { type Addresses, NewJob } from "./new-job.tsx";
import { ScheduleWeek } from "./week.tsx";

type Jobs = Pick<
  JobsHooks,
  | "useVisits"
  | "useVisitTypes"
  | "useJobSummary"
  | "useBookVisit"
  | "useMoveVisit"
  | "useMoveTimes"
  | "useCancelVisit"
  | "useAssignCrew"
  | "useRemoveCrew"
  | "useVisitsToArrange"
> &
  Partial<
    Pick<
      JobsHooks,
      // Whoever may take on a job (jobs:manage) is offered New job.
      | "useCrews"
      | "useCrewMembers"
      | "useBookDays"
      | "useCrewDays"
      | "useAssignCrewTeam"
      | "useEnquire"
    >
  >;
type Rostering = Pick<RosteringHooks, "useMe" | "useWeek" | "usePeople">;

/** How many working days ahead a visit can be booked for from here. */
const DAYS_AHEAD = 15;

/** What was just done, said on the page until the next thing is done or it is undone. */
interface Done {
  words: string;
  /** None when there is nothing of this page's to take back. */
  undo?: (() => Promise<unknown>) | undefined;
}

/** A job waiting for a visit, as the "Book a visit" sheet lists it. */
export interface WaitingJob {
  jobId: string;
  title: string;
  /** Who it is for and where. */
  line: string;
}

/** The jobs waiting for a visit, each with who it is for and where. */
export function waitingJobs(
  toArrange: readonly {
    jobId: string;
    title: string | null;
    customer: string | null;
    organisation: string | null;
    site: string | null;
  }[],
): WaitingJob[] {
  return toArrange.map((job) => ({
    jobId: job.jobId,
    title: job.title ?? "Job",
    line: [job.customer ?? job.organisation, job.site].filter(Boolean).join(" · "),
  }));
}

/** The host's words for a refusal, else the error's own. */
function refusalOf(error: unknown): string {
  const e = error as { message?: unknown } | null;
  return typeof e?.message === "string" && e.message ? e.message : "That did not work. Try again.";
}

/** The office's schedule: the week by crew, with booking and moving. */
export function Schedule({
  jobs,
  rostering,
  links,
  addresses,
  recordId,
}: {
  jobs: Jobs;
  rostering: Rostering;
  /** The app's links: a job opens on its own page. */
  links?: { record: (object: string, id: string) => string; go: (href: string) => void };
  /** The host's rules and lookup for an address, for the New job form. */
  addresses?: Addresses;
  /** The job a visit is being booked for (`?record=`, from the job's own page). */
  recordId?: string;
}) {
  const me = rostering.useMe();
  const waiting = jobs.useVisitsToArrange();
  const [choosing, setChoosing] = useState(Boolean(recordId));
  const bookFormId = useId();
  const [jobId, setJobId] = useState<string | null>(recordId ?? null);
  const [day, setDay] = useState<string | null>(null);
  const [booking, setBooking] = useState<{ jobId: string; date: string } | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [view, setView] = useState<"week" | "day">("week");
  const [adding, setAdding] = useState(false);
  // The job just typed in: listed first in "Book a visit" until it is booked, wherever it falls
  // in the jobs that are waiting (the newest is last, and a long list is cut).
  const [added, setAdded] = useState<WaitingJob | null>(null);
  const [arrived, setArrived] = useState(false);
  // The week is read again after a booking, a move or an undo: it opens on that visit's week.
  const [shown, setShown] = useState<{ from?: string; turn: number }>({ turn: 0 });

  const zone = me.data?.zone ?? "UTC";
  const today = me.data?.today ?? "";
  const days = today ? workingDaysFrom(today, DAYS_AHEAD, zone) : [];
  const date = day ?? days[0]?.date ?? today;
  const listed = waitingJobs(waiting.data?.toArrange ?? []);
  // A job come from its own page is listed first until it is booked, as one just typed in is.
  const from = jobs.useJobSummary(recordId && !arrived ? recordId : null);
  useEffect(() => {
    if (!recordId || arrived || !from.data) return;
    setArrived(true);
    setAdded({
      jobId: recordId,
      title: from.data.title ?? "Job",
      line: from.data.site?.name ?? from.data.site?.address ?? "",
    });
  }, [recordId, arrived, from.data]);
  const list = added ? [added, ...listed.filter((j) => j.jobId !== added.jobId)] : listed;
  const chosen = list.find((j) => j.jobId === jobId) ?? null;

  const again = (from?: string) => {
    setShown((s) => ({ ...(from ? { from } : s.from ? { from: s.from } : {}), turn: s.turn + 1 }));
    void waiting.refetch?.();
  };
  const said = (words: string, undo: Done["undo"], from?: string) => {
    setRefusal(null);
    setDone({ words, undo });
    again(from);
  };
  const undo = async () => {
    if (!done?.undo) return;
    try {
      await done.undo();
      setDone(null);
      again();
    } catch (error) {
      setRefusal(refusalOf(error));
    }
  };
  const moved = (to: { startsAt: string; endsAt: string; zone: string; undo: Done["undo"] }) =>
    said(
      `Visit moved to ${visitWhen(to.startsAt, to.endsAt, to.zone)}`,
      to.undo,
      dateIn(to.startsAt, to.zone),
    );

  return (
    <>
      {done && (
        <Alert>
          <AlertTitle>{done.words}</AlertTitle>
          {done.undo && (
            <AlertAction>
              <Button variant="outline" size="sm" onClick={() => void undo()}>
                Undo
              </Button>
            </AlertAction>
          )}
        </Alert>
      )}
      {refusal && <FieldError>{refusal}</FieldError>}
      {/* In line with the heading under it (the page's own inset). */}
      <div className="flex items-center justify-between gap-3 md:px-6 md:pt-4 max-md:px-4 max-md:pt-3">
        <Tabs value={view} onValueChange={(value) => setView(value === "day" ? "day" : "week")}>
          <TabsList aria-label="Week or day">
            <TabsTrigger value="week">Week</TabsTrigger>
            <TabsTrigger value="day">Day</TabsTrigger>
          </TabsList>
        </Tabs>
        {jobs.useEnquire && (
          <Button variant="outline" onClick={() => setAdding(true)}>
            New job
          </Button>
        )}
      </div>
      {adding && jobs.useEnquire && (
        <NewJob
          jobs={{ useEnquire: jobs.useEnquire, useVisitTypes: jobs.useVisitTypes }}
          addresses={addresses}
          zone={zone}
          onClose={() => setAdding(false)}
          onAdded={(job) => {
            setAdding(false);
            setRefusal(null);
            setDone({ words: `Job added for ${job.customer}` });
            // Straight on to booking it: the sheet opens with the new job chosen.
            setAdded({
              jobId: job.jobId,
              title: job.title || "Job",
              line: [job.customer, job.site].filter(Boolean).join(" · "),
            });
            setJobId(job.jobId);
            setChoosing(true);
            void waiting.refetch?.();
          }}
        />
      )}
      {view === "day" ? (
        <ScheduleDay
          // A booking or a move on another day opens that day; on the day shown, it is read again.
          key={shown.from ?? "today"}
          turn={shown.turn}
          rostering={rostering}
          jobs={jobs}
          {...(shown.from ? { from: shown.from } : {})}
          onBook={() => setChoosing(true)}
          onMoved={moved}
        />
      ) : (
        <ScheduleWeek
          // A booking in another week opens that week; in the week shown, it is read again.
          key={shown.from ?? "today"}
          turn={shown.turn}
          rostering={rostering}
          jobs={jobs}
          {...(shown.from ? { from: shown.from } : {})}
          onBook={() => setChoosing(true)}
          onArrange={() => setChoosing(true)}
          {...(links ? { onOpenJob: (id: string) => links.go(links.record("jobs.job", id)) } : {})}
          onMoved={moved}
        />
      )}
      <ItemSheet
        open={choosing}
        onOpenChange={setChoosing}
        title="Book a visit"
        footer={
          <>
            <Button
              type="submit"
              form={bookFormId}
              disabled={!waiting.data || !list.length || !date}
            >
              Choose a time
            </Button>
            <Button variant="outline" onClick={() => setChoosing(false)}>
              Cancel
            </Button>
          </>
        }
      >
        {waiting.error ? (
          <FieldError>{refusalOf(waiting.error)}</FieldError>
        ) : waiting.isPending ? (
          <PageSkeleton inPage shape="list" label="the jobs" />
        ) : list.length === 0 ? (
          <EmptyState title="No jobs are waiting for a visit." />
        ) : (
          <Form
            id={bookFormId}
            className="contents"
            onSubmit={(e) => {
              e.preventDefault();
              if (!chosen || !date) return;
              setBooking({ jobId: chosen.jobId, date });
              setChoosing(false);
            }}
          >
            <Field>
              <FieldLabel>Day</FieldLabel>
              <Select value={date} onValueChange={setDay}>
                <SelectTrigger aria-label="Day">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {days.map((d) => (
                    <SelectItem key={d.date} value={d.date}>
                      {formatDay(d.date, { weekday: "short", year: false })}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field need="required" missing="Choose a job">
              <FieldLabel>Job</FieldLabel>
              <RadioGroup value={jobId ?? ""} onValueChange={setJobId} aria-label="Job">
                {list.map((job) => (
                  <OptionCard
                    key={job.jobId}
                    value={job.jobId}
                    title={job.title}
                    line={job.line}
                    kind={job.jobId === jobId ? "chosen" : "open"}
                    onClick={() => setJobId(job.jobId)}
                  />
                ))}
              </RadioGroup>
              {waiting.data?.truncated && (
                <FieldDescription>More jobs are waiting than are listed here.</FieldDescription>
              )}
            </Field>
          </Form>
        )}
      </ItemSheet>
      {booking && (
        <BookVisit
          jobs={jobs}
          rostering={rostering}
          jobId={booking.jobId}
          date={booking.date}
          zone={zone}
          open
          onOpenChange={(open) => !open && setBooking(null)}
          onBooked={(booked) => {
            setBooking(null);
            setJobId(null);
            setAdded(null);
            said(
              [
                `Visit booked for ${visitWhen(booked.startsAt, booked.endsAt, booked.zone)}`,
                booked.leftOff,
              ]
                .filter(Boolean)
                .join(". "),
              booked.undo,
              booking.date,
            );
          }}
        />
      )}
    </>
  );
}
