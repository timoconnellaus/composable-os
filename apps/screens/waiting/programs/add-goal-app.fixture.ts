// The sample data of AddGoalAppView's mock-ups: each one's rows and data, in the operation's output
// shape.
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
