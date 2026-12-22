import * as React from "react";

/**
 * Where focus goes when a dialog closes: back to what had it when the dialog opened. Radix gives
 * focus back only to a dialog's own Trigger, and most dialogs here are opened from elsewhere (a
 * page's New button through app state, a shortcut, the command palette), so focus fell to the
 * page and a keyboard user started again from the top (WCAG 2.4.3). Call it in a part that mounts
 * when the dialog opens, and pass the result as the content's `onCloseAutoFocus`. A caller's own
 * handler runs first and may still send focus elsewhere (`preventDefault`); an opener no longer
 * on the page (a menu's item) leaves Radix's own choice.
 */
export function useReturnFocus(onCloseAutoFocus?: (event: Event) => void): (event: Event) => void {
  const [opener] = React.useState(() =>
    typeof document === "undefined" ? null : (document.activeElement as HTMLElement | null),
  );
  return (event: Event) => {
    onCloseAutoFocus?.(event);
    if (event.defaultPrevented) return;
    if (!opener || opener === document.body || !opener.isConnected) return;
    event.preventDefault();
    opener.focus();
  };
}
