// The form that books someone into one class (stage 31a): a member on file, or someone new. The front
// desk uses it for any class of the day, and a class's list for a walk-in (stage 173), who is here
// now and is ticked in as well. The host's answers are shown as they come: who may be on file
// already, and what staff may go past, for whom.
import { birthDateErrorWords } from "@composable-os/client";
import type { BookForResult, BookingsHooks } from "@composable-os/pack-bookings/client";
import {
  type AdultAnswer,
  type AdultRefused,
  adultAsk,
  adultRule,
  agedLabel,
  agreeFirstWords,
  useBring,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { type ReactNode, useState } from "react";
import { WhatToBring } from "../bookings-one-to-one-parts/what-to-bring.tsx";
import { AdultStep } from "../bookings-parts/adult-step.tsx";
import { Button } from "../ui-button/button.tsx";
import { Checkbox } from "../ui-checkbox/checkbox.tsx";
import { Field, FieldLabel, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import {
  type AnywayCall,
  type AnywayRule,
  anywayNeedsReason,
  LetPast,
  passAlso,
} from "../ui-let-past/let-past.tsx";
import { RadioGroup, RadioGroupItem } from "../ui-radio-group/radio-group.tsx";

export type BookInHooks = Pick<
  BookingsHooks,
  | "useBookFor"
  | "useFindPeople"
  | "useAges"
  | "useAddBirthDate"
  | "useWhatToBring"
  | "useChangeGear"
>;

type Refused = Extract<BookForResult, { result: "refused" }>;

export function BookIn({
  bookings,
  classId,
  classAges,
  pick,
  walkIn = false,
  basicsOnly = false,
  onBooked,
}: {
  bookings: BookInHooks;
  /** The class; empty until one is chosen. */
  classId: string;
  /** The class's ages in words, where it has them. */
  classAges?: string | null | undefined;
  /** The field that chooses the class; `clear` drops what was asked about the one before. */
  pick?: ((clear: () => void) => ReactNode) | undefined;
  /** They are here: they are ticked in too. */
  walkIn?: boolean;
  basicsOnly?: boolean;
  /** Told whoever was booked, and whether they were ticked in with it. */
  onBooked?: ((name: string, ticked: boolean) => void) | undefined;
}) {
  const bookFor = bookings.useBookFor();
  const [query, setQuery] = useState("");
  const [personId, setPersonId] = useState<string | null>(null);
  const [givenName, setGivenName] = useState("");
  const [familyName, setFamilyName] = useState("");
  // Until it is pressed: the desk's bookings are paid there, and so is a walk-in who is new; one on
  // file spends what they hold.
  const [paid, setPaid] = useState<boolean | null>(null);
  const [phone, setPhone] = useState("");
  const paidFor = (chosen: string | null) => paid ?? (walkIn ? chosen === null : true);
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
  const agedOf = (id: string) => {
    const age = ages.data?.ages.find((one) => one.personId === id)?.age;
    // A missing date is only worth saying where the class has ages.
    return age === null && !classAges ? "" : agedLabel(age);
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
          : {
              newPerson: {
                givenName,
                ...(familyName ? { familyName } : {}),
                ...(phone.trim() ? { phone: phone.trim() } : {}),
              },
              confirmNew,
            }),
        paidAtDesk: paidFor(chosen),
        ...(walkIn ? { walkIn: true } : {}),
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
        const name =
          (chosen
            ? [...(found.data?.people ?? []), ...matches].find((one) => one.id === chosen)?.name
            : [givenName, familyName].filter(Boolean).join(" ")) ?? "They";
        onBooked?.(name, done.ticked === true);
        setMessage("Booked in.");
        setMatches([]);
        setPhone("");
        setPaid(null);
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
    <>
      <Form
        className="grid grid-cols-1 gap-3"
        aria-label={walkIn ? t("gym.roll.addWalkIn") : "Book someone in"}
        onSubmit={async (event) => {
          event.preventDefault();
          setAged(null);
          await submit();
        }}
      >
        {pick?.(() => setAged(null))}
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
              <FieldLabel htmlFor="desk-given">
                {walkIn ? t("gym.roll.firstName") : "First name (a walk-in)"}
              </FieldLabel>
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
            {walkIn ? (
              <Field need="optional" className="gap-2">
                <FieldLabel htmlFor="desk-phone">{t("gym.roll.phone")}</FieldLabel>
                <Input
                  id="desk-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="off"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                />
              </Field>
            ) : null}
          </>
        )}
        <Field orientation="horizontal" className="min-h-11">
          <Checkbox
            id="desk-paid"
            checked={paidFor(personId)}
            onCheckedChange={(on) => setPaid(on === true)}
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
            {walkIn ? t("gym.roll.addThem") : personId ? "Book them in" : "Book walk-in"}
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
    </>
  );
}
