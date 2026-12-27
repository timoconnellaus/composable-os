// Who can have something, as staff tick it (stage 170, ADR 2300; agreed mock-up:
// .kim/mockups/gym/offers/gym.html, "New offer"): anyone, or any of six kinds of people, and under
// them what each ticked one needs: how long away, which postcodes, which proof, which plans. One
// part for an offer, a plan, a price, a pass and a ticket. It keeps no rule: who fits is the host's.
import { FieldError, FieldLabel } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { ToggleGroup, ToggleGroupItem } from "@composable-os/ui/components/toggle-group";
import { cn } from "@composable-os/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { type ReactNode, useId } from "react";

export type WhoKind = "new" | "returning" | "locals" | "proof" | "families" | "members";

/** What is ticked, and what goes with each tick (`WhoPick` in the client). */
export interface WhoPicked {
  whoCan: WhoKind[];
  /** Months away, as typed. Empty: 1. */
  whoAway: string;
  whoPostcodes: string;
  /** Kinds of proof; empty: any the business takes. */
  whoProofs: string[];
  /** Plans; empty: any. */
  whoPlans: string[];
}

export interface WhoChoice {
  value: string;
  label: string;
}

const KINDS: { value: WhoKind; label: string }[] = [
  { value: "new", label: "New people" },
  { value: "returning", label: "Coming back" },
  { value: "locals", label: "Locals" },
  { value: "proof", label: "People with proof" },
  { value: "families", label: "Families" },
  { value: "members", label: "People on a plan" },
];

export interface WhoPickProps {
  value: WhoPicked;
  onChange: (value: WhoPicked) => void;
  /** The kinds of proof the business takes. */
  proofs: readonly WhoChoice[];
  /** The plans, where the business has them: without any, "People on a plan" is left out. */
  plans?: readonly WhoChoice[];
  /** Where kinds of proof are added, for "People with proof". */
  proofsHref?: string | undefined;
  /** What more a kind asks of this one thing: an offer's percentages for families. */
  extra?: Partial<Record<WhoKind, ReactNode>>;
  /** What is wrong, in words. */
  problem?: string | null;
  disabled?: boolean;
  className?: string;
}

function Chips({
  label,
  choices,
  value,
  onChange,
  disabled,
}: {
  label: string;
  choices: readonly WhoChoice[];
  value: string[];
  onChange: (value: string[]) => void;
  disabled: boolean;
}) {
  return (
    <ToggleGroup
      type="multiple"
      variant="outline"
      spacing={2}
      className="flex-wrap"
      aria-label={label}
      value={value}
      onValueChange={onChange}
      disabled={disabled}
    >
      {choices.map((choice) => (
        <ToggleGroupItem
          key={choice.value}
          value={choice.value}
          className="rounded-full px-3.5 max-md:h-11"
        >
          {value.includes(choice.value) ? <CheckIcon /> : null}
          {choice.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

const ANYONE = "anyone";

export function WhoPick({
  value,
  onChange,
  proofs,
  plans = [],
  proofsHref,
  extra,
  problem,
  disabled = false,
  className,
}: WhoPickProps) {
  const id = useId();
  const on = (kind: WhoKind) => value.whoCan.includes(kind);
  const kinds = KINDS.filter((kind) => kind.value !== "members" || plans.length || on("members"));
  // Said beside its box, not under all the kinds.
  const noPostcode = Boolean(problem) && on("locals") && !value.whoPostcodes.trim();
  const ticked = value.whoCan.length ? value.whoCan : [ANYONE];
  return (
    <div className={cn("flex flex-col items-start gap-3", className)}>
      <Chips
        label="Who can have it"
        choices={[{ value: ANYONE, label: "Anyone" }, ...kinds]}
        value={ticked}
        disabled={disabled}
        onChange={(next) =>
          onChange({
            ...value,
            // "Anyone" pressed, or the last kind taken away: nothing is ticked.
            whoCan:
              next.includes(ANYONE) && value.whoCan.length
                ? []
                : (next.filter((one) => one !== ANYONE) as WhoKind[]),
          })
        }
      />
      {on("new") ? (
        <p className="text-sm text-muted-foreground">
          New people have never had a plan or a pass, or been to a class.
        </p>
      ) : null}
      {on("returning") ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <FieldLabel htmlFor={`${id}-away`} className="font-normal">
            No plan or pass in the last
          </FieldLabel>
          <Input
            id={`${id}-away`}
            className="w-16 max-md:h-11"
            inputMode="numeric"
            autoComplete="off"
            maxLength={3}
            placeholder="1"
            disabled={disabled}
            value={value.whoAway}
            onChange={(event) =>
              onChange({ ...value, whoAway: event.target.value.replace(/\D/g, "") })
            }
          />
          <span>{value.whoAway === "" || value.whoAway === "1" ? "month" : "months"}</span>
        </div>
      ) : null}
      {on("locals") ? (
        <div className="grid w-full max-w-md gap-1.5">
          <FieldLabel htmlFor={`${id}-postcodes`} className="font-normal">
            Live in these postcodes
          </FieldLabel>
          <Input
            id={`${id}-postcodes`}
            className="max-md:h-11"
            autoComplete="off"
            maxLength={2000}
            aria-invalid={noPostcode ? true : undefined}
            disabled={disabled}
            value={value.whoPostcodes}
            onChange={(event) => onChange({ ...value, whoPostcodes: event.target.value })}
          />
          <p className="text-sm text-muted-foreground">Put a comma between them.</p>
          {noPostcode ? <FieldError>{problem}</FieldError> : null}
        </div>
      ) : null}
      {on("proof") ? (
        <div className="grid gap-2">
          <span className="text-sm">
            {proofs.length
              ? value.whoProofs.length
                ? "With any one of these"
                : "With any of these, or pick which"
              : "You take no kinds of proof yet."}
          </span>
          {proofs.length ? (
            <Chips
              label="Which proof"
              choices={proofs}
              value={value.whoProofs}
              disabled={disabled}
              onChange={(whoProofs) => onChange({ ...value, whoProofs })}
            />
          ) : null}
          {proofsHref ? (
            <a
              href={proofsHref}
              className="inline-flex w-fit items-center text-sm font-medium text-primary-ink underline max-md:min-h-11"
            >
              {proofs.length ? "Change the kinds of proof" : "Add a kind of proof"}
            </a>
          ) : null}
        </div>
      ) : null}
      {on("families")
        ? (extra?.families ?? (
            <p className="text-sm text-muted-foreground">
              Families are a parent and the children linked to them.
            </p>
          ))
        : null}
      {on("members") ? (
        <div className="grid gap-2">
          <span className="text-sm">
            {value.whoPlans.length ? "On any one of these plans" : "On any plan, or pick which"}
          </span>
          <Chips
            label="Which plans"
            choices={plans}
            value={value.whoPlans}
            disabled={disabled}
            onChange={(whoPlans) => onChange({ ...value, whoPlans })}
          />
        </div>
      ) : null}
      {problem && !noPostcode ? <FieldError>{problem}</FieldError> : null}
    </div>
  );
}
