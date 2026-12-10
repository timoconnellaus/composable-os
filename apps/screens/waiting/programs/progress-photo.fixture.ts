// The sample data of ProgressPhotoView's frames (design/apps/gym.figcraft#192438), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { ProgressPhotoViewProps } from "./progress-photo.tsx";

export const fixture = {
  /** Frame 192438. */
  main: {
    photosLine: "Week 6 · Mon 7 Dec",
    exerciseName: "Front split",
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
  },
  /** Frame 192546. */
  shared: {
    photosLine: "Week 6 · Mon 7 Dec",
    exerciseName: "Front split",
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
  },
  /** Frame 192654. */
  coachTook: {
    photosLine: "Week 1 · Mon 2 Nov",
    exerciseName: "Standing, front",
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
  },
  /** Frame 193425. */
  deleting: {
    deleteThisPhotoLine: "Week 6 · Mon 7 Dec",
    exerciseName: "Front split",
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
    deleting: true,
  },
} satisfies Record<string, Partial<ProgressPhotoViewProps>>;
