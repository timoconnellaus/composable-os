// "Book anyway" (stage 144, ADR 2041; agreed mock-up: .kim/mockups/gym/ages/gym.html, "Book
// someone in"): the host said no to someone, and a person on the staff may let them past it. The
// host's own words in orange, why they are let in, and the button. The reason is optional, but for
// someone on hold or limited in what they can book (stage 146). With no date of
// birth, it is added here and the booking goes on. The host keeps who was let past, what and why.
import { Alert, AlertTitle } from "@composable-os/ui/components/alert";
import { BirthDate } from "@composable-os/ui/components/birth-date";
import { Button } from "@composable-os/ui/components/button";
import { Field, FieldError, FieldLabel } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { cn } from "@composable-os/ui/lib/utils";
import { TriangleAlertIcon } from "lucide-react";
import { type ReactNode, useId, useState } from "react";

/** A rule staff may let someone past (`ANYWAY_RULES` in the SDK). */
export type AnywayRule =
  | "ages"
  | "birth_date_needed"
  | "needs"
  | "person_on_hold"
  | "person_limited"
  | "not_open"
  | "closed"
  | "overlap"
  | "in_row"
  | "most_in_day"
  | "most_at_once"
  | "adult_needed"
  | "adult_full"
  | "adult_place"
  | "tick_needed";

/** What a call carries to go past the rules staff were shown (`anywaySchema` in the SDK). */
export interface AnywayCall {
  rules: AnywayRule[];
  reason?: string;
}

/** The next call: the rules shown before (`tried`, the call just refused) and those shown now. */
export function passAlso(
  tried: AnywayCall | undefined,
  shown: AnywayRule | readonly AnywayRule[],
  reason: string,
): AnywayCall {
  return {
    rules: [...new Set([...(tried?.rules ?? []), ...[shown].flat()])],
    ...(reason ? { reason } : {}),
  };
}

/** Whether going past needs a reason: on hold, or outside what they can book (ADR 2060). */
export function anywayNeedsReason(
  tried: AnywayCall | undefined,
  shown: AnywayRule | readonly AnywayRule[],
): boolean {
  return [...(tried?.rules ?? []), ...[shown].flat()].some(
    (one) => one === "person_on_hold" || one === "person_limited",
  );
}

export interface LetPastProps {
  /** The host's refusal, in its words: "Zoe is 15. Barbell Basics is for 16 and over." */
  message: string;
  /** The button's words. */
  action?: string;
  /** Lets them past; the reason is empty when none is given. */
  onLetPast: (reason: string) => void;
  /** Whose date of birth to add here first, and what adding it does. */
  birthDate?: { name: string | null; action: string; onAdd: (date: string) => void } | null;
  /** What puts it right instead, and its own button: which adult is coming with a child. */
  children?: ReactNode;
  /** They cannot be let past without a reason. */
  reasonNeeded?: boolean;
  /** What went wrong since. */
  problem?: string | null;
  busy?: boolean;
  className?: string;
}

export function LetPast({
  message,
  action = "Book anyway",
  onLetPast,
  birthDate,
  children,
  reasonNeeded = false,
  problem,
  busy,
  className,
}: LetPastProps) {
  const id = useId();
  const [reason, setReason] = useState("");
  const [missing, setMissing] = useState(false);
  const [date, setDate] = useState<string | null>(null);
  return (
    <div className={cn("grid gap-3", className)}>
      <Alert variant="warning">
        <TriangleAlertIcon />
        <AlertTitle className="line-clamp-none">{message}</AlertTitle>
      </Alert>
      {birthDate ? (
        <div className="grid gap-3">
          <BirthDate
            label={birthDate.name ? `Date of birth for ${birthDate.name}` : "Date of birth"}
            onChange={setDate}
          />
          <Button
            type="button"
            className="max-md:h-11"
            disabled={busy || !date}
            onClick={() => date && birthDate.onAdd(date)}
          >
            {birthDate.action}
          </Button>
        </div>
      ) : null}
      {children}
      <Field need={reasonNeeded ? undefined : "optional"} className="gap-1.5">
        <FieldLabel htmlFor={`${id}-reason`}>Why you're letting them in</FieldLabel>
        <Input
          id={`${id}-reason`}
          value={reason}
          maxLength={300}
          autoComplete="off"
          aria-invalid={missing}
          onChange={(event) => {
            setReason(event.target.value);
            setMissing(false);
          }}
        />
        {missing ? <FieldError>Say why, then go ahead</FieldError> : null}
      </Field>
      {problem ? <FieldError>{problem}</FieldError> : null}
      <Button
        type="button"
        variant={birthDate || children ? "outline" : "default"}
        className="max-md:h-11"
        disabled={busy}
        onClick={() =>
          reasonNeeded && !reason.trim() ? setMissing(true) : onLetPast(reason.trim())
        }
      >
        {action}
      </Button>
    </div>
  );
}
