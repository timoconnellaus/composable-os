// The answers a person picks rather than types, as the form block draws them: an option as a
// rounded button that turns dark with a tick, and Yes and No joined in one control beside their
// words. Each is still a real radio or tick box stretched over what is drawn, so the keyboard, a
// screen reader and the form's own checks see what they always did.
import { CheckIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Checkbox } from "../ui-checkbox/checkbox.tsx";
import { FieldLabel } from "../ui-field/field.tsx";
import { RadioGroup, RadioGroupItem } from "../ui-radio-group/radio-group.tsx";

export interface Option {
  value: string | number | boolean;
  label: string;
}

/** The control, over the whole of what is drawn for it. */
const over = "absolute inset-0 aspect-auto size-full cursor-pointer rounded-[inherit] opacity-0";
const ring = "has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50";
const chosenLook =
  "has-[[data-state=checked]]:border-foreground has-[[data-state=checked]]:bg-foreground has-[[data-state=checked]]:text-background";
const wrongLook = "has-[[aria-invalid=true]]:border-destructive";

/** The options of a choice, of one or of several. */
export function Chips({
  id,
  options,
  several,
  chosen,
  invalid,
  onPick,
}: {
  id: string;
  options: Option[];
  several: boolean;
  chosen: (value: Option["value"]) => boolean;
  invalid: boolean | undefined;
  onPick: (value: Option["value"], on: boolean) => void;
}) {
  const chip = (option: Option, i: number, control: ReactNode) => (
    <FieldLabel
      key={String(option.value)}
      htmlFor={`${id}-${i}`}
      className={`relative flex min-h-11 max-w-full items-center gap-1.5 rounded-[1.375rem] border border-input px-4 py-2 font-normal ${ring} ${chosenLook} ${wrongLook}`}
    >
      {control}
      {chosen(option.value) ? <CheckIcon aria-hidden="true" className="size-4 shrink-0" /> : null}
      <span className="min-w-0 break-words">{option.label}</span>
    </FieldLabel>
  );
  if (several) {
    return (
      <div className="flex flex-wrap gap-2">
        {options.map((option, i) =>
          chip(
            option,
            i,
            <Checkbox
              id={`${id}-${i}`}
              className={over}
              checked={chosen(option.value)}
              aria-invalid={invalid}
              onCheckedChange={(on) => onPick(option.value, on === true)}
            />,
          ),
        )}
      </div>
    );
  }
  return (
    <OneOf options={options} chosen={chosen} onPick={onPick} className="flex flex-wrap gap-2">
      {(option, i) =>
        chip(
          option,
          i,
          <RadioGroupItem
            id={`${id}-${i}`}
            className={over}
            value={String(i)}
            aria-invalid={invalid}
          />,
        )
      }
    </OneOf>
  );
}

/**
 * Yes and No, neither chosen until the person chooses: one control of two halves, beside its words.
 */
export function YesOrNo({
  id,
  words,
  help,
  chosen,
  invalid,
  onPick,
}: {
  id: string;
  words: ReactNode;
  help: ReactNode;
  chosen: (value: Option["value"]) => boolean;
  invalid: boolean | undefined;
  onPick: (value: Option["value"], on: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="grid min-w-0 gap-1">
        <span id={`${id}-words`} className="whitespace-pre-line text-sm font-medium">
          {words}
        </span>
        {help}
      </div>
      <OneOf
        options={YES_NO}
        chosen={chosen}
        onPick={onPick}
        className="flex shrink-0 gap-0"
        labelledBy={`${id}-words`}
      >
        {(option, i) => (
          <FieldLabel
            key={option.label}
            htmlFor={`${id}-${i}`}
            className={`relative flex h-11 min-w-14 items-center justify-center border border-input px-3 font-normal has-[:focus-visible]:z-10 ${i ? "-ml-px rounded-r-md" : "rounded-l-md"} ${ring} ${chosenLook} ${wrongLook}`}
          >
            <RadioGroupItem
              id={`${id}-${i}`}
              className={over}
              value={String(i)}
              aria-invalid={invalid}
            />
            {option.label}
          </FieldLabel>
        )}
      </OneOf>
    </div>
  );
}

const YES_NO: Option[] = [
  { value: true, label: "Yes" },
  { value: false, label: "No" },
];

/**
 * A choice of one. The options' values are words, numbers or yes and no: the group holds which one
 * by its place in the list.
 */
export function OneOf({
  options,
  chosen,
  onPick,
  className,
  labelledBy,
  children,
}: {
  options: Option[];
  chosen: (value: Option["value"]) => boolean;
  onPick: (value: Option["value"], on: boolean) => void;
  className: string;
  labelledBy?: string;
  children: (option: Option, at: number) => ReactNode;
}) {
  return (
    <RadioGroup
      className={className}
      {...(labelledBy ? { "aria-labelledby": labelledBy } : {})}
      value={String(options.findIndex((option) => chosen(option.value)))}
      onValueChange={(at) => {
        const option = options[Number(at)];
        if (option) onPick(option.value, true);
      }}
    >
      {options.map(children)}
    </RadioGroup>
  );
}
