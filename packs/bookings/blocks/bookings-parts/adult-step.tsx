// Which adult is coming with a child (stage 167, ADR 2270; agreed mock-up:
// .kim/mockups/gym/classes/, "who-ava"), and the business's own words to tick, on the website: shown
// when the host refused a booking for want of one. Me, another adult linked to the child, or
// someone else by name; then the booking is tried again with the answer. Who may be named, how many
// children each brings and whether they need a place are the host's.
import {
  type AdultAnswer,
  type AdultGearOf,
  type AdultRefused,
  adultChoices,
  adultLine,
  adultQuestion,
  useAdultGear,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useId, useState } from "react";
import { WhatToBring } from "../bookings-one-to-one-parts/what-to-bring.tsx";
import { Button } from "../ui-button/button.tsx";
import { Checkbox } from "../ui-checkbox/checkbox.tsx";
import { Field, FieldError, FieldLabel, FieldTitle, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { RadioGroup, RadioGroupItem } from "../ui-radio-group/radio-group.tsx";

const SOMEONE_ELSE = "someone-else";

interface StepProps {
  /** What the host still needs. */
  asked: AdultRefused;
  /** While the booking is tried again. */
  busy?: boolean;
  continueLabel?: string;
  onAnswer: (answer: AdultAnswer) => void;
  onCancel?: () => void;
  /** Inside a page that has the host's words already, and may be a form itself (staff). */
  inside?: boolean;
}

/** The adult has a place too: how they have what the class needs (ADR 2271). */
function GearStep({
  asked,
  busy = false,
  continueLabel = t("gym.app.class.book"),
  onAnswer,
  onCancel,
  gear,
}: StepProps & { gear: AdultGearOf }) {
  const { bring, answer } = useAdultGear({ useState }, gear, asked);
  const title = adultQuestion(asked);
  return (
    <Form
      className="grid max-w-sm gap-4"
      aria-label={title}
      onSubmit={(event) => {
        event.preventDefault();
        const said = busy ? null : answer();
        if (said) onAnswer(said);
      }}
    >
      <div className="grid gap-1.5">
        <FieldTitle>{title}</FieldTitle>
        <p className="text-muted-foreground text-sm">{adultLine(asked)}</p>
      </div>
      {bring.data ? (
        <WhatToBring bring={bring} />
      ) : (
        <PageSkeleton inPage shape="form" label="what you need" />
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="max-md:h-11" disabled={busy || !bring.data}>
          {bring.withPrice(continueLabel)}
        </Button>
        {onCancel ? (
          <Button
            type="button"
            variant="outline"
            className="max-md:h-11"
            disabled={busy}
            onClick={onCancel}
          >
            Back
          </Button>
        ) : null}
      </div>
    </Form>
  );
}

export function AdultStep({
  gear,
  ...step
}: StepProps & {
  /** Where the adult can be asked about their own gear too; staff are never asked. */
  gear?: AdultGearOf;
}) {
  if (step.asked.reason === "adult_gear") return gear ? <GearStep gear={gear} {...step} /> : null;
  return <WhoStep {...step} />;
}

function WhoStep({
  asked,
  busy = false,
  continueLabel = t("gym.app.class.book"),
  onAnswer,
  onCancel,
  inside = false,
}: StepProps) {
  const id = useId();
  const choices = adultChoices(asked);
  const [chosen, setChosen] = useState("");
  const [name, setName] = useState("");
  const [ticked, setTicked] = useState(false);
  const [problem, setProblem] = useState<"choose" | "name" | "tick" | null>(null);
  const tick = asked.reason === "tick_needed" ? asked.tick : null;
  // Somebody with no account can't be given a place of their own here.
  const others = asked.place ? [] : [{ personId: SOMEONE_ELSE, name: t("gym.adult.someoneElse") }];
  const line = inside ? null : adultLine(asked);

  function save() {
    if (tick) {
      if (ticked) onAnswer({ ticked: tick });
      else setProblem("tick");
    } else if (!chosen) setProblem("choose");
    else if (chosen !== SOMEONE_ELSE) onAnswer({ adult: { personId: chosen } });
    else if (name.trim()) onAnswer({ adult: { name: name.trim() } });
    else setProblem("name");
  }

  const parts = (
    <>
      <div className="grid gap-1.5">
        <FieldTitle id={id}>{adultQuestion(asked)}</FieldTitle>
        {line ? <p className="text-muted-foreground text-sm">{line}</p> : null}
        {tick ? (
          <Field orientation="horizontal" className="min-h-11">
            <Checkbox
              id={`${id}-tick`}
              checked={ticked}
              onCheckedChange={(on) => {
                setTicked(on === true);
                setProblem(null);
              }}
            />
            <FieldLabel htmlFor={`${id}-tick`} className="font-normal">
              {tick}
            </FieldLabel>
          </Field>
        ) : (
          <RadioGroup
            aria-labelledby={id}
            value={chosen}
            onValueChange={(next) => {
              setChosen(next);
              setProblem(null);
            }}
            className="gap-0 divide-y rounded-md border"
          >
            {[...choices, ...others].map((one) => (
              <Field key={one.personId} orientation="horizontal" className="min-h-11 px-4">
                <RadioGroupItem id={`${id}-${one.personId}`} value={one.personId} />
                <FieldLabel htmlFor={`${id}-${one.personId}`} className="flex-1 py-3">
                  {one.name}
                </FieldLabel>
              </Field>
            ))}
          </RadioGroup>
        )}
        {problem === "tick" ? <FieldError>{t("gym.adult.tickMissing")}</FieldError> : null}
        {problem === "choose" ? <FieldError>{t("gym.adult.choose")}</FieldError> : null}
      </div>
      {!tick && chosen === SOMEONE_ELSE ? (
        <Field>
          <FieldLabel htmlFor={`${id}-name`}>{t("gym.adult.theirName")}</FieldLabel>
          <Input
            id={`${id}-name`}
            className="max-md:h-11"
            maxLength={120}
            autoComplete="off"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setProblem(null);
            }}
            onKeyDown={(event) => {
              if (!inside || event.key !== "Enter") return;
              event.preventDefault();
              if (!busy) save();
            }}
          />
          {problem === "name" ? <FieldError>{t("gym.adult.nameMissing")}</FieldError> : null}
        </Field>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button
          type={inside ? "button" : "submit"}
          className="max-md:h-11"
          disabled={busy}
          onClick={inside ? save : undefined}
        >
          {continueLabel}
        </Button>
        {onCancel ? (
          <Button
            type="button"
            variant="outline"
            className="max-md:h-11"
            disabled={busy}
            onClick={onCancel}
          >
            Back
          </Button>
        ) : null}
      </div>
    </>
  );
  const look = { className: "grid max-w-sm gap-4", "aria-label": adultQuestion(asked) };
  return inside ? (
    <section {...look}>{parts}</section>
  ) : (
    <Form
      {...look}
      onSubmit={(event) => {
        event.preventDefault();
        if (!busy) save();
      }}
    >
      {parts}
    </Form>
  );
}
