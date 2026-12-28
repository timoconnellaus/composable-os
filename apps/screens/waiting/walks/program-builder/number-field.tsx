// A number typed where it stands, in the one line or in a set's row. Reached, it is picked whole:
// typing goes over it, and a table's own keys work. Enter or a second press puts the cursor in it.
import { Input } from "@composable-os/ui/components/input";
import { Popover, PopoverAnchor, PopoverContent } from "@composable-os/ui/components/popover";
import { cn } from "@composable-os/ui/lib/utils";
import {
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { asTime, KeyBar, keypadOf, type Typed } from "./key-bar.tsx";
import { byTouch } from "./phone.ts";

export function NumberField({
  label,
  typed: kind,
  value,
  example,
  offered,
  hint,
  guide,
  problem,
  read,
  onChange,
  onStep,
  field,
  className,
}: {
  label: string;
  /** What is typed in it, for a phone to show the right keys. */
  typed: Typed;
  value: string;
  /** What could go here, shown grey once the empty field is reached. */
  example?: string;
  /** The number above, shown in the example's place: Enter takes it. */
  offered?: string | undefined;
  /** What to type instead, when what was typed can't be read. */
  hint: string;
  /** Drawn under the field while it is being filled in, in place of the hint. */
  guide?: ((typed: string, wrong: string | undefined) => ReactNode) | undefined;
  /** What is wrong with it already, while it is still being typed. */
  problem?: ((typed: string) => string | undefined) | undefined;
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
  // The cursor is in it, and Escape hasn't closed it.
  const [here, setHere] = useState(false);
  const [editing, setEditing] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const hintId = useId();
  useEffect(() => {
    setText(value);
    setWrong(false);
  }, [value]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: new text drops the pick, so it is made again
  useLayoutEffect(() => {
    if (!editing && document.activeElement === input.current) input.current?.select();
  }, [editing, text]);

  // Not in a field just cleared: Enter there keeps it empty.
  const above = value === "" ? offered : undefined;
  const grey = above || example;
  const said = problem?.(text) ?? (wrong ? hint : undefined);

  const keep = () => {
    const kept = read(text);
    setWrong(kept === null);
    if (kept === null) return false;
    setText(kept);
    setEditing(false);
    if (kept !== value) onChange(kept);
    return true;
  };
  const phone = byTouch();
  /** The next number in the same table or strip. */
  const following = () => {
    const all = [
      ...(input.current
        ?.closest("table, [data-numbers]")
        ?.querySelectorAll<HTMLInputElement>("input") ?? []),
    ];
    return input.current ? all[all.indexOf(input.current) + 1] : undefined;
  };
  const goOn = () => {
    const next = following();
    if (text === "" && above) onChange(above);
    else if (!keep()) return;
    if (next) next.focus();
    else input.current?.blur();
  };
  const type = (next: string) => {
    setText(phone && (kind === "time" || kind === "rest") ? asTime(next) : next);
    setWrong(false);
    setHere(true);
    setEditing(true);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      // The first puts back what stood there and closes the field, the second leaves it.
      e.preventDefault();
      setText(value);
      setWrong(false);
      setEditing(false);
      if (here) setHere(false);
      else e.currentTarget.blur();
    } else if (e.key === "Enter" && here && text === "" && above) {
      e.preventDefault();
      onChange(above);
      onStep?.(1);
    } else if (e.key === "Enter" && !editing) {
      e.preventDefault();
      setHere(true);
      setEditing(true);
      e.currentTarget.setSelectionRange(text.length, text.length);
    } else if (e.key === "Enter" || e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (keep()) onStep?.(e.key === "ArrowUp" ? -1 : 1);
    }
  };
  return (
    <Popover open={said !== undefined || (here && guide !== undefined)}>
      <PopoverAnchor asChild>
        <Input
          ref={input}
          data-field={field}
          data-cell={field ? "" : undefined}
          data-editing={editing || undefined}
          aria-label={label}
          aria-invalid={said !== undefined || undefined}
          aria-describedby={said !== undefined || (here && guide) ? hintId : undefined}
          autoComplete="off"
          value={text}
          placeholder={here && grey ? grey : "–"}
          // The cursor stands before the example, not through the middle of it, and never on a dash.
          style={
            here && grey && text === ""
              ? { textAlign: "left", paddingLeft: `calc(50% - ${grey.length / 2}ch)` }
              : undefined
          }
          inputMode={phone ? keypadOf(kind) : undefined}
          enterKeyHint="next"
          onChange={(e) => type(e.target.value)}
          onFocus={(e) => {
            setHere(true);
            e.currentTarget.select();
          }}
          // The first press picks the whole number, ready to type over.
          onMouseDown={(e) => {
            if (document.activeElement === e.currentTarget) {
              setHere(true);
              setEditing(true);
              return;
            }
            e.preventDefault();
            e.currentTarget.focus();
          }}
          onBlur={() => {
            setHere(false);
            keep();
          }}
          onKeyDown={onKeyDown}
          className={cn(
            "scroll-my-20 border-transparent text-center font-semibold tabular-nums shadow-none placeholder:font-normal focus:placeholder:text-muted-foreground/60 md:text-base",
            // The page a drawing is on turns every cursor on, so this one is told harder.
            !here && "caret-transparent!",
            className,
          )}
        />
      </PopoverAnchor>
      {phone && here ? (
        <KeyBar
          typed={kind}
          last={!following()}
          onKey={(key) => {
            // A dash goes on from the number, even one that is picked whole.
            const from = key === "–" || (key === "X" && editing) ? text : "";
            type(from.replace(/–$/, "") + key);
          }}
          onNext={goOn}
        />
      ) : null}
      <PopoverContent
        id={hintId}
        role={guide ? "note" : "alert"}
        side={guide ? "bottom" : "top"}
        className={guide ? "w-56 p-3" : "w-auto px-3 py-2 text-sm"}
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
      >
        {guide ? guide(text, said) : said}
      </PopoverContent>
    </Popover>
  );
}
