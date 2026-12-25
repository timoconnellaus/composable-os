// A date of birth asked for in place (stage 144, ADR 2041), for a web block that books, buys or
// joins: shown when the host refused the call for want of one (`birth_date_needed`). The member
// gives their own, or their child's, once; then the caller tries again and carries on. What was
// chosen is in this component's memory only, never the URL or storage. Who may give whose, and
// what the ages then say, are the host's.
import {
  type AgeRefusal,
  birthDateErrorWords,
  forgetAfter,
  whyBirthDate,
} from "@composable-os/client";
import { useState } from "react";
import { BirthDate } from "../ui-birth-date/birth-date.tsx";
import { Button } from "../ui-button/button.tsx";
import { FieldError, Form } from "../ui-field/field.tsx";

/** The hook that keeps the date, as the client of the pack that asks has it. */
export interface BirthDateHooks {
  useGiveBirthDate(): {
    mutateAsync(input: { birthDate: string; personId?: string | undefined }): Promise<unknown>;
    reset?: () => void;
  };
}

export function BirthDateStep({
  asked,
  hooks,
  continueLabel = "Continue",
  onGiven,
  onCancel,
}: {
  /** The host's refusal: whose date it needs, and for what. */
  asked: AgeRefusal & { personId: string };
  hooks: BirthDateHooks;
  continueLabel?: string;
  /** It is kept: the caller tries again. */
  onGiven: () => void;
  onCancel: () => void;
}) {
  const give = hooks.useGiveBirthDate();
  const [date, setDate] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function save() {
    if (!date) {
      setProblem("Choose the day, month and year");
      return;
    }
    setProblem(null);
    setBusy(true);
    try {
      await forgetAfter(give, {
        birthDate: date,
        ...(asked.self ? {} : { personId: asked.personId }),
      });
      onGiven();
    } catch (error) {
      setProblem(birthDateErrorWords(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Form
      className="grid max-w-sm gap-4"
      aria-label="Date of birth"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <div className="grid gap-1.5">
        <BirthDate
          label={asked.self || !asked.name ? "Your date of birth" : `${asked.name}'s date of birth`}
          onChange={(next) => {
            setDate(next);
            setProblem(null);
          }}
        />
        <p className="text-sm text-muted-foreground">{whyBirthDate(asked)}</p>
        {problem ? <FieldError>{problem}</FieldError> : null}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="max-md:h-11" disabled={busy}>
          {continueLabel}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="max-md:h-11"
          disabled={busy}
          onClick={onCancel}
        >
          Back
        </Button>
      </div>
    </Form>
  );
}
