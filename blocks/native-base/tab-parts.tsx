import { createContext, type ReactNode, useContext } from "react";
import { Screen, ScreenTop } from "./screen.tsx";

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
  /** `above` is given to a part that `fills` the tab: everything else on it. */
  render: (context: TabPartContext, above?: ReactNode) => ReactNode;
  /**
   * A list as long as it likes (a feed), which scrolls the whole tab itself with `ScreenList`: it
   * draws `above`, the tab's title and everything else on it, over its first row. One for a tab.
   */
  fills?: boolean;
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

/**
 * The first screen of a tab other packs put parts on: its title, what is its own, then the parts.
 * Where one of them `fills` the tab, that part scrolls it, with the rest above its first row.
 */
export function TabScreen({ title, children }: { title: string; children: ReactNode }) {
  const tab = useContext(TabPartsContext);
  const filling = tab?.parts.find((part) => part.fills);
  if (!tab || !filling) {
    return (
      <Screen title={title}>
        {children}
        <TabParts />
      </Screen>
    );
  }
  const others = tab.parts.filter((part) => part !== filling);
  return (
    <Part
      part={filling}
      context={tab.context}
      above={
        <ScreenTop title={title}>
          {children}
          {others.map((part) => (
            <Part key={part.key} part={part} context={tab.context} />
          ))}
        </ScreenTop>
      }
    />
  );
}

/** Its own component, so a part may use hooks. */
function Part({
  part,
  context,
  above,
}: {
  part: TabPart;
  context: TabPartContext;
  above?: ReactNode;
}) {
  return part.render(context, above);
}
