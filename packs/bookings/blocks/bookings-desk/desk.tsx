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
import { birthDateErrorWords } from "@composable-os/client";
import type { BookForResult, BookingsHooks } from "@composable-os/pack-bookings/client";
import {
  type AdultAnswer,
  type AdultRefused,
  adultAsk,
  adultRule,
  agedLabel,
  agreeFirstWords,
  classTime,
  todayIn,
  useBring,
  viewerTimeZone,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useState } from "react";
import { WhatToBring } from "../bookings-one-to-one-parts/what-to-bring.tsx";
import { AdultStep } from "../bookings-parts/adult-step.tsx";
import { Button } from "../ui-button/button.tsx";
import { Checkbox } from "../ui-checkbox/checkbox.tsx";
import { Field, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import {
  type AnywayCall,
  type AnywayRule,
  anywayNeedsReason,
  LetPast,
  passAlso,
} from "../ui-let-past/let-past.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { RadioGroup, RadioGroupItem } from "../ui-radio-group/radio-group.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";

type Hooks = Pick<
  BookingsHooks,
  | "useDay"
  | "useBookFor"
  | "useFindPeople"
  | "useAges"
  | "useAddBirthDate"
  | "useWhatToBring"
  | "useChangeGear"
>;

type Refused = Extract<BookForResult, { result: "refused" }>;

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
  const bookFor = bookings.useBookFor();
  const [classId, setClassId] = useState<string>("");
  const [query, setQuery] = useState("");
  const [personId, setPersonId] = useState<string | null>(null);
  const [givenName, setGivenName] = useState("");
  const [familyName, setFamilyName] = useState("");
  const [paidAtDesk, setPaidAtDesk] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [matches, setMatches] = useState<NonNullable<Refused["people"]>>([]);
  // Refused for their age, for want of a date of birth or on hold, or past the gym's booking
  // rules: what staff may go past, and for whom.
  const [aged, setAged] = useState<{
    message: string;
    ages: Refused["ages"] | null;
    /** The rules in the way now, and the call they stopped: with the rules staff already passed. */
    rules: AnywayRule[];
    tried: AnywayCall | undefined;
    confirmNew: boolean;
    chosen: string | null;
    /** Which adult comes with a child, or what must be ticked (stage 167): asked for here. */
    adult: AdultRefused | null;
    comes: AdultAnswer;
  } | null>(null);
  const [ageProblem, setAgeProblem] = useState<string | null>(null);
  const addBirthDate = bookings.useAddBirthDate();
  const found = bookings.useFindPeople({ query });
  const ages = bookings.useAges(
    basicsOnly ? [] : (found.data?.people ?? []).map((person) => person.id),
  );
  // What the class needs, for whoever is chosen. Staff may book without asking.
  const bring = useBring(
    { useState },
    bookings,
    classId ? { classId, ...(personId ? { forPersonId: personId } : {}) } : null,
    {
      who:
        (personId ? found.data?.people.find((p) => p.id === personId)?.name : givenName.trim()) ||
        null,
    },
  );
  if (day.isPending) return <PageSkeleton shape="list" label="the front desk" />;
  if (day.error || !day.data) return <FieldError>We could not load the day.</FieldError>;
  // Only a scheduled class can be booked; the host refuses the others anyway.
  const open = day.data.classes.filter((klass) => klass.state === "scheduled");
  const klass = open.find((one) => one.id === classId);
  const agedOf = (id: string) => {
    const age = ages.data?.ages.find((one) => one.personId === id)?.age;
    // A missing date is only worth saying where the class has ages.
    return age === null && !klass?.ages ? "" : agedLabel(age);
  };
  const submit = async (
    confirmNew = false,
    chosen = personId,
    anyway?: AnywayCall,
    comes: AdultAnswer = {},
  ) => {
    setMessage(null);
    setAgeProblem(null);
    try {
      const done = await bookFor.mutateAsync({
        classId,
        ...(chosen
          ? { personId: chosen }
          : { newPerson: { givenName, ...(familyName ? { familyName } : {}) }, confirmNew }),
        paidAtDesk,
        ...comes,
        ...bring.gear,
        ...(anyway ? { anyway } : {}),
      });
      if (done.result === "confirm") {
        // The gym's own rules (stage 153): the host says which this booking passes.
        setAged({
          message: done.rules.map((rule) => rule.message).join(" "),
          ages: null,
          rules: done.rules.map((rule) => rule.code),
          tried: anyway,
          confirmNew,
          chosen,
          adult: null,
          comes,
        });
        return;
      }
      setAged(null);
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
      const aged =
        done.reason === "ages" || done.reason === "birth_date_needed" ? done.reason : null;
      const rule = done.anyway ?? aged ?? adultRule(done);
      if (rule) {
        setAged({
          message: done.message,
          ages: done.ages ?? null,
          rules: [rule],
          tried: anyway,
          confirmNew,
          chosen,
          adult: adultAsk(done),
          comes,
        });
        return;
      }
      setMessage(done.message);
    } catch (error) {
      setMessage(
        agreeFirstWords(error) ??
          "That did not work. Try again, or check the class and the person.",
      );
    }
  };
  /** Their date of birth, added here; then the booking is tried again by their age. */
  const addDate = async (who: NonNullable<typeof aged>, date: string) => {
    if (!who.ages?.personId) return;
    setAgeProblem(null);
    try {
      await addBirthDate.mutateAsync({ personId: who.ages.personId, birthDate: date });
    } catch (error) {
      setAgeProblem(birthDateErrorWords(error));
      return;
    }
    ages.refetch?.();
    await submit(who.confirmNew, who.chosen, who.tried, who.comes);
  };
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
      <Form
        className="grid grid-cols-1 gap-3"
        aria-label="Book someone in"
        onSubmit={async (event) => {
          event.preventDefault();
          setAged(null);
          await submit();
        }}
      >
        <Field need="required" missing="Choose a class" className="gap-3">
          <FieldLabel htmlFor="desk-class">Class</FieldLabel>
          <Select
            value={classId}
            onValueChange={(id) => {
              setClassId(id);
              setAged(null);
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
              setAged(null);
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
              setAged(null);
            }}
          >
            {found.data.people.map((person) => (
              <Field key={person.id} orientation="horizontal" className="min-h-11">
                <RadioGroupItem id={`desk-person-${person.id}`} value={person.id} />
                <FieldLabel htmlFor={`desk-person-${person.id}`} className="font-normal">
                  {[person.name ?? "No name", agedOf(person.id), person.email]
                    .filter(Boolean)
                    .join(" · ")}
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
        <WhatToBring bring={{ ...bring, know: [], rules: [], empty: !bring.asks.length }} />
        {bring.line ? <p className="text-sm">{bring.line}</p> : null}
        {/* 44 high on a phone (U10): the desk books people in standing up. */}
        {aged ? null : (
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
      {aged ? (
        <LetPast
          message={aged.message}
          birthDate={
            aged.rules.includes("birth_date_needed") && aged.ages?.personId && !basicsOnly
              ? {
                  name: aged.ages.name,
                  action: "Add and book",
                  onAdd: (date) => void addDate(aged, date),
                }
              : null
          }
          reasonNeeded={anywayNeedsReason(aged.tried, aged.rules)}
          problem={ageProblem}
          busy={bookFor.isPending || addBirthDate.isPending}
          onLetPast={(reason) =>
            void submit(
              aged.confirmNew,
              aged.chosen,
              passAlso(aged.tried, aged.rules, reason),
              aged.comes,
            )
          }
        >
          {aged.adult ? (
            <AdultStep
              key={aged.adult.reason}
              inside
              asked={aged.adult}
              busy={bookFor.isPending}
              continueLabel={t("gym.adult.andBook")}
              onAnswer={(answer) =>
                void submit(aged.confirmNew, aged.chosen, aged.tried, { ...aged.comes, ...answer })
              }
            />
          ) : null}
        </LetPast>
      ) : null}
    </section>
  );
}
