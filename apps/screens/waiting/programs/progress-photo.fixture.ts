// The sample data of ProgressPhotoView's frames (design/apps/gym.figcraft#192438), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { ProgressPhotoViewProps } from "./progress-photo.tsx";

export const fixture = {
  main: {
    exerciseName: "Front split",
    coachName: "Tess Walker",
    value: "You",
    value2: "Only you",
    buttons: [
      {
        id: "1",
        shareLabel: "Share with Tess Walker",
      },
      {
        id: "2",
        shareLabel: "Share with Kai Mercer",
      },
    ],
    photosLine: "Week 6 · Mon 7 Dec",
    summary: "Week 6 · Mon 7 Dec",
  },
  shared: {
    exerciseName: "Front split",
    coachName: "Tess Walker",
    value: "You",
    value2: "You and Tess Walker",
    buttons: [
      {
        id: "1",
        shareLabel: "Share with Tess Walker",
      },
      {
        id: "2",
        shareLabel: "Share with Kai Mercer",
      },
    ],
    shared: true,
    photosLine: "Week 6 · Mon 7 Dec",
    summary: "Week 6 · Mon 7 Dec",
  },
  coachTook: {
    exerciseName: "Standing, front",
    coachName: "Tess Walker",
    value: "Tess Walker, in class",
    value2: "You and Tess Walker",
    buttons: [
      {
        id: "1",
        shareLabel: "Share with Tess Walker",
      },
      {
        id: "2",
        shareLabel: "Share with Kai Mercer",
      },
    ],
    coachTook: true,
    photosLine: "Week 1 · Mon 2 Nov",
    summary: "Week 1 · Mon 2 Nov",
  },
  deleting: {
    exerciseName: "Front split",
    value: "You",
    value2: "Only you",
    coachName: "Tess Walker",
    buttons: [
      {
        id: "1",
        shareLabel: "Share with Tess Walker",
      },
      {
        id: "2",
        shareLabel: "Share with Kai Mercer",
      },
    ],
    deleting: true,
    deleteThisPhotoLine: "Week 6 · Mon 7 Dec",
    summary: "Week 6 · Mon 7 Dec",
  },
} satisfies Record<string, Partial<ProgressPhotoViewProps>>;
