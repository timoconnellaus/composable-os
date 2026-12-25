// The sample data of ProgressPhotosView's mock-ups: each one's rows and data, in the operation's
// output shape.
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
