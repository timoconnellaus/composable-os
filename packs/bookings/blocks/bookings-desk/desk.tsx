// The front desk, for staff (stage 31a): one day's classes, and booking someone into one, a
// member on file or a walk-in. Staff are not bound by the booking windows and limits or by "booked
// by staff only": the host says which of the business's rules a booking passes, and staff go on
// with "Book anyway". A class that was cancelled or is over, the places, one booking per person per class,
// what a booking spends and whether a walk-in is already on file are the host's, and this shows
// its answers.
import type { BookForResult, BookingsHooks, RulePassed } from "@composable-os/pack-bookings/client";
import { classTime, todayIn, viewerTimeZone } from "@composable-os/pack-bookings/client";
import { useState } from "react";
import { BookAnyway } from "../bookings-parts/staff-lines.tsx";
import { Button } from "../ui-button/button.tsx";
import { Checkbox } from "../ui-checkbox/checkbox.tsx";
import { Field, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { RadioGroup, RadioGroupItem } from "../ui-radio-group/radio-group.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";

type Hooks = Pick<BookingsHooks, "useDay" | "useBookFor" | "useFindPeople">;

/**
 * The front desk as the product's admin shows it (stage 47): today in the desk's own zone (the
 * browser's), with a day to choose. The admin passes it nothing but the hooks.
 */
export function FrontDesk({ bookings }: { bookings: Hooks }) {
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
      <Desk bookings={bookings} date={date} timeZone={timeZone} />
    </div>
  );
}

export function Desk({
  bookings,
  date,
  timeZone,
}: {
  bookings: Hooks;
  /** The local date shown, YYYY-MM-DD. */
  date: string;
  /** The gym's zone, e.g. Australia/Sydney. */
  timeZone: string;
}) {
  const day = bookings.useDay({ date, timeZone });
  const bookFor = bookings.useBookFor();
  const [classId, setClassId] = useState<string>("");
  const [query, setQuery] = useState("");
  const [personId, setPersonId] = useState<string | null>(null);
  const [givenName, setGivenName] = useState("");
  const [familyName, setFamilyName] = useState("");
  const [paidAtDesk, setPaidAtDesk] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [matches, setMatches] = useState<
    NonNullable<Extract<BookForResult, { result: "refused" }>["people"]>
  >([]);
  // The rules the last press would pass: shown by the button until staff go on, or change it.
  const [passing, setPassing] = useState<{ rules: RulePassed[]; chosen: string } | null>(null);
  const found = bookings.useFindPeople({ query });
  if (day.isPending) return <p aria-busy="true">Loading the day…</p>;
  if (day.error || !day.data) return <FieldError>We could not load the day.</FieldError>;
  // Only a scheduled class can be booked; the host refuses the others anyway.
  const open = day.data.classes.filter((klass) => klass.state === "scheduled");
  const submit = async (
    confirmNew = false,
    chosen = personId,
    anyway?: { reason?: string | undefined },
  ) => {
    setMessage(null);
    setPassing(null);
    try {
      const done = await bookFor.mutateAsync({
        classId,
        ...(chosen
          ? { personId: chosen }
          : { newPerson: { givenName, ...(familyName ? { familyName } : {}) }, confirmNew }),
        paidAtDesk,
        ...(anyway ? { anyway } : {}),
      });
      if (done.result === "confirm") {
        // Only someone on file has bookings and a plan for a rule to count.
        if (chosen) setPassing({ rules: done.rules, chosen });
        return;
      }
      if (done.result === "booked") {
        setMessage("Booked in.");
        setMatches([]);
        setGivenName("");
        setFamilyName("");
        setPersonId(null);
        setQuery("");
        return;
      }
      if (done.result === "waiting") {
        setMessage(done.message);
        return;
      }
      setMatches(done.people ?? []);
      setMessage(done.message);
    } catch {
      setMessage("That did not work. Try again, or check the class and the person.");
    }
  };
  return (
    <section className="grid grid-cols-1 gap-4" aria-label="Front desk">
      <ul className="grid grid-cols-1 gap-2">
        {day.data.classes.map((klass) => (
          <li key={klass.id} className="flex justify-between gap-4 rounded-md border p-2">
            <span className="min-w-0">
              {klass.title ?? "Class"} · {classTime(klass)}
              {klass.staffOnly ? " · booked by staff" : ""}
            </span>
            {/* Kept on one line: on a phone "12 booked" broke in two under a long class name. */}
            <span className="shrink-0 whitespace-nowrap">
              {klass.booked} booked{klass.state === "scheduled" ? "" : ` · ${klass.state}`}
            </span>
          </li>
        ))}
      </ul>
      <Form
        className="grid grid-cols-1 gap-3"
        aria-label="Book someone in"
        onSubmit={async (event) => {
          event.preventDefault();
          await submit();
        }}
      >
        <Field need="required" missing="Choose a class" className="gap-3">
          <FieldLabel htmlFor="desk-class">Class</FieldLabel>
          <Select
            value={classId}
            onValueChange={(id) => {
              setClassId(id);
              setPassing(null);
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
        <Field className="gap-3">
          <FieldLabel htmlFor="desk-find">Find someone on file</FieldLabel>
          <Input
            id="desk-find"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPersonId(null);
              setPassing(null);
            }}
          />
        </Field>
        {found.data?.people.length ? (
          <RadioGroup
            className="gap-1"
            aria-label="People on file"
            value={personId ?? ""}
            onValueChange={(id) => {
              setPersonId(id);
              setPassing(null);
            }}
          >
            {found.data.people.map((person) => (
              <Field key={person.id} orientation="horizontal" className="min-h-11">
                <RadioGroupItem id={`desk-person-${person.id}`} value={person.id} />
                <FieldLabel htmlFor={`desk-person-${person.id}`} className="font-normal">
                  {person.name ?? "No name"}
                  {person.email ? ` · ${person.email}` : ""}
                </FieldLabel>
              </Field>
            ))}
          </RadioGroup>
        ) : null}
        {personId ? null : (
          <>
            <Field
              need="required"
              missing="Add a first name, or choose someone on file"
              className="gap-2"
            >
              <FieldLabel htmlFor="desk-given">First name (a walk-in)</FieldLabel>
              <Input
                id="desk-given"
                value={givenName}
                onChange={(event) => setGivenName(event.target.value)}
              />
            </Field>
            <Field need="optional" className="gap-2">
              <FieldLabel htmlFor="desk-family">Last name</FieldLabel>
              <Input
                id="desk-family"
                value={familyName}
                onChange={(event) => setFamilyName(event.target.value)}
              />
            </Field>
          </>
        )}
        <Field orientation="horizontal" className="min-h-11">
          <Checkbox
            id="desk-paid"
            checked={paidAtDesk}
            onCheckedChange={(on) => setPaidAtDesk(on === true)}
          />
          <FieldLabel htmlFor="desk-paid" className="font-normal">
            Paid at the desk (spends no membership or pass)
          </FieldLabel>
        </Field>
        {/* 44 high on a phone (U10): the desk books people in standing up. */}
        {passing ? (
          <BookAnyway
            rules={passing.rules}
            busy={bookFor.isPending}
            onAnyway={(reason) => submit(false, passing.chosen, { reason })}
            onBack={() => setPassing(null)}
          />
        ) : (
          <Button type="submit" className="max-md:h-11" disabled={bookFor.isPending}>
            {personId ? "Book them in" : "Book walk-in"}
          </Button>
        )}
        {message ? <p role="status">{message}</p> : null}
        {matches.length ? (
          <section className="grid grid-cols-1 gap-2" aria-label="Already on file">
            {matches.map((person) => (
              <Button
                key={person.id}
                variant="outline"
                type="button"
                className="max-md:h-11"
                onClick={() => submit(false, person.id)}
              >
                Book {person.name}
              </Button>
            ))}
            <Button
              variant="ghost"
              type="button"
              className="max-md:h-11"
              onClick={() => submit(true, null)}
            >
              Someone new: book anyway
            </Button>
          </section>
        ) : null}
      </Form>
    </section>
  );
}
