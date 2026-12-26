// What to bring, on the website: each thing a class or a one to one needs with the ways to have it
// ("Got grip socks?": I have some, Borrow, Buy), what is good to know, and the house rules for it,
// in that order. The phone's is bookings-native-parts/what-to-bring.tsx, from the same `useBring`:
// it holds no state and no price of its own (ADR 2390). There is no drawing of it on the website;
// it follows the phone's (.kim/mockups/gym/community/, "class").
import type { Bring } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { type ReactNode, useEffect, useId, useRef } from "react";
import { Field, FieldError, FieldLabel, FieldTitle } from "../ui-field/field.tsx";
import { RadioGroup, RadioGroupItem } from "../ui-radio-group/radio-group.tsx";

/** Lines under a heading, each with a sentence more when it has one. */
export function BringLines({
  label,
  lines,
}: {
  label: ReactNode;
  lines: readonly { id: string; rule: string; more: string | null }[];
}) {
  const id = useId();
  return (
    <div className="grid gap-2">
      <FieldTitle id={id}>{label}</FieldTitle>
      <ul aria-labelledby={id} className="divide-y rounded-md border text-sm">
        {lines.map((line) => (
          <li key={line.id} className="grid gap-0.5 px-4 py-3">
            {line.rule}
            {line.more ? <span className="text-muted-foreground">{line.more}</span> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Ask({ ask, pick }: { ask: Bring["asks"][number]; pick: Bring["pick"] }) {
  const id = useId();
  const group = useRef<HTMLDivElement>(null);
  // Pressed to book with this not said: the page goes to it.
  useEffect(() => {
    if (ask.goTo) group.current?.querySelector<HTMLElement>("[role=radio]")?.focus();
  }, [ask.goTo]);
  return (
    <div ref={group} className="grid gap-2">
      <div className="flex flex-wrap justify-between gap-x-4">
        <FieldTitle id={id}>{ask.heading}</FieldTitle>
        {ask.note ? <span className="text-muted-foreground text-sm">{ask.note}</span> : null}
      </div>
      <RadioGroup
        aria-labelledby={id}
        aria-describedby={ask.problem ? `${id}-problem` : undefined}
        aria-invalid={ask.problem ? true : undefined}
        value={ask.choices.find((c) => c.on)?.way ?? ""}
        disabled={!pick}
        onValueChange={(way) => {
          const choice = ask.choices.find((c) => c.way === way);
          if (choice) pick?.(ask.id, choice.way);
        }}
        className="gap-0 divide-y rounded-md border"
      >
        {ask.choices.map((c) => (
          <Field key={c.way} orientation="horizontal" className="min-h-13 px-4">
            <RadioGroupItem id={`${id}-${c.way}`} value={c.way} />
            <FieldLabel
              htmlFor={`${id}-${c.way}`}
              className="flex-1 flex-wrap justify-between gap-x-4 gap-y-0 py-3"
            >
              <span>
                {c.label}
                {c.note ? (
                  <span className="block font-normal text-muted-foreground">{c.note}</span>
                ) : null}
              </span>
              {c.price ? <span className="tabular-nums">{c.price}</span> : null}
            </FieldLabel>
          </Field>
        ))}
      </RadioGroup>
      {ask.problem ? <FieldError id={`${id}-problem`}>{ask.problem}</FieldError> : null}
    </div>
  );
}

export function WhatToBring({ bring }: { bring: Bring }) {
  if (bring.empty) return null;
  return (
    <>
      {bring.problem ? <FieldError>{bring.problem}</FieldError> : null}
      {bring.asks.map((ask) => (
        <Ask key={ask.id} ask={ask} pick={bring.pick} />
      ))}
      {bring.know.length ? (
        <BringLines
          label={t("gym.classes.goodToKnow")}
          lines={bring.know.map((line) => ({ id: line, rule: line, more: null }))}
        />
      ) : null}
      {bring.rules.length ? (
        <BringLines label={t("gym.bring.houseRules")} lines={bring.rules} />
      ) : null}
    </>
  );
}
