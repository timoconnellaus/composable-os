// The sample data of LogSetView's frames (design/apps/gym.figcraft#111236), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { LogSetViewProps } from "../../../../packs/programs/blocks/programs-coach-client/log-set-view.tsx";

export const fixture = {
  /** Frame 111236. */
  main: {
    // The cell being typed in: a change is what opens it.
    setCellSetCell: { onValueChange: () => undefined },
    sessionName: "Lower strength and handstand line",
    setTitle: "Back squat, set 4",
    unit: "kg",
    value: 67.5,
    value2: "5 reps @ 67.5 kg",
    value3: "5 @ 65 kg, Mon 30 Nov",
    value4: "Logged by Tess Walker",
  },
} satisfies Record<string, Partial<LogSetViewProps>>;
