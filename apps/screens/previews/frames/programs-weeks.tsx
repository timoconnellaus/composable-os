// The sample data of WeeksView's frames (design/apps/gym.figcraft#160450), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json). The
// grid is drawn by hand (program-editor.tsx's WeeksGrid) from the sample program (programs-sample.ts).
import { weeksGrid } from "@composable-os/pack-programs/client";
import type { ReactNode } from "react";
import { WeeksGrid } from "../../../../packs/programs/blocks/programs-builder/program-editor.tsx";
import type { WeeksViewProps } from "../../../../packs/programs/blocks/programs-builder/weeks-view.tsx";
import { LAYOUT, NAMES } from "./programs-sample.ts";

const noop = () => undefined;

const gridOf = (open: boolean): ReactNode => (
  <WeeksGrid
    layout={LAYOUT}
    grid={weeksGrid(LAYOUT, 0, NAMES)}
    session={0}
    onSession={noop}
    cell={open ? { week: 1, at: { week: 1, session: 0, block: 1, item: 1 } } : null}
    onCell={noop}
    change={noop}
    onOpen={noop}
  />
);

const samples = {
  /** Frame 160450. */
  main: {
    summary: "Draft · saved 2:08 pm",
    summary2: "Class program · Bodyweight classes · Tess Walker",
    programName: "Bodyweight, term 1",
    weeks: "Weeks",
    toCheckItems: [
      {
        id: "1",
        action: "Add sets",
        problem: "Pike compression lift has no sets",
        where: "Week 1, Mon C2",
      },
      {
        id: "2",
        action: "Choose an exercise",
        problem: "“Ring support turn out” is not in the exercise bank",
        where: "Week 1, Wed B3",
      },
    ],
    value: 2,
  },
  /** Frame 160902. */
  cellOpen: {
    summary: "Draft · saved 2:08 pm",
    summary2: "Class program · Bodyweight classes · Tess Walker",
    programName: "Bodyweight, term 1",
    weeks: "Weeks",
    toCheckItems: [
      {
        id: "1",
        action: "Add sets",
        problem: "Pike compression lift has no sets",
        where: "Week 1, Mon C2",
      },
      {
        id: "2",
        action: "Choose an exercise",
        problem: "“Ring support turn out” is not in the exercise bank",
        where: "Week 1, Wed B3",
      },
    ],
    value: 2,
    cellOpen: true,
  },
} satisfies Record<string, Partial<WeeksViewProps>>;

export const fixture = Object.fromEntries(
  Object.entries(samples).map(([state, props]) => [
    state,
    { ...props, planGrid: gridOf(state === "cellOpen"), dropdownMenu: null },
  ]),
) as Record<keyof typeof samples, Partial<WeeksViewProps>>;
