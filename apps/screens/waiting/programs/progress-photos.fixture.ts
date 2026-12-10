// The sample data of ProgressPhotosView's frames (design/apps/gym.figcraft#191486), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { ProgressPhotosViewProps } from "./progress-photos.tsx";

export const fixture = {
  main: {
    exerciseName: "Front split",
    summary: "Week 1 · Mon 2 Nov",
    summary2: "Week 6 · Mon 7 Dec",
    coachName: "Tess Walker",
    exerciseName2: "Standing, front",
    photoTiles: [
      {
        id: "1",
        summary: "Week 1 · Mon 2 Nov",
      },
      {
        id: "2",
        summary: "Week 6 · Mon 7 Dec",
      },
    ],
  },
  none: {
    exerciseName: "Front split",
    summary: "Week 1 · Mon 2 Nov",
    summary2: "Week 6 · Mon 7 Dec",
    coachName: "Tess Walker",
    exerciseName2: "Standing, front",
    photoTiles: [
      {
        id: "1",
        summary: "Week 1 · Mon 2 Nov",
      },
      {
        id: "2",
        summary: "Week 6 · Mon 7 Dec",
      },
    ],
    none: true,
  },
  one: {
    exerciseName: "Front split",
    summary: "Week 1 · Mon 2 Nov",
    summary2: "Week 6 · Mon 7 Dec",
    coachName: "Tess Walker",
    exerciseName2: "Standing, front",
    photoTiles: [
      {
        id: "1",
        summary: "Week 1 · Mon 2 Nov",
      },
      {
        id: "2",
        summary: "Week 6 · Mon 7 Dec",
      },
    ],
    one: true,
  },
  deleted: {
    exerciseName: "Front split",
    summary: "Week 1 · Mon 2 Nov",
    summary2: "Week 6 · Mon 7 Dec",
    coachName: "Tess Walker",
    exerciseName2: "Standing, front",
    photoTiles: [
      {
        id: "1",
        summary: "Week 1 · Mon 2 Nov",
      },
      {
        id: "2",
        summary: "Week 6 · Mon 7 Dec",
      },
    ],
    deleted: true,
  },
} satisfies Record<string, Partial<ProgressPhotosViewProps>>;
