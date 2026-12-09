// The sample data of AddGoalAppView's frames (design/apps/gym.figcraft#176229), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { AddGoalAppViewProps } from "./add-goal-app.tsx";

export const fixture = {
  /** Frame 176229. */
  main: {
    detail: "Handstand line, Planche",
    detail2: "Freestanding hold, Pull-up",
    detail3: "Back squat, Overhead press",
    detail4: "In your own words",
  },
} satisfies Record<string, Partial<AddGoalAppViewProps>>;
