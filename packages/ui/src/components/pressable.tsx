import { cn } from "@composable-os/ui/lib/utils";
import type {
  AriaAttributes,
  AriaRole,
  FocusEventHandler,
  KeyboardEventHandler,
  MouseEventHandler,
  ReactNode,
  Ref,
} from "react";

/**
 * What a part's hand-written export gives a layer of its generated look (design/tools/gen.mjs
 * --press): the press and what says it to a screen reader. With `onClick` the layer is a button;
 * without, it is the plain layer and takes only what describes it (`aria-current`, `role`).
 */
export interface PressProps extends AriaAttributes {
  onClick?: MouseEventHandler<HTMLButtonElement> | undefined;
  onFocus?: FocusEventHandler<HTMLButtonElement> | undefined;
  onBlur?: FocusEventHandler<HTMLButtonElement> | undefined;
  onKeyDown?: KeyboardEventHandler<HTMLButtonElement> | undefined;
  disabled?: boolean | undefined;
  ref?: Ref<HTMLButtonElement> | undefined;
  role?: AriaRole | undefined;
  id?: string | undefined;
  title?: string | undefined;
  /** The part's name on its outer element, as every part of packages/ui carries it. */
  "data-slot"?: string | undefined;
  /** Classes after the design's own: where the layer sits, never how it looks. */
  className?: string | undefined;
}

/**
 * A layer of a generated part that may be pressed: a button when its part is given a press, with
 * the focus ring every pressed thing shows; otherwise the plain layer, so a part that is only read
 * holds no button.
 */
export function Pressable({
  press,
  inline = false,
  className,
  children,
}: {
  press?: PressProps | undefined;
  /** The layer is words in a line, not a box. */
  inline?: boolean;
  className?: string | undefined;
  children?: ReactNode;
}) {
  const {
    onClick,
    onFocus,
    onBlur,
    onKeyDown,
    disabled,
    ref,
    className: place,
    ...said
  } = press ?? {};
  if (!onClick) {
    const Layer = inline ? "span" : "div";
    return (
      <Layer className={cn(className, place) || undefined} {...said}>
        {children}
      </Layer>
    );
  }
  return (
    <button
      type="button"
      ref={ref}
      disabled={disabled}
      onClick={onClick}
      onFocus={onFocus}
      onBlur={onBlur}
      onKeyDown={onKeyDown}
      className={cn(
        "text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none",
        className,
        place,
      )}
      {...said}
    >
      {children}
    </button>
  );
}
