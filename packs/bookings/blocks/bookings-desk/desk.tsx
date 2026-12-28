// The front desk, for staff (stage 31a): one day's classes, and booking someone into one, a
// member on file or a walk-in. Staff are not bound by the booking windows and limits or by "booked
// by staff only": the host says which of the business's rules a booking passes, and staff go on
// with "Book anyway". A class that was cancelled or is over, the places, one booking per person per class,
// what a booking spends and whether a walk-in is already on file are the host's, and this shows
// its answers.
//
// Someone outside the class's ages, or with no date of birth where it has them, is not booked at
// the first press (stage 144; agreed mock-up: .kim/mockups/gym/ages/gym.html, "Book someone in"):
// the host's sentence is shown in orange, and staff add the date or book them anyway. Someone on
// hold, or booked into what they are limited from, the same way, with a reason (stage 146).
import type { BookingsHooks } from "@composable-os/pack-bookings/client";
import { classTime, todayIn, viewerTimeZone } from "@composable-os/pack-bookings/client";
import { useState } from "react";
import { Field, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { BookIn, type BookInHooks } from "./book-in.tsx";

type Hooks = Pick<BookingsHooks, "useDay"> & BookInHooks;

/**
 * The front desk as the product's admin shows it (stage 47): today in the desk's own zone (the
 * browser's), with a day to choose. The admin passes it the hooks, and whether the reader sees a
 * person's basics only.
 */
export function FrontDesk({ bookings, basicsOnly }: { bookings: Hooks; basicsOnly?: boolean }) {
  const timeZone = viewerTimeZone();
  const [date, setDate] = useState(() => todayIn(timeZone));
  return (
    <div className="grid grid-cols-1 gap-4">
      <Field className="max-w-xs gap-1">
        <FieldLabel htmlFor="desk-date">Day</FieldLabel>
        <Input
          id="desk-date"
          type="date"
          value={date}
          onChange={(event) => {
            if (event.target.value) setDate(event.target.value);
          }}
        />
      </Field>
      <Desk bookings={bookings} date={date} timeZone={timeZone} basicsOnly={basicsOnly} />
    </div>
  );
}

export function Desk({
  bookings,
  date,
  timeZone,
  basicsOnly = false,
}: {
  bookings: Hooks;
  /** The local date shown, YYYY-MM-DD. */
  date: string;
  /** The gym's zone, e.g. Australia/Sydney. */
  timeZone: string;
  /** Reads a person's basics only (a coach): no ages are asked for, and no date is added here. */
  basicsOnly?: boolean;
}) {
  const day = bookings.useDay({ date, timeZone });
  const [classId, setClassId] = useState<string>("");
  if (day.isPending) return <PageSkeleton shape="list" label="the front desk" />;
  if (day.error || !day.data) return <FieldError>We could not load the day.</FieldError>;
  // Only a scheduled class can be booked; the host refuses the others anyway.
  const open = day.data.classes.filter((klass) => klass.state === "scheduled");
  const klass = open.find((one) => one.id === classId);
  return (
    <section className="grid grid-cols-1 gap-4" aria-label="Front desk">
      <ul className="grid grid-cols-1 gap-2">
        {day.data.classes.map((klass) => (
          <li key={klass.id} className="flex justify-between gap-4 rounded-md border p-2">
            <span className="min-w-0">
              {klass.title ?? "Class"} · {classTime(klass)}
              {klass.ages ? ` · ${klass.ages}` : ""}
              {klass.staffOnly ? " · booked by staff" : ""}
            </span>
            {/* Kept on one line: on a phone "12 booked" broke in two under a long class name. */}
            <span className="shrink-0 whitespace-nowrap">
              {klass.booked} booked{klass.state === "scheduled" ? "" : ` · ${klass.state}`}
            </span>
          </li>
        ))}
      </ul>
      <BookIn
        bookings={bookings}
        classId={classId}
        classAges={klass?.ages}
        basicsOnly={basicsOnly}
        pick={(clear) => (
          <Field need="required" missing="Choose a class" className="gap-3">
            <FieldLabel htmlFor="desk-class">Class</FieldLabel>
            <Select
              value={classId}
              onValueChange={(id) => {
                setClassId(id);
                clear();
              }}
            >
              <SelectTrigger id="desk-class">
                <SelectValue placeholder="Choose a class" />
              </SelectTrigger>
              <SelectContent>
                {open.map((klass) => (
                  <SelectItem key={klass.id} value={klass.id}>
                    {klass.title ?? "Class"} · {classTime(klass)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        )}
      />
    </section>
  );
}
