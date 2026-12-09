// What a preview types into its part's own search box (the parts checks, stage 95): a part that
// keeps what is typed to itself is drawn with words in it by typing them, as a person would.
import { type RefObject, useEffect } from "react";

/** Types `text` into the first input under `ref` once it is drawn. */
export function useTyped(ref: RefObject<HTMLElement | null>, text: string | undefined) {
  useEffect(() => {
    const input = ref.current?.querySelector("input");
    if (!input || !text) return;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    setter?.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }, [ref, text]);
}

/** Presses the first button under `ref` once it is drawn: a popover the part opens itself. */
export function usePressed(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const button = ref.current?.querySelector("button");
    button?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 }));
    button?.click();
  }, [ref]);
}
