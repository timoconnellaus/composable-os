// Words edited where they stand, the place a new row goes in a document, and the text that says
// how saving stands.
import { Pressable, type PressProps } from "@composable-os/ui/components/pressable";
import { cn } from "@composable-os/ui/lib/utils";
import type { ReactNode } from "react";

interface InlineEditLookProps {
  size?: "title" | "text";
  state?: "rest" | "editing";
  rootPress?: PressProps;
  value: string;
  valueEdit?: ReactNode;
  className?: string;
}

function InlineEditLook({
  size = "title",
  state = "rest",
  rootPress,
  value,
  valueEdit,
  className,
}: InlineEditLookProps) {
  return (
    <Pressable
      className={cn(
        "flex px-1.5 py-0.5 items-start w-fit rounded-sm",
        // Pressed by a finger: 44 high, past the words, which stay where they are.
        rootPress?.onClick &&
          "relative max-sm:after:absolute max-sm:after:-inset-x-1.5 max-sm:after:-inset-y-3 pointer-coarse:after:absolute pointer-coarse:after:-inset-x-1.5 pointer-coarse:after:-inset-y-3",
        state === "rest" && "hover:border hover:border-border",
        state === "editing" && "bg-background border-2 border-ring",
        className,
      )}
      press={rootPress}
    >
      <span
        className={cn(
          "shrink-0 text-foreground",
          size === "title" && "text-lg font-semibold",
          size === "text" && "text-sm",
        )}
      >
        {valueEdit ?? value}
      </span>
    </Pressable>
  );
}

import { PlusIcon } from "lucide-react";

interface InsertPointLookProps {
  rootPress?: PressProps;
  label: string;
  className?: string;
}

function InsertPointLook({ rootPress, label, className }: InsertPointLookProps) {
  return (
    <Pressable
      className={cn(
        "group flex gap-1.5 px-2 py-1.5 items-center w-fit rounded-sm hover:bg-muted max-sm:min-h-11 pointer-coarse:min-h-11",
        className,
      )}
      press={rootPress}
    >
      <PlusIcon className="size-3.5 shrink-0" />
      <span className="shrink-0 text-[13px] leading-4.5 text-muted-foreground group-hover:text-foreground">
        {label}
      </span>
    </Pressable>
  );
}

import type { ComponentProps } from "react";

export interface StatusTextProps extends Omit<ComponentProps<"div">, "children"> {
  text: string;
  className?: string;
}

export function StatusText({ text, className, ...props }: StatusTextProps) {
  return (
    <div className={cn("flex items-start w-fit", className)} {...props}>
      <span className="shrink-0 text-[13px] leading-4.5 text-muted-foreground">{text}</span>
    </div>
  );
}

// A name pressed and typed in place, and the insert press.
import { useEditInPlace } from "@composable-os/ui/hooks/use-edit-in-place";

export interface InlineEditProps extends Omit<InlineEditLookProps, "rootPress" | "valueEdit"> {
  /** What the words are, for a screen reader and as the field's name: "Program name". */
  label: string;
  /**
   * The words change: they are pressed to type in, Enter or leaving the field keeps what was
   * typed, Escape puts the old words back, and nothing typed keeps the old words. Left out, the
   * words are only read.
   */
  onValueChange?: (value: string) => void;
}

/**
 * Words edited where they stand: a document's title (`size="title"`) or a line of it.
 * `state="editing"` opens it for typing from the start. The edge it gains when pointed at or typed
 * in is drawn outside its place, so the words around it do not move.
 */
export function InlineEdit({
  label,
  onValueChange,
  state = "rest",
  className,
  ...look
}: InlineEditProps) {
  const edit = useEditInPlace({
    value: look.value,
    onValueChange,
    open: state === "editing",
    keepEmpty: false,
  });
  return (
    <InlineEditLook
      {...look}
      state={edit.editing ? "editing" : "rest"}
      className={cn(edit.editing ? "-m-0.5" : "hover:-m-px", className)}
      rootPress={{ "data-slot": "inline-edit", ...(edit.press && { ...edit.press, title: label }) }}
      valueEdit={
        edit.editing ? (
          <input
            {...edit.field}
            aria-label={label}
            size={Math.max(edit.field.value.length, 1)}
            className="field-sizing-content min-w-[1ch] max-w-full bg-transparent outline-none"
          />
        ) : undefined
      }
    />
  );
}

export interface InsertPointProps extends Omit<InsertPointLookProps, "rootPress"> {
  /** Add a row here. */
  onPress?: () => void;
}

/** The place a new row goes in a document: pressed to add one. */
export function InsertPoint({ onPress, ...look }: InsertPointProps) {
  return (
    <InsertPointLook {...look} rootPress={{ "data-slot": "insert-point", onClick: onPress }} />
  );
}
