// A number typed where it stands, in the one line or in a set's row.
import { Input } from "@composable-os/ui/components/input";
import { Popover, PopoverAnchor, PopoverContent } from "@composable-os/ui/components/popover";
import { cn } from "@composable-os/ui/lib/utils";
import { type KeyboardEvent, useEffect, useId, useState } from "react";

export function NumberField({
  label,
  value,
  hint,
  read,
  onChange,
  onStep,
  field,
  className,
}: {
  label: string;
  value: string;
  /** What to type instead, when what was typed can't be read. */
  hint: string;
  /** What was typed, as it is kept; null when it can't be read. */
  read: (typed: string) => string | null;
  onChange: (value: string) => void;
  /** Up or down from here (the arrow keys and Enter). */
  onStep?: ((by: 1 | -1) => void) | undefined;
  /** The field's column, for a table to find the one above or below. */
  field?: string;
  className?: string;
}) {
  const [text, setText] = useState(value);
  const [wrong, setWrong] = useState(false);
  const hintId = useId();
  useEffect(() => {
    setText(value);
    setWrong(false);
  }, [value]);

  const keep = () => {
    const kept = read(text);
    setWrong(kept === null);
    if (kept === null) return false;
    setText(kept);
    if (kept !== value) onChange(kept);
    return true;
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      setText(value);
      setWrong(false);
    } else if (e.key === "Enter" || e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (keep()) onStep?.(e.key === "ArrowUp" ? -1 : 1);
    }
  };
  return (
    <Popover open={wrong}>
      <PopoverAnchor asChild>
        <Input
          data-field={field}
          aria-label={label}
          aria-invalid={wrong || undefined}
          aria-describedby={wrong ? hintId : undefined}
          autoComplete="off"
          value={text}
          placeholder="–"
          onChange={(e) => {
            setText(e.target.value);
            setWrong(false);
          }}
          onFocus={(e) => e.currentTarget.select()}
          // The first press picks the whole number, ready to type over.
          onMouseDown={(e) => {
            if (document.activeElement === e.currentTarget) return;
            e.preventDefault();
            e.currentTarget.focus();
          }}
          onBlur={keep}
          onKeyDown={onKeyDown}
          className={cn(
            "border-transparent text-center font-semibold tabular-nums shadow-none md:text-base",
            className,
          )}
        />
      </PopoverAnchor>
      <PopoverContent
        id={hintId}
        role="alert"
        side="top"
        className="w-auto px-3 py-2 text-sm"
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
      >
        {hint}
      </PopoverContent>
    </Popover>
  );
}
