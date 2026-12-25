import { createContext, type ReactNode } from "react";

/** What goes around the title at the top of a tab (screen.tsx draws it). */
export interface TabHeadParts {
  /** Across from the title: up to two small controls ("Get in", the chat icon). */
  right?: ReactNode;
  /** Under the title: the switch between a tab's parts (Classes, One to ones, Rooms). */
  under?: ReactNode;
}

/**
 * Given by the app shell, and by a tab made of several parts, to the tab's own first screen: the
 * `Screen` with a title. A screen opened from it starts with `BackHeader` and has neither.
 */
export const TabHead = createContext<TabHeadParts>({});
