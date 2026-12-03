// What a scenario file says: one shared part, where it is written, and the scenarios it is drawn
// in. Each scenario is drawn at every width and in every look the shell has switched on, so a
// scenario is a state worth seeing (empty, long, invalid, busy, 200 rows), not a width or a theme.
import type { ReactNode } from "react";

/** The three layers of shared parts. */
export type Layer = "ui" | "native" | "app";

/** Answers for the operations an app part calls: an output, or a function of the input. */
export type Answers = Record<string, unknown | ((input: never) => unknown)>;

export interface ScenarioOptions {
  /** What the scenario draws. */
  render: () => ReactNode;
  /** Answers to the operations the part calls (app parts): by operation name. */
  answers?: Answers;
  /** The frame's height in pixels when the part draws over the page (a dialog, a sheet, a menu). */
  height?: number;
  /** Only these widths (a phone-only part, say). */
  widths?: readonly number[];
  /** A line under the scenario's name: what to look at. */
  note?: string;
  /** The route the part is drawn at, for parts that read the URL (app parts). */
  path?: string;
}

export type Scenario = (() => ReactNode) | ScenarioOptions;

export interface PartDefinition {
  /** The part's name as people say it: `Button`, `DataTable`. */
  name: string;
  /** The file it is written in, from the repository's root. */
  source: string;
  /** Where it sits in the list: "Actions", "Forms", "Lists"… */
  category: string;
  /** Its scenarios, by name, in the order they are drawn. */
  scenarios: Record<string, Scenario>;
}

export function definePart(part: PartDefinition): PartDefinition {
  return part;
}

export function scenarioOptions(scenario: Scenario): ScenarioOptions {
  return typeof scenario === "function" ? { render: scenario } : scenario;
}
