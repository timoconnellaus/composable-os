// A promo code, typed beside a price (stage 170, ADR 2302): a link until it is wanted, then a box and
// what the host said of it. What it takes off, and whether another offer is better, is the host's;
// the price beside it is asked for again with the code.
import { type CodeAnswer, codeWords } from "@composable-os/client";
import { PlusIcon } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";

export function PromoCode({
  value,
  answer,
  busy = false,
  onChange,
}: {
  /** The code in use; null: none. */
  value: string | null;
  /** What the host said of it, once it has. */
  answer: CodeAnswer | null;
  busy?: boolean;
  onChange: (code: string | null) => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(value !== null);
  const [typed, setTyped] = useState(value ?? "");
  if (!open) {
    return (
      <Button
        type="button"
        variant="ghost"
        className="-ml-3 w-fit max-md:h-11"
        onClick={() => setOpen(true)}
      >
        <PlusIcon />
        Promo code
      </Button>
    );
  }
  const apply = () => onChange(typed.trim() || null);
  return (
    <Field className="gap-1.5">
      <FieldLabel htmlFor={id}>Promo code</FieldLabel>
      <div className="flex gap-2">
        <Input
          id={id}
          className="uppercase max-md:h-11"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={64}
          aria-invalid={value && answer === "not_valid" ? true : undefined}
          value={typed}
          onChange={(event) => {
            setTyped(event.target.value);
            // One changed is not the one that was priced.
            if (value !== null) onChange(null);
          }}
          // In a checkout's form, Enter uses the code: it does not pay.
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            apply();
          }}
        />
        <Button
          type="button"
          variant="outline"
          className="max-md:h-11"
          disabled={busy || !typed.trim()}
          onClick={apply}
        >
          Use it
        </Button>
      </div>
      {value && answer === "not_valid" ? (
        <FieldError>{codeWords(answer)}</FieldError>
      ) : value && answer ? (
        <p role="status" className="text-sm">
          {codeWords(answer)}
        </p>
      ) : null}
    </Field>
  );
}
