import type { ChangeEvent, FocusEvent, KeyboardEvent, RefCallback } from "react";
import { useCallback, useEffect, useRef, useState } from "react";

/**
 * What typing over a value comes to when the person is done: the new value to keep, or null when
 * nothing changes (the same words, or nothing typed where an empty value is not kept).
 */
export function editOutcome(before: string, typed: string, keepEmpty: boolean): string | null {
  const after = typed.trim();
  if (after === before.trim()) return null;
  if (!after && !keepEmpty) return null;
  return after;
}

/**
 * A value edited where it stands (InlineEdit, SetCell): pressed, it becomes a field holding what
 * it showed; Enter or leaving the field keeps what was typed, Escape puts the old value back, and
 * the press takes the focus again when the keyboard closed the field. Without `onValueChange`
 * there is no press and the value is only read.
 */
export function useEditInPlace({
  value,
  onValueChange,
  open = false,
  keepEmpty = true,
}: {
  value: string;
  onValueChange?: ((value: string) => void) | undefined;
  /** Open for typing from the start. */
  open?: boolean;
  /** Whether clearing the field is a value to keep (a number taken out) or a slip (a name). */
  keepEmpty?: boolean;
}) {
  const [editing, setEditing] = useState(open);
  const [typed, setTyped] = useState(value);
  // Escape leaves the field too: what was typed is then not kept.
  const dropped = useRef(false);
  // The keyboard closed the field: the press it came from takes the focus back.
  const refocus = useRef(false);
  const button = useRef<HTMLButtonElement | null>(null);
  // Pressed open, the field holds its words selected, ready to be typed over; opened from the
  // start (a new row being named), it holds them as they are.
  const selects = useRef(false);

  const start = useCallback(() => {
    dropped.current = false;
    selects.current = true;
    setTyped(value);
    setEditing(true);
  }, [value]);

  const finish = useCallback(
    (keep: boolean) => {
      setEditing(false);
      if (!keep) return;
      const after = editOutcome(value, typed, keepEmpty);
      if (after !== null) onValueChange?.(after);
    },
    [value, typed, keepEmpty, onValueChange],
  );

  useEffect(() => {
    if (editing || !refocus.current) return;
    refocus.current = false;
    button.current?.focus();
  }, [editing]);

  const focusField: RefCallback<HTMLInputElement> = useCallback((el) => {
    if (!el || document.activeElement === el) return;
    el.focus();
    if (selects.current) el.select();
    selects.current = false;
  }, []);

  return {
    editing,
    /** The press that opens the field; undefined when the value is only read. */
    press: onValueChange && !editing ? { onClick: start, ref: button } : undefined,
    /** The field's own props: spread them on the input. */
    field: {
      ref: focusField,
      value: typed,
      onChange: (event: ChangeEvent<HTMLInputElement>) => setTyped(event.target.value),
      onBlur: (_event: FocusEvent<HTMLInputElement>) => {
        const keep = !dropped.current;
        dropped.current = false;
        finish(keep);
      },
      onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key !== "Enter" && event.key !== "Escape") return;
        event.preventDefault();
        dropped.current = event.key === "Escape";
        refocus.current = true;
        event.currentTarget.blur();
      },
    },
  };
}
