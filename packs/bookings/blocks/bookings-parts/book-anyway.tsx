// Booking someone the host warned about (stage 146, ADR 2060): they are on hold, or it is outside
// what they can book. Staff read the host's own sentence in orange, by the button it is about, say
// why, and book them anyway; the reason is kept on the booking. The desk and the week both use it.
import { useId, useState } from "react";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "../ui-alert/alert.tsx";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";

export function BookAnyway({
  warning,
  busy = false,
  onBook,
}: {
  /** The host's sentence. */
  warning: string;
  busy?: boolean;
  onBook: (reason: string) => void;
}) {
  const id = useId();
  const [reason, setReason] = useState("");
  const [missing, setMissing] = useState(false);
  return (
    <Alert variant="warning">
      <AlertTitle className="line-clamp-none">{warning}</AlertTitle>
      <AlertDescription className="w-full justify-items-stretch text-warning-foreground">
        <Field className="gap-2">
          <FieldLabel htmlFor={id}>Why book them anyway?</FieldLabel>
          <Input
            id={id}
            className="bg-background text-foreground max-md:h-11"
            value={reason}
            aria-invalid={missing}
            onChange={(event) => {
              setReason(event.target.value);
              setMissing(false);
            }}
          />
          {missing ? <FieldError>Say why, then book them</FieldError> : null}
        </Field>
      </AlertDescription>
      <AlertAction>
        <Button
          type="button"
          variant="outline"
          className="max-md:h-11"
          disabled={busy}
          onClick={() => (reason.trim() ? onBook(reason.trim()) : setMissing(true))}
        >
          Book anyway
        </Button>
      </AlertAction>
    </Alert>
  );
}
