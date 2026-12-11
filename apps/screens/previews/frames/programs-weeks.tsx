// The sample data of WeeksView's frames (design/apps/gym.figcraft#266997), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json). The
// grid is drawn by hand (program-editor.tsx's WeeksGrid) from the sample program (programs-sample.ts).
import { type At, weeksGrid } from "@composable-os/pack-programs/client";
import type { ReactNode } from "react";
import {
  type Filling,
  WeeksGrid,
} from "../../../../packs/programs/blocks/programs-builder/program-editor.tsx";
import type { WeeksViewProps } from "../../../../packs/programs/blocks/programs-builder/weeks-view.tsx";
import { LAYOUT, NAMES } from "./programs-sample.ts";

const noop = () => undefined;

const A1: At = { week: 0, session: 0, block: 0, item: 0 };
const B2: At = { week: 1, session: 0, block: 1, item: 1 };

const gridOf = (state: string): ReactNode => {
  const filling: Filling | null =
    state === "fill" ? { row: "A-A1", at: A1, weeks: [1, 2], rule: "same" } : null;
  return (
    <WeeksGrid
      layout={LAYOUT}
      grid={weeksGrid(LAYOUT, 0, NAMES)}
      session={0}
      onSession={noop}
      cell={state === "cellOpen" ? { week: 1, at: B2 } : null}
      onCell={noop}
      filling={filling}
      onFilling={noop}
      change={noop}
      onOpen={noop}
    />
  );
};

/** Frame 266997 (267616 at 1440, 269657 dark). */
const main = {
  summary: "Draft · saved 2:08 pm",
  count: 2,
  summary2: "Class program · Bodyweight classes · Tess Walker",
  programName: "Bodyweight, term 1",
  weeks: "Weeks",
} satisfies Partial<WeeksViewProps>;

const samples = {
  main,
  /** Frame 249897. */
  cellOpen: { ...main, cellOpen: true },
  /** Frame 250554. */
  fill: { ...main, fill: true },
} satisfies Record<string, Partial<WeeksViewProps>>;

export const fixture = Object.fromEntries(
  Object.entries(samples).map(([state, props]) => [
    state,
    { ...props, planGrid: gridOf(state), dropdownMenu: null },
  ]),
) as Record<keyof typeof samples, Partial<WeeksViewProps>>;
