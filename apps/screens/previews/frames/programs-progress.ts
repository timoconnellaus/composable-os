// The sample data of ProgressView's mock-ups: each one's rows and data, in the operation's output
// shape.
import type { ProgressViewProps } from "../../../../packs/programs/blocks/programs-native-progress/progress-view.tsx";

export const fixture = {
  /** Frame 106465. */
  main: {
    since: "Since Mon 3 Aug",
    value: "14 of 16",
    value2: "1 of 3",
    itemRows: [
      {
        id: "1",
        detail: "5 @ 67.5 kg · Tue 8 Dec",
        status: "Up 12.5 kg",
        exerciseName: "Back squat",
        divider: false,
      },
      {
        id: "2",
        detail: "8 @ 60 kg · Tue 8 Dec",
        status: "Up 10 kg",
        exerciseName: "Romanian deadlift",
        divider: true,
      },
      {
        id: "3",
        detail: "32 s · Tue 8 Dec",
        status: "Up 14 s",
        exerciseName: "Chest-to-wall handstand",
        divider: true,
      },
      {
        id: "4",
        detail: "8 reps · Wed 2 Dec",
        status: "Up 3 reps",
        exerciseName: "Ring row",
        divider: true,
      },
    ],
  },
} satisfies Record<string, Partial<ProgressViewProps>>;
