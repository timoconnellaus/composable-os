// What the pages of a one to one are built from, for a member on the website and for staff: a page
// with its way back, one choice of a few as tiles, one of a list as rows, and a day's start times.
import { formatClock } from "@composable-os/client";
import { t } from "@composable-os/pack-bookings/messages";
import { ChevronLeftIcon } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef } from "react";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldError, FieldLabel, FieldTitle } from "../ui-field/field.tsx";
import { PageSkeleton, type SkeletonShape } from "../ui-page-skeleton/page-skeleton.tsx";
import { RadioGroup, RadioGroupItem } from "../ui-radio-group/radio-group.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";

export function Page({
  back,
  onBack,
  title,
  line,
  problem,
  children,
}: {
  back: string;
  onBack: () => void;
  title: string;
  line?: string | null;
  problem?: string | null;
  children?: ReactNode;
}) {
  // The page replaces the one before it without a new address: say so, and start at its top.
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <section className="grid max-w-xl gap-5" aria-label={title}>
      <div className="grid justify-items-start gap-1">
        <Button type="button" variant="ghost" className="-ml-3 min-h-11" onClick={onBack}>
          <ChevronLeftIcon aria-hidden />
          {back}
        </Button>
        <h2 ref={heading} tabIndex={-1} className="font-semibold text-xl outline-none">
          {title}
        </h2>
        {line ? <p className="text-muted-foreground text-sm">{line}</p> : null}
      </div>
      {problem ? <FieldError>{problem}</FieldError> : null}
      {children}
    </section>
  );
}

export interface Choice {
  key: string;
  label: string;
  line?: string;
}

/** One of a few, side by side: who it is for, how long. */
export function Tiles({
  label,
  choices,
  chosen,
  onChoose,
}: {
  label: string;
  choices: readonly Choice[];
  chosen: string;
  onChoose: (key: string) => void;
}) {
  const id = useId();
  return (
    <div className="grid gap-2">
      <FieldTitle id={id}>{label}</FieldTitle>
      <ToggleGroup
        type="single"
        variant="outline"
        spacing={2}
        className="flex-wrap"
        aria-labelledby={id}
        value={chosen}
        // One is always chosen: pressing it again changes nothing.
        onValueChange={(next) => next && onChoose(next)}
      >
        {choices.map((c) => (
          <ToggleGroupItem
            key={c.key}
            value={c.key}
            className="h-auto min-h-11 flex-col gap-0 px-4 py-2 data-[state=on]:border-primary"
          >
            {c.label}
            {c.line ? <span className="font-normal text-xs">{c.line}</span> : null}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}

/** One of a list: which coach, what pays. */
export function Rows({
  label,
  choices,
  chosen,
  onChoose,
}: {
  label: string;
  choices: readonly Choice[];
  chosen: string;
  onChoose: (key: string) => void;
}) {
  const id = useId();
  return (
    <div className="grid gap-2">
      <FieldTitle id={id}>{label}</FieldTitle>
      <RadioGroup
        aria-labelledby={id}
        value={chosen}
        onValueChange={onChoose}
        className="gap-0 divide-y rounded-md border"
      >
        {choices.map((c) => (
          <Field key={c.key} orientation="horizontal" className="min-h-13 px-4">
            <RadioGroupItem id={`${id}-${c.key}`} value={c.key} />
            <FieldLabel
              htmlFor={`${id}-${c.key}`}
              className="flex-1 flex-wrap justify-between gap-x-4 gap-y-0 py-3"
            >
              {c.label}
              {c.line ? <span className="font-normal text-muted-foreground">{c.line}</span> : null}
            </FieldLabel>
          </Field>
        ))}
      </RadioGroup>
    </div>
  );
}

/** What is known of one, line by line. */
export function Facts({
  facts,
}: {
  /** `href` makes the value a link: the coach's own page. */
  facts: readonly { label: string; value: string; href?: string | undefined }[];
}) {
  return (
    <dl className="divide-y rounded-md border text-sm">
      {facts
        .filter((fact) => fact.value)
        .map((fact) => (
          <div key={fact.label} className="flex flex-wrap justify-between gap-x-4 px-4 py-3">
            <dt className="text-muted-foreground">{fact.label}</dt>
            <dd className="font-medium">
              {fact.href ? (
                <a href={fact.href} className="underline underline-offset-4">
                  {fact.value}
                </a>
              ) : (
                fact.value
              )}
            </dd>
          </div>
        ))}
    </dl>
  );
}

/** What is drawn until a page's own part has come: lines, unless it is another shape. */
export function Loading({ shape = "list" }: { shape?: SkeletonShape }) {
  return <PageSkeleton inPage shape={shape} />;
}

export function CouldNotLoad({ onAgain }: { onAgain: () => void }) {
  return (
    <div className="grid justify-items-start gap-3">
      <FieldError>{t("gym.oneToOne.offline")}</FieldError>
      <Button type="button" variant="outline" size="touch" onClick={onAgain}>
        {t("gym.oneToOne.tryAgain")}
      </Button>
    </div>
  );
}

/** A day's start times. */
export function Times({
  times,
  zone,
  onPick,
  label,
  disabled = false,
}: {
  times: readonly { startsAt: string }[];
  zone: string | null;
  onPick: (startsAt: string) => void;
  /** The day, for a screen reader. */
  label: string;
  disabled?: boolean;
}) {
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label={label}>
      {times.map((time) => (
        <li key={time.startsAt}>
          <Button
            type="button"
            variant="outline"
            size="touch"
            className="w-full"
            disabled={disabled}
            onClick={() => onPick(time.startsAt)}
          >
            {formatClock(time.startsAt, zone)}
          </Button>
        </li>
      ))}
    </ul>
  );
}
