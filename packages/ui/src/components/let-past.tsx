// "Book anyway" (stage 144, ADR 2041; agreed mock-up: .kim/mockups/gym/ages/gym.html, "Book
// someone in"): the host said no to someone, and a person on the staff may let them past it. The
// host's own words in orange, why they are let in (optional), and the button. With no date of
// birth, it is added here and the booking goes on. The host keeps who was let past, what and why.
import { Alert, AlertTitle } from "@composable-os/ui/components/alert";
import { BirthDate } from "@composable-os/ui/components/birth-date";
import { Button } from "@composable-os/ui/components/button";
import { Field, FieldError, FieldLabel } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { cn } from "@composable-os/ui/lib/utils";
import { TriangleAlertIcon } from "lucide-react";
import { useId, useState } from "react";

export interface LetPastProps {
  /** The host's refusal, in its words: "Zoe is 15. Barbell Basics is for 16 and over." */
  message: string;
  /** The button's words. */
  action?: string;
  /** Lets them past; the reason is empty when none is given. */
  onLetPast: (reason: string) => void;
  /** Whose date of birth to add here first, and what adding it does. */
  birthDate?: { name: string | null; action: string; onAdd: (date: string) => void } | null;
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
  problem,
  busy,
  className,
}: LetPastProps) {
  const id = useId();
  const [reason, setReason] = useState("");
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
      <Field need="optional" className="gap-1.5">
        <FieldLabel htmlFor={`${id}-reason`}>Why you're letting them in</FieldLabel>
        <Input
          id={`${id}-reason`}
          value={reason}
          maxLength={300}
          autoComplete="off"
          onChange={(event) => setReason(event.target.value)}
        />
      </Field>
      {problem ? <FieldError>{problem}</FieldError> : null}
      <Button
        type="button"
        variant={birthDate ? "outline" : "default"}
        className="max-md:h-11"
        disabled={busy}
        onClick={() => onLetPast(reason.trim())}
      >
        {action}
      </Button>
    </div>
  );
}
