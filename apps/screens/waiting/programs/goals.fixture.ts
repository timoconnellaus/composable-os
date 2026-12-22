// The sample data of GoalsView's frames (design/apps/gym.figcraft#176228), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { GoalsViewProps } from "./goals.tsx";

export const fixture = {
  /** Frame 176228. */
  main: {
    steps: [
      {
        id: "1",
        state: "done",
      },
      {
        id: "2",
        state: "current",
      },
      {
        id: "3",
        state: "planned",
      },
      {
        id: "4",
        state: "planned",
      },
    ],
    facts: "Heel pulls, step 2 of 4 · with Tess",
    title: "Freestanding handstand, 30 s",
    facts2: "67.5 kg · with Tess",
    title2: "Back squat, 80 kg for 5",
    facts3: "Hands 20 cm from the floor · your own",
    exerciseName: "Pancake, chest to the floor",
  },
} satisfies Record<string, Partial<GoalsViewProps>>;
