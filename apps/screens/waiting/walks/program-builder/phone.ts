// What is different on a phone, and how much of it the keyboard covers.

/** Under md, where pop-ups are drawers. */
export const onPhone = () => matchMedia("(width < 48rem)").matches;

/** How long a drawer takes to go (phone.css). */
export const DOWN = 200; // ms

/** A keypad comes up by touch, whatever the width. */
export const byTouch = () => matchMedia("(pointer: coarse)").matches;

/** Keeps --keyboard at the height the keyboard covers: it doesn't make the page shorter. */
export function followKeyboard() {
  const seen = window.visualViewport;
  if (!seen) return undefined;
  const place = () => {
    // Zooming in makes it smaller too.
    const covered = seen.scale > 1.01 ? 0 : innerHeight - seen.height - seen.offsetTop;
    document.documentElement.style.setProperty("--keyboard", `${Math.max(0, covered)}px`);
  };
  place();
  seen.addEventListener("resize", place);
  seen.addEventListener("scroll", place);
  return () => {
    seen.removeEventListener("resize", place);
    seen.removeEventListener("scroll", place);
  };
}
