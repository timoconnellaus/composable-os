import { createContext, useContext, useLayoutEffect } from "react";

/** Hides the app's tab bar until what it returns is called. The app shell gives it. */
export const WholeScreen = createContext<(() => () => void) | null>(null);

/**
 * Takes the whole phone while this is drawn (and `on`): a screen opened from a tab, with its own
 * buttons along the foot, hides the app's tab bar. Outside the app shell it does nothing.
 */
export function useWholeScreen(on = true): void {
  const hide = useContext(WholeScreen);
  // Before the phone paints, so the bar is never seen for a moment under the opened screen.
  useLayoutEffect(() => (on && hide ? hide() : undefined), [on, hide]);
}

/**
 * The height the phone keeps at its foot (the home bar, Android's navigation bar), which a sheet
 * leaves clear under what it holds (sheet.tsx). The app shell gives it; 0 outside one.
 */
export const SheetFoot = createContext(0);
