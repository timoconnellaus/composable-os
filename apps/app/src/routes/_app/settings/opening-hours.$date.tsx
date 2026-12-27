// Settings → Opening hours → one special day (stage 145, ADRs 2050 and 2053): its name, whether
// members can get in, whether someone is on, rooms with hours of their own, and what happens to
// that day's classes. Classes are cancelled only once the page has said how many, and how many
// bookings go with them; the host refuses if either changed meanwhile. `new` picks a date first.
// A set-up page, narrow. Built from .kim/mockups/gym/opening-hours/index.html, screen 5.
import { plural, say, specialDayDates } from "@composable-os/client";
import type { CoreOutput } from "@composable-os/core";
import { Button } from "@composable-os/ui/components/button";
import { Card, CardContent } from "@composable-os/ui/components/card";
import { Field, FieldError, FieldLabel, Form } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { ErrorState } from "#/components/empty-state";
import { PageLayout } from "#/components/layout/page-layout";
import { locationSearch, usePickedLocations } from "#/components/locations/location-pick";
import {
  ChoiceRow,
  type HoursRow,
  HoursRows,
  rowsOf,
  spansProblem,
} from "#/components/settings/opening-hours";
import { OperationCallError } from "#/lib/operations";
import { opensWith, read } from "#/lib/page-reads";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

export const Route = createFileRoute("/_app/settings/opening-hours/$date")({
  staticData: { pageWidth: "narrow", skeleton: "form" },
  validateSearch: locationSearch,
  loaderDeps: ({ search }) => ({ ...search }),
  loader: (page) =>
    opensWith(page, [
      read("openingHours.get", page.deps),
      DATE.test(page.params.date) &&
        read("openingHours.day.get", { date: page.params.date, ...page.deps }),
      read("location.list", {}),
    ]),
  component: SpecialDayPage,
});

type Hours = CoreOutput<"openingHours.get">;
type DayAnswer = CoreOutput<"openingHours.day.get">;
type DayAs = "usual" | "hours" | "closed";

const BACK = { to: "/settings/opening-hours", label: "Opening hours" } as const;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function SpecialDayPage() {
  const { isAdmin } = Route.useRouteContext();
  const { date: param } = Route.useParams();
  const known = DATE.test(param) ? param : null;
  const [picked, setPicked] = useState("");
  const date = known ?? (DATE.test(picked) ? picked : null);
  const where = Route.useSearch();
  const several = usePickedLocations().length > 0;
  const hours = useOp("openingHours.get", where);
  const day = useOp(
    "openingHours.day.get",
    { date: date ?? "", ...where },
    { enabled: date !== null },
  );
  const failed = hours.isError ? hours : date && day.isError ? day : null;
  const title = known
    ? day.data?.day
      ? `${day.data.day.name}, ${specialDayDates(known)}`
      : specialDayDates(known)
    : "Add a special day";
  return (
    <PageLayout
      title={title}
      back={{ ...BACK, search: where }}
      description={several ? hours.data?.location.name : undefined}
    >
      <div className="flex flex-col gap-4">
        {known ? null : (
          <Field className="grid gap-1.5" need="required" missing="Choose the day">
            <FieldLabel htmlFor="special-day-date">Day</FieldLabel>
            <Input
              id="special-day-date"
              type="date"
              className="w-48 max-md:h-11"
              value={picked}
              min={hours.data?.today}
              onChange={(e) => setPicked(e.target.value)}
            />
          </Field>
        )}
        {failed ? (
          <ErrorState
            title="This day could not be loaded"
            error={failed.error}
            onRetry={() => void failed.refetch()}
          />
        ) : date === null ? null : hours.data && day.data ? (
          <DayEditor
            // The counts are the host's when the page is read again; what is typed stays.
            key={date}
            date={date}
            hours={hours.data}
            answer={day.data}
            isAdmin={isAdmin}
            onCountsChanged={() => day.refetch()}
          />
        ) : (
          <Skeleton className="h-64 w-full" />
        )}
      </div>
    </PageLayout>
  );
}

function DayEditor({
  date,
  hours,
  answer,
  isAdmin,
  onCountsChanged,
}: {
  date: string;
  hours: Hours;
  answer: DayAnswer;
  isAdmin: boolean;
  /** Reads the day again: the host refused because the counts on the page no longer hold. */
  onCountsChanged: () => Promise<unknown>;
}) {
  const navigate = useNavigate();
  const save = useOpMutation("openingHours.day.set", {
    invalidates: ["openingHours.", "record.", "x."],
  });
  const { day, classes, canCloseTimetable } = answer;
  const stopped = Boolean(day?.closures.length);
  const [name, setName] = useState(day?.publicName ?? "");
  const [open, setOpen] = useState<DayAs>(day?.open.as ?? "usual");
  const [openRows, setOpenRows] = useState(() => dayRows(day?.open.hours));
  const [staffed, setStaffed] = useState<DayAs>(day?.staffed.as ?? "usual");
  const [staffedRows, setStaffedRows] = useState(() => dayRows(day?.staffed.hours));
  const [things, setThings] = useState<Record<string, "usual" | "closed">>(() =>
    Object.fromEntries((day?.things ?? []).map((t) => [`${t.object} ${t.id}`, t.as])),
  );
  const [stop, setStop] = useState(stopped);
  const [problem, setProblem] = useState<string | null>(null);

  const nobodyOn = open === "closed" || staffed === "closed";
  const count = classes?.count ?? 0;
  const own = hours.things.filter((t) => t.as === "own");
  const usualOf = (spans: readonly { from: string; to: string }[] | null) =>
    spans && !spans.length ? "closed that day" : undefined;

  async function onSave() {
    const missing =
      (open === "hours" && rowsWrong(openRows)) || (staffed === "hours" && rowsWrong(staffedRows));
    if (missing) return setProblem(missing);
    const kept = own.flatMap((t) => {
      const as = things[`${t.object} ${t.id}`];
      return as ? [{ object: t.object, id: t.id, as }] : [];
    });
    // With nothing on and nobody let in, the timetable is closed too: no class is made later. Not
    // while other locations share it: the day is closed here and the timetable stays theirs.
    const cancel =
      stopped || count > 0 ? stop : open === "closed" && classes !== null && canCloseTimetable;
    if (!day && open === "usual" && staffed === "usual" && !kept.length && !cancel) {
      return setProblem("Choose what is different on this day.");
    }
    setProblem(null);
    try {
      const saved = await save.mutateAsync({
        date,
        location: hours.location.id,
        name: name.trim(),
        open: { as: open, hours: open === "hours" ? spansOf(openRows) : [] },
        staffed: { as: staffed, hours: staffed === "hours" ? spansOf(staffedRows) : [] },
        things: kept,
        classes: cancel ? "cancel" : "keep",
        ...(cancel ? { confirm: { classes: count, people: classes?.people ?? 0 } } : {}),
      });
      const gone = saved.cancelled.classes;
      toast.success(
        gone && classes
          ? `${name.trim()} saved. ${plural(gone, classes.one.toLowerCase(), classes.many.toLowerCase())} cancelled.`
          : `${name.trim()} saved`,
      );
      await navigate({ to: BACK.to, search: { location: hours.location.id } });
    } catch (error) {
      const details = error instanceof OperationCallError ? error.details : undefined;
      if ((details as { rule?: unknown } | undefined)?.rule === "special_day_confirm") {
        await onCountsChanged();
      }
      setProblem(errorMessage(error));
    }
  }

  return (
    <Form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void onSave();
      }}
    >
      <Field className="grid gap-1.5" need="required" missing="Add a name, such as Good Friday">
        <FieldLabel htmlFor="special-day-name">Name</FieldLabel>
        <Input
          id="special-day-name"
          value={name}
          maxLength={120}
          disabled={!isAdmin}
          className="max-md:h-11"
          onChange={(e) => setName(e.target.value)}
        />
        <p className="text-sm text-muted-foreground">{say("{Term:customers} read this.")}</p>
      </Field>
      <Card>
        <CardContent className="-my-3 divide-y">
          <div>
            <ChoiceRow<DayAs>
              title={say("{Term:customers} can get in")}
              line={open === "usual" ? usualOf(answer.usual.open) : undefined}
              value={open}
              disabled={!isAdmin}
              options={[
                { value: "usual", label: "Usual hours" },
                { value: "hours", label: "Other hours" },
                { value: "closed", label: "Closed" },
              ]}
              onChange={setOpen}
            />
            {open === "hours" ? (
              <div className="pb-3">
                <HoursRows
                  label="Open"
                  weekly={false}
                  value={openRows}
                  onChange={setOpenRows}
                  disabled={!isAdmin}
                />
              </div>
            ) : null}
          </div>
          {open === "closed" ? null : (
            <div>
              <ChoiceRow<DayAs>
                title="Someone is on"
                line={staffed === "usual" ? usualOf(answer.usual.staffed) : undefined}
                value={staffed}
                disabled={!isAdmin}
                options={[
                  { value: "usual", label: "Usual hours" },
                  { value: "hours", label: "Other hours" },
                  { value: "closed", label: "Nobody on" },
                ]}
                onChange={setStaffed}
              />
              {staffed === "hours" ? (
                <div className="pb-3">
                  <HoursRows
                    label="Staffed"
                    weekly={false}
                    value={staffedRows}
                    onChange={setStaffedRows}
                    disabled={!isAdmin}
                  />
                </div>
              ) : null}
            </div>
          )}
          {open === "closed"
            ? null
            : own.map((t) => (
                <ChoiceRow<"usual" | "closed">
                  key={`${t.object} ${t.id}`}
                  title={t.name}
                  value={things[`${t.object} ${t.id}`] ?? (nobodyOn ? "closed" : "usual")}
                  disabled={!isAdmin}
                  options={[
                    { value: "usual", label: "Usual hours" },
                    { value: "closed", label: "Closed" },
                  ]}
                  onChange={(as) => setThings({ ...things, [`${t.object} ${t.id}`]: as })}
                />
              ))}
          {classes && canCloseTimetable && (count > 0 || stopped) ? (
            <ChoiceRow<"keep" | "cancel">
              title={classes.many}
              line={stopped ? "Off the timetable" : `${count} that day`}
              value={stop ? "cancel" : "keep"}
              disabled={!isAdmin}
              options={[
                { value: "keep", label: stopped ? "Back on the timetable" : "Keep them" },
                {
                  value: "cancel",
                  label: stopped
                    ? `No ${classes.many.toLowerCase()}`
                    : count === 1
                      ? "Cancel it"
                      : `Cancel all ${count}`,
                },
              ]}
              onChange={(v) => setStop(v === "cancel")}
            />
          ) : null}
        </CardContent>
      </Card>
      {classes && !canCloseTimetable && (count > 0 || stopped) ? (
        <p className="rounded-md bg-muted p-3 text-sm">
          {stopped
            ? `${classes.many} are off the timetable at every location. To put them back, reopen the day on the timetable.`
            : `${count} ${(count === 1 ? classes.one : classes.many).toLowerCase()} that day, at all locations. To cancel, close the day on the timetable.`}
        </p>
      ) : null}
      {classes && count > 0 && stop && !stopped ? (
        <p className="rounded-md bg-muted p-3 text-sm">
          {classes.people
            ? `${plural(classes.people, "booking")} will be cancelled. Everyone booked is emailed.`
            : "Nobody is booked yet."}{" "}
          {count === 1
            ? `The ${classes.one.toLowerCase()} comes off the timetable.`
            : `The ${classes.many.toLowerCase()} come off the timetable.`}
        </p>
      ) : null}
      {stopped && !stop ? (
        <p className="rounded-md bg-muted p-3 text-sm">
          {`${classes?.many ?? "Classes"} already cancelled stay cancelled. Ones not on the timetable yet are added again.`}
        </p>
      ) : null}
      {problem ? <FieldError>{problem}</FieldError> : null}
      {isAdmin ? (
        <Button type="submit" className="self-start max-md:min-h-11" disabled={save.isPending}>
          {save.isPending ? "Saving…" : "Save"}
        </Button>
      ) : (
        <p className="text-sm text-muted-foreground">Only admins can change this.</p>
      )}
    </Form>
  );
}

const dayRows = (spans: readonly { from: string; to: string }[] | undefined): HoursRow[] =>
  spans?.length
    ? rowsOf(spans.map((s) => ({ ...s, days: [] })))
    : [{ id: "first", days: [], from: "", to: "" }];

const spansOf = (rows: readonly HoursRow[]) => rows.map(({ from, to }) => ({ from, to }));

const rowsWrong = (rows: readonly HoursRow[]) =>
  rows.length ? spansProblem(rows) : "Add the times for that day, or choose closed.";
