import { createContext, type ReactNode, useContext } from "react";

/** What a part of a tab is handed. */
export interface TabPartContext {
  /** The tab's name, for the way back of a screen the part opens ("Home"). */
  from: string;
  /**
   * Opens a screen over the tab, which draws its own way back (`BackHeader`) and calls `onBack`.
   * The tab is as it was when they come back.
   */
  show: (screen: (onBack: () => void) => ReactNode) => void;
  /** The location the tab is about (stage 168); null or left out: the business has one. */
  location?: string | null;
  /** Opens another tab, and there the thing with this id when one is given. */
  open: (tab: string, at?: string) => void;
}

/** A part another pack puts on a tab: a card or a section under what the tab already holds. */
export interface TabPart {
  key: string;
  render: (context: TabPartContext) => ReactNode;
}

/** The parts of the tab being shown. The app shell gives them. */
export const TabPartsContext = createContext<{
  parts: readonly TabPart[];
  context: TabPartContext;
} | null>(null);

/**
 * Where a tab's own screen draws the parts other packs put on it, in the order the app gives them.
 * Nothing when it has none, or outside the app shell.
 */
export function TabParts() {
  const tab = useContext(TabPartsContext);
  if (!tab) return null;
  return tab.parts.map((part) => <Part key={part.key} part={part} context={tab.context} />);
}

/** Its own component, so a part may use hooks. */
function Part({ part, context }: { part: TabPart; context: TabPartContext }) {
  return part.render(context);
}
