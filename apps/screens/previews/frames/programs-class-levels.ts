// The sample data of ClassLevelsView's frames (design/apps/gym.figcraft#106461), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { ClassLevelsViewProps } from "../../../../packs/programs/blocks/programs-native-class-today/class-levels-view.tsx";

export const fixture = {
  /** Frame 106461. */
  main: {
    nativeSegmentsSegments: [
      { key: "1", label: "Level 1" },
      { key: "2", label: "Level 2" },
      { key: "3", label: "Level 3" },
    ],
    nativeSegmentsCurrent: "2",
    line: "Today 5:30 pm · Kai Mercer · week 6 of term 4",
    className: "Handstands",
    exerciseName: "Wrists and shoulders",
    nativeRowDetail: "5 min",
    label: "A",
    itemRows: [
      {
        id: "1",
        detail: "4 × 30 s hold",
        status: "Last time 28 s, 30 s, 24 s",
        exerciseName: "Chest-to-wall handstand",
        divider: false,
        hasStatus: true,
      },
      {
        id: "2",
        detail: "4 × 3",
        exerciseName: "Wall walk",
        divider: true,
        hasStatus: false,
      },
    ],
    label2: "B",
    itemRows2: [
      {
        id: "1",
        detail: "3 × 15 s",
        exerciseName: "Tuck planche lean",
        divider: false,
        hasStatus: false,
      },
      {
        id: "2",
        detail: "3 × 30 s",
        status: "Last time 3 × 30 s",
        exerciseName: "Hollow body hold",
        divider: true,
        hasStatus: true,
      },
    ],
    time: "2026-12-07T17:30:00+11:00",
    timeZone: "Australia/Sydney",
    detail: "5 min",
  },
} satisfies Record<string, Partial<ClassLevelsViewProps>>;
