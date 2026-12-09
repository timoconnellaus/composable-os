// The sample data of LogSetView's frames (design/apps/gym.figcraft#111236), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { LogSetViewProps } from "../../../../packs/programs/blocks/programs-coach-client/log-set-view.tsx";

export const fixture = {
  /** Frame 111236. */
  main: {
    sessionName: "Lower strength and handstand line",
    clientName: "Nina Kowalski",
    setTitle: "Back squat, set 4",
    reps: "5",
    unit: "kg",
    load: 67.5,
    rpe: "8",
    value: "5 reps @ 67.5 kg",
    value2: "5 @ 65 kg, Mon 30 Nov",
    firstName: "Nina",
    value3: "Logged by Tess Walker",
    n: 4,
  },
} satisfies Record<string, Partial<LogSetViewProps>>;
