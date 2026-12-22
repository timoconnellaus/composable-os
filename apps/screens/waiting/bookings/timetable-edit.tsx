// The timetable, changed where it stands (the owner, 2026-12-16; .kim/plans/
// 2026-12-16-classes-setup-rethink.md): the agreed week (timetable-the-week) with Add class at the
// foot of each day, a Bookings or Coaches line on each class, a class's menu that changes this class
// or every week, and the Add class sheet (every week or one-off). Weekly classes and the Classes
// list stop being screens. Waits for its build (the Bookings pack's staff timetable).
import { Button } from "@composable-os/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@composable-os/ui/components/dropdown-menu";
import { Field, FieldLabel } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { PageHeader } from "@composable-os/ui/components/page-layout";
import { DayHead, PersonBand, VisitChip } from "@composable-os/ui/components/schedule";
import { Select, SelectTrigger, SelectValue } from "@composable-os/ui/components/select";
import { Separator } from "@composable-os/ui/components/separator";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@composable-os/ui/components/sheet";
import { ToggleGroup, ToggleGroupItem } from "@composable-os/ui/components/toggle-group";
import { CrewWeek, WeekDay, WeekDays, WeekHead } from "@composable-os/ui/components/week";
import { EllipsisIcon, PlusIcon } from "lucide-react";
import { Fragment } from "react";

/** One class in the week: its time, name, and the line under it (bookings or its coach). */
export interface TimetableClass {
  id: string;
  time: string;
  what: string;
  bookings: string;
  coach: string;
  state?: "default" | "attention" | "away";
}

export interface TimetableBand {
  id: string;
  name: string;
  line: string;
  /** A list per day, in the order of `days`. */
  days: TimetableClass[][];
}

export interface TimetableEditViewProps {
  title: string;
  days: { id: string; day: string; load: string; today?: boolean; closed?: string }[];
  bands: TimetableBand[];
  /** The line each class shows under its name. */
  line: "bookings" | "coaches";
  /** The class whose menu is open. */
  menuOn?: string;
  /** The Add class sheet, open on a day. */
  adding?: {
    classType: string;
    repeats: "week" | "once";
    days: string[];
    date: string;
    starts: string;
    length: string;
    area: string;
    capacity: string;
    from: string;
    session?: string;
  } | null;
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function ClassChip({
  c,
  line,
  menu,
  coaches,
}: {
  c: TimetableClass;
  line: string;
  menu: boolean;
  coaches: boolean;
}) {
  const chip = (
    <VisitChip
      className="self-stretch"
      state={coaches && c.state === "attention" ? "attention" : "default"}
      hasWhat
      time={c.time}
      what={c.what}
      where={coaches && c.state === "attention" ? "" : line}
      {...(coaches && c.state === "attention" ? { note: line } : {})}
    />
  );
  if (!menu) return chip;
  return (
    <DropdownMenu open modal={false}>
      <DropdownMenuTrigger asChild>
        <div className="self-stretch">{chip}</div>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60">
        <DropdownMenuItem>Open class</DropdownMenuItem>
        <DropdownMenuItem>Book someone in</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem>Change this class</DropdownMenuItem>
        <DropdownMenuItem>Change every week</DropdownMenuItem>
        <DropdownMenuItem>Open {c.what}</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive">Cancel this class</DropdownMenuItem>
        <DropdownMenuItem variant="destructive">End this weekly class</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function AddClassSheet({ adding }: { adding: NonNullable<TimetableEditViewProps["adding"]> }) {
  const pick = (label: string, value: string, id: string) => (
    <Field className="grid gap-1.5">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select>
        <SelectTrigger id={id} className="h-9 w-full">
          <SelectValue placeholder={value} />
        </SelectTrigger>
      </Select>
    </Field>
  );
  const text = (label: string, value: string, id: string) => (
    <Field className="grid gap-1.5">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input id={id} defaultValue={value} className="h-9" />
    </Field>
  );
  return (
    <Sheet open>
      <SheetContent side="right" showCloseButton>
        <SheetHeader>
          <SheetTitle>Add a class</SheetTitle>
          <SheetDescription>
            {adding.repeats === "week" ? "Every week, from the day you choose" : "One day only"}
          </SheetDescription>
        </SheetHeader>
        <SheetBody>
          <div className="flex flex-col gap-4 self-stretch">
            {pick("Class", adding.classType, "class")}
            <Field className="grid gap-1.5">
              <FieldLabel>Repeats</FieldLabel>
              <ToggleGroup type="single" variant="outline" value={adding.repeats}>
                <ToggleGroupItem value="week">Every week</ToggleGroupItem>
                <ToggleGroupItem value="once">One-off</ToggleGroupItem>
              </ToggleGroup>
            </Field>
            {adding.repeats === "week" ? (
              <Field className="grid gap-1.5">
                <FieldLabel>Days</FieldLabel>
                <ToggleGroup
                  type="multiple"
                  variant="outline"
                  value={adding.days}
                  spacing={1}
                  className="w-full"
                >
                  {WEEKDAYS.map((d) => (
                    <ToggleGroupItem key={d} value={d} className="min-w-0 flex-1 px-0">
                      {d}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </Field>
            ) : (
              text("Date", adding.date, "date")
            )}
            <div className="grid grid-cols-2 gap-3">
              {text("Starts", adding.starts, "starts")}
              {text("Length", adding.length, "length")}
            </div>
            {pick("Area", adding.area, "area")}
            {text("Class capacity", adding.capacity, "capacity")}
            {adding.repeats === "week" ? text("From", adding.from, "from") : null}
            {adding.session ? pick("Session", adding.session, "session") : null}
          </div>
        </SheetBody>
        <SheetFooter>
          <Button className="h-9 w-auto self-stretch">Add class</Button>
          <Button className="h-9 w-auto self-stretch" variant="outline">
            Cancel
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

export function TimetableEditView({
  title,
  days,
  bands,
  line,
  menuOn,
  adding = null,
}: TimetableEditViewProps) {
  return (
    <div className="flex flex-col items-start">
      <PageHeader
        className="self-stretch"
        title={title}
        count={false}
        actions={
          <>
            <Button className="h-9" variant="outline">
              Previous week
            </Button>
            <Button className="h-9" variant="outline">
              Next week
            </Button>
            <Button className="h-9 w-9" variant="outline" size="icon" aria-label="More">
              <EllipsisIcon />
            </Button>
            <Button className="h-9 px-3">
              <PlusIcon />
              Book someone in
            </Button>
          </>
        }
      />
      <div className="flex flex-col items-start gap-0 self-stretch px-6 pt-4 pb-8">
        <ToggleGroup type="single" variant="outline" value={line} className="mb-4">
          <ToggleGroupItem value="bookings">Bookings</ToggleGroupItem>
          <ToggleGroupItem value="coaches">Coaches</ToggleGroupItem>
        </ToggleGroup>
        <WeekHead
          className="self-stretch"
          content={days.map((d) => (
            <DayHead
              key={d.id}
              className="min-w-0 flex-1"
              today={d.today ?? false}
              day={d.day}
              load={d.load}
            />
          ))}
        />
        {bands.map((band) => (
          <Fragment key={band.id}>
            <Separator className="h-px self-stretch" orientation="horizontal" />
            <CrewWeek
              className="self-stretch *:self-stretch w-auto"
              content={
                <>
                  <PersonBand className="self-stretch w-auto" line={band.line} name={band.name} />
                  <WeekDays
                    className="self-stretch"
                    content={days.map((d, i) => (
                      <WeekDay
                        key={d.id}
                        className="min-w-0 flex-1 *:self-stretch"
                        content={
                          d.closed ? (
                            <div className="rounded-md bg-muted px-2 py-3 text-xs text-muted-foreground">
                              {d.closed}
                            </div>
                          ) : (
                            (band.days[i] ?? []).map((c) => (
                              <ClassChip
                                key={c.id}
                                c={c}
                                line={line === "bookings" ? c.bookings : c.coach}
                                menu={menuOn === c.id}
                                coaches={line === "coaches"}
                              />
                            ))
                          )
                        }
                      />
                    ))}
                  />
                </>
              }
            />
          </Fragment>
        ))}
        <Separator className="h-px self-stretch" orientation="horizontal" />
        <WeekDays
          className="self-stretch pt-2"
          content={days.map((d) => (
            <WeekDay
              key={d.id}
              className="min-w-0 flex-1"
              content={
                d.closed ? null : (
                  <Button variant="ghost" size="sm" className="self-start text-muted-foreground">
                    <PlusIcon />
                    Add class
                  </Button>
                )
              }
            />
          ))}
        />
      </div>
      {adding ? <AddClassSheet adding={adding} /> : null}
    </div>
  );
}
