import { cn } from "@composable-os/ui/lib/utils";
import type {
  AriaAttributes,
  AriaRole,
  ComponentProps,
  ElementType,
  FocusEventHandler,
  KeyboardEventHandler,
  MouseEventHandler,
  ReactNode,
  Ref,
} from "react";

/**
 * What a part's hand-written export gives a layer of its generated look (design/tools/gen.mjs
 * --press): the press and what says it to a screen reader. With `href` the layer is a link, drawn
 * with the caller's `link` component (the app's router link; an anchor without); with `onClick`
 * and no `href` it is a button; with neither, it is the plain layer and takes only what
 * describes it (`aria-current`, `role`).
 */
export interface PressProps extends AriaAttributes {
  /** Where the layer goes: it is a link then. */
  href?: string | undefined;
  /** The component a link is drawn with (the app's router link); an anchor when left out. */
  link?: ElementType<ComponentProps<"a">> | undefined;
  /** A test id and the like. */
  [key: `data-${string}`]: string | undefined;
  onClick?: MouseEventHandler<HTMLButtonElement> | undefined;
  onFocus?: FocusEventHandler<HTMLButtonElement> | undefined;
  onBlur?: FocusEventHandler<HTMLButtonElement> | undefined;
  onKeyDown?: KeyboardEventHandler<HTMLButtonElement> | undefined;
  disabled?: boolean | undefined;
  ref?: Ref<HTMLButtonElement> | undefined;
  role?: AriaRole | undefined;
  /** -1 for a press the pointer alone makes, where the keyboard has another way to the same. */
  tabIndex?: number | undefined;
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
    href,
    link: Link = "a",
    onClick,
    onFocus,
    onBlur,
    onKeyDown,
    disabled,
    ref,
    className: place,
    ...said
  } = press ?? {};
  if (href !== undefined) {
    return (
      <Link
        href={href}
        // The same handler on a link: it reads nothing a button's event has and a link's lacks.
        onClick={onClick as MouseEventHandler<HTMLElement> | undefined}
        className={cn(
          "text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
          className,
          place,
        )}
        {...said}
      >
        {children}
      </Link>
    );
  }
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
