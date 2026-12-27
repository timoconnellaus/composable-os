// Settings → Opening hours (stage 145, ADR 2050): when members can be here, when someone is on,
// each room's hours and the special days of the next 12 months. A set-up page (S1 to S4), narrow,
// with one Save. Built from .kim/mockups/gym/opening-hours/index.html, screens 1 to 4.
import { isAllHours, say, specialDayDates, specialDayLine, weekLines } from "@composable-os/client";
import type { CoreInput, CoreOutput } from "@composable-os/core";
import { Button } from "@composable-os/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@composable-os/ui/components/card";
import { FieldError, FieldLabel } from "@composable-os/ui/components/field";
import { OptionCard } from "@composable-os/ui/components/option-card";
import { RadioGroup } from "@composable-os/ui/components/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { countryName } from "@composable-os/ui/lib/places";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRightIcon, ClockIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyState, ErrorState } from "#/components/empty-state";
import { PageLayout, SaveBar } from "#/components/layout/page-layout";
import { LocationPick, locationSearch } from "#/components/locations/location-pick";
import {
  ChoiceRow,
  type HoursRow,
  HoursRows,
  rowsOf,
  rowsProblem,
  stretchesOf,
  WeekBars,
} from "#/components/settings/opening-hours";
import { opensWith, read } from "#/lib/page-reads";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

export const Route = createFileRoute("/_app/settings/opening-hours/")({
  staticData: { pageWidth: "narrow", skeleton: "form" },
  validateSearch: locationSearch,
  loaderDeps: ({ search }) => ({ ...search }),
  loader: (page) =>
    opensWith(page, [read("openingHours.get", page.deps), read("location.list", {})]),
  component: OpeningHoursPage,
});

type Hours = CoreOutput<"openingHours.get">;
type Thing = Hours["things"][number];
type Change = CoreInput<"openingHours.set">;

const ALWAYS: HoursRow = {
  id: "always",
  days: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
  from: "00:00",
  to: "00:00",
};

interface Draft {
  /** Null: nobody has chosen yet. */
  kind: "always" | "times" | null;
  open: HoursRow[];
  staffed: HoursRow[];
  region: string | null;
  things: Record<string, { as: Thing["as"]; own: HoursRow[] }>;
}

const keyOf = (thing: { object: string; id: string }) => `${thing.object} ${thing.id}`;

function draftOf(hours: Hours): Draft {
  const always = isAllHours(hours.open);
  return {
    kind: hours.open === null ? null : always ? "always" : "times",
    open: always ? [] : rowsOf(hours.open),
    staffed: rowsOf(hours.staffed),
    region: hours.region?.id ?? null,
    things: Object.fromEntries(
      hours.things.map((t) => [keyOf(t), { as: t.as, own: rowsOf(t.own) }]),
    ),
  };
}

const openOf = (draft: Draft) =>
  draft.kind === "always" ? [ALWAYS] : draft.kind === "times" ? draft.open : [];

/** What the draft changes, for the host; null when it changes nothing. */
function changeOf(hours: Hours, draft: Draft): Change | null {
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const change: Change = {};
  const open = draft.kind === null ? null : stretchesOf(openOf(draft));
  if (!same(open, hours.open)) change.open = open;
  const staffed = stretchesOf(draft.staffed);
  if (!same(staffed, hours.staffed ?? [])) change.staffed = staffed;
  if (draft.region !== (hours.region?.id ?? null)) change.region = draft.region;
  const things = hours.things.flatMap((t) => {
    const now = draft.things[keyOf(t)];
    if (!now) return [];
    const own = stretchesOf(now.own);
    if (now.as === t.as && (now.as !== "own" || same(own, t.own ?? []))) return [];
    return [{ object: t.object, id: t.id, as: now.as, ...(now.as === "own" ? { own } : {}) }];
  });
  if (things.length) change.things = things;
  return Object.keys(change).length ? change : null;
}

/** What stops a save, in words, by the part of the page it is in. */
function problemsOf(hours: Hours, draft: Draft) {
  const things: Record<string, string> = {};
  for (const t of hours.things) {
    const now = draft.things[keyOf(t)];
    if (now?.as !== "own") continue;
    const problem = now.own.length ? rowsProblem(now.own) : `Add the times for ${t.name}.`;
    if (problem) things[keyOf(t)] = problem;
  }
  const open =
    draft.kind === "times"
      ? draft.open.length
        ? rowsProblem(draft.open)
        : say("Add the times {term:customers} can be here.")
      : null;
  return { open, staffed: rowsProblem(draft.staffed), things };
}

function OpeningHoursPage() {
  const { isAdmin } = Route.useRouteContext();
  const { location } = Route.useSearch();
  const hours = useOp("openingHours.get", location ? { location } : {});
  return (
    <PageLayoutFor key={location ?? "main"} hours={hours.data} isAdmin={isAdmin}>
      {hours.isError ? (
        <ErrorState
          title="Opening hours could not be loaded"
          error={hours.error}
          onRetry={() => void hours.refetch()}
        />
      ) : (
        <div className="flex flex-col gap-4" aria-busy="true">
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      )}
    </PageLayoutFor>
  );
}

/** The page once its hours are here; until then its frame around `children`. */
function PageLayoutFor({
  hours,
  isAdmin,
  children,
}: {
  hours: Hours | undefined;
  isAdmin: boolean;
  children: React.ReactNode;
}) {
  if (hours) return <HoursEditor hours={hours} isAdmin={isAdmin} />;
  return (
    <PageLayout title="Opening hours" back={{ to: "/settings", label: "Settings" }}>
      {children}
    </PageLayout>
  );
}

function HoursEditor({ hours, isAdmin }: { hours: Hours; isAdmin: boolean }) {
  const navigate = Route.useNavigate();
  const save = useOpMutation("openingHours.set", { invalidates: ["openingHours."] });
  // Null: nothing changed on this page, so what the host says is shown.
  const [edited, setEdited] = useState<Draft | null>(null);
  const [checked, setChecked] = useState(false);
  const [adding, setAdding] = useState(false);
  const draft = edited ?? draftOf(hours);
  const edit = (change: Partial<Draft>) => setEdited({ ...draft, ...change });
  const change = edited ? changeOf(hours, edited) : null;
  const problems = problemsOf(hours, draft);
  const shown = checked ? problems : { open: null, staffed: null, things: {} };
  const empty = hours.open === null && hours.staffed === null && !edited && !adding;

  // One location's hours at a time. Not while something typed here would be lost.
  const pick = (
    <LocationPick
      value={hours.location.id}
      disabled={change !== null}
      onChange={(id) => void navigate({ search: id ? { location: id } : {}, replace: true })}
    />
  );

  async function onSave() {
    setChecked(true);
    if (!change || problems.open || problems.staffed || Object.keys(problems.things).length) return;
    try {
      await save.mutateAsync({ ...change, location: hours.location.id });
      toast.success("Opening hours saved");
      setEdited(null);
      setChecked(false);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <PageLayout
      title="Opening hours"
      back={{ to: "/settings", label: "Settings" }}
      description={
        empty ? undefined : say("{Term:customers} see these in the app and on your website.")
      }
      footer={
        isAdmin ? (
          <SaveBar dirty={change !== null}>
            <Button
              variant="ghost"
              onClick={() => {
                setEdited(null);
                setChecked(false);
              }}
            >
              Cancel
            </Button>
            <Button onClick={onSave} disabled={save.isPending}>
              {save.isPending ? "Saving…" : "Save"}
            </Button>
          </SaveBar>
        ) : undefined
      }
    >
      {empty ? <div className="pb-4 empty:hidden">{pick}</div> : null}
      {empty ? (
        <EmptyState
          icon={ClockIcon}
          title="No opening hours yet"
          description={say("{Term:customers} see these in the app and on your website.")}
          action={
            isAdmin ? (
              <Button onClick={() => setAdding(true)}>Add opening hours</Button>
            ) : (
              "An admin can add them."
            )
          }
        />
      ) : (
        <div className="flex flex-col gap-4">
          {pick}
          {isAdmin ? null : (
            <p className="text-sm text-muted-foreground">Only admins can change these.</p>
          )}
          <Card>
            <CardHeader>
              <CardTitle>{say("When can {term:customers} be here?")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <RadioGroup
                value={draft.kind ?? ""}
                onValueChange={(kind) => edit({ kind: kind as "always" | "times" })}
                disabled={!isAdmin}
                aria-label={say("When can {term:customers} be here?")}
                className="grid gap-2 sm:grid-cols-2"
              >
                <OptionCard
                  value="always"
                  kind={draft.kind === "always" ? "chosen" : "open"}
                  title="24 hours, every day"
                  line={say("{Term:customers} can come in at any time")}
                />
                <OptionCard
                  value="times"
                  kind={draft.kind === "times" ? "chosen" : "open"}
                  title="Set times"
                  line="Pick the days and hours"
                />
              </RadioGroup>
              {draft.kind === "times" ? (
                <HoursRows
                  label="Open"
                  value={draft.open}
                  onChange={(open) => edit({ open })}
                  disabled={!isAdmin}
                />
              ) : null}
              {shown.open ? <FieldError>{shown.open}</FieldError> : null}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>When is someone on?</CardTitle>
              <CardDescription>Days with no time have nobody on.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <HoursRows
                label="Staffed"
                value={draft.staffed}
                onChange={(staffed) => edit({ staffed })}
                disabled={!isAdmin}
              />
              {shown.staffed ? <FieldError>{shown.staffed}</FieldError> : null}
              <WeekBars open={openOf(draft)} staffed={draft.staffed} />
            </CardContent>
          </Card>
          {hours.things.length ? (
            <ThingsCards
              hours={hours}
              draft={draft}
              problems={shown.things}
              isAdmin={isAdmin}
              onChange={(things) => edit({ things })}
            />
          ) : null}
        </div>
      )}
      <SpecialDays
        hours={hours}
        region={draft.region}
        isAdmin={isAdmin}
        onRegion={(region) => edit({ region })}
      />
    </PageLayout>
  );
}

/** Each kind of thing that keeps hours (rooms), in a card of its own. */
function ThingsCards({
  hours,
  draft,
  problems,
  isAdmin,
  onChange,
}: {
  hours: Hours;
  draft: Draft;
  problems: Record<string, string>;
  isAdmin: boolean;
  onChange: (things: Draft["things"]) => void;
}) {
  const kinds = [...new Set(hours.things.map((t) => t.object))];
  return kinds.map((object) => {
    const things = hours.things.filter((t) => t.object === object);
    return (
      <Card key={object}>
        <CardHeader>
          <CardTitle>{things[0]?.plural}</CardTitle>
        </CardHeader>
        <CardContent className="-my-3 divide-y">
          {things.map((t) => {
            const key = keyOf(t);
            const now = draft.things[key] ?? { as: t.as, own: [] };
            const set = (change: Partial<typeof now>) =>
              onChange({ ...draft.things, [key]: { ...now, ...change } });
            return (
              <div key={key}>
                <ChoiceRow
                  title={t.name}
                  line={now.as === "own" && t.own?.length ? weekLines(t.own).join("; ") : undefined}
                  value={now.as}
                  disabled={!isAdmin}
                  options={[
                    { value: "business", label: say("Same as the {term:business}") },
                    { value: "staffed", label: "Only when staffed" },
                    { value: "own", label: "Its own hours" },
                  ]}
                  onChange={(as) => set({ as })}
                />
                {now.as === "own" ? (
                  <div className="flex flex-col gap-2 pb-3">
                    <HoursRows
                      label={t.name}
                      value={now.own}
                      onChange={(own) => set({ own })}
                      disabled={!isAdmin}
                    />
                    {problems[key] ? <FieldError>{problems[key]}</FieldError> : null}
                  </div>
                ) : null}
              </div>
            );
          })}
        </CardContent>
      </Card>
    );
  });
}

/** The next 12 months: public holidays, and every other day that differs. */
function SpecialDays({
  hours,
  region,
  isAdmin,
  onRegion,
}: {
  hours: Hours;
  region: string | null;
  isAdmin: boolean;
  onRegion: (region: string) => void;
}) {
  const [all, setAll] = useState(false);
  const days = all ? hours.days : hours.days.slice(0, SHORT_LIST);
  const countries = [...new Set(hours.regions.map((r) => r.country))];
  return (
    <Card>
      <CardHeader>
        <CardTitle>Special days</CardTitle>
        <CardDescription>
          Public holidays keep the usual hours until you change them.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <FieldLabel htmlFor="holiday-region">Public holidays for</FieldLabel>
          <Select value={region ?? ""} onValueChange={onRegion} disabled={!isAdmin}>
            <SelectTrigger id="holiday-region" className="w-64 max-md:min-h-11 max-sm:w-full">
              <SelectValue placeholder="Choose where you are" />
            </SelectTrigger>
            <SelectContent>
              {countries.flatMap((country) =>
                hours.regions
                  .filter((r) => r.country === country)
                  .map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      {r.name === countryName(country)
                        ? r.name
                        : `${r.name}, ${countryName(country)}`}
                    </SelectItem>
                  )),
              )}
            </SelectContent>
          </Select>
        </div>
        {days.length ? (
          <ul className="divide-y" aria-label="Special days">
            {days.map((day) => (
              <li key={`${day.date} ${day.name}`}>
                <SpecialDayRow day={day} location={hours.location.id} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No special days in the next 12 months.</p>
        )}
        <div className="flex flex-wrap gap-2">
          {hours.days.length > SHORT_LIST && !all ? (
            <Button
              variant="outline"
              size="sm"
              className="max-md:min-h-11"
              onClick={() => setAll(true)}
            >
              Show all {hours.days.length}
            </Button>
          ) : null}
          {isAdmin ? (
            <Button variant="outline" size="sm" className="max-md:min-h-11" asChild>
              <Link
                to="/settings/opening-hours/$date"
                params={{ date: "new" }}
                search={{ location: hours.location.id }}
              >
                <PlusIcon />
                Add a special day
              </Link>
            </Button>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}

/** How many days the list shows before "Show all". */
const SHORT_LIST = 6;

function SpecialDayRow({ day, location }: { day: Hours["days"][number]; location: string }) {
  const words = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium wrap-break-word">{day.name}</span>
        <span className="block text-sm text-muted-foreground">
          {specialDayDates(day.date, day.until)}
        </span>
      </span>
      <span className="text-sm text-muted-foreground max-sm:basis-full">
        {day.usual ? "Usual hours" : specialDayLine({ ...day, classes: !day.closures.length })}
      </span>
    </>
  );
  // A run of days is a closure made on the timetable, and is changed there.
  if (day.until !== day.date) {
    return (
      <div className="flex min-h-13 flex-wrap items-center gap-x-4 gap-y-1 py-2">
        {words}
        <span className="basis-full text-sm text-muted-foreground">
          Change it on the timetable.
        </span>
      </div>
    );
  }
  return (
    <Link
      to="/settings/opening-hours/$date"
      params={{ date: day.date }}
      search={{ location }}
      className="flex min-h-13 items-center gap-2 rounded-md py-2 hover:bg-accent/50 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4">{words}</span>
      <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
    </Link>
  );
}
