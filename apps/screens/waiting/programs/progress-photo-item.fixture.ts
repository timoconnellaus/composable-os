// The sample data of ProgressPhotoItemView's frames (design/apps/gym.figcraft#193027), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { ProgressPhotoItemViewProps } from "./progress-photo-item.tsx";

export const fixture = {
  /** Frame 193027. */
  main: {
    nativeBackHeaderLine: "Photo · week 6",
    exerciseName: "Front split",
    programName: "Lower strength",
    value: "Mon 2 Nov, week 1",
    value2: "Only you, until you share it",
  },
  /** Frame 193127. */
  first: {
    exerciseName: "Front split",
    programName: "Lower strength",
    value: "Mon 2 Nov, week 1",
    value2: "Only you, until you share it",
    first: true,
  },
  /** Frame 193232. */
  camera: {
    takeYourPhotoLine: "Over your photo of Mon 2 Nov",
    exerciseName: "Front split",
    programName: "Lower strength",
    value: "Mon 2 Nov, week 1",
    value2: "Only you, until you share it",
    camera: true,
  },
  /** Frame 193327. */
  notSent: {
    exerciseName: "Front split",
    programName: "Lower strength",
    value: "Mon 2 Nov, week 1",
    value2: "Only you, until you share it",
    notSent: true,
  },
  /** Frame 208912. */
  storageFull: {
    exerciseName: "Front split",
    programName: "Lower strength",
    value: "Mon 2 Nov, week 1",
    value2: "Only you, until you share it",
    storageFull: true,
  },
} satisfies Record<string, Partial<ProgressPhotoItemViewProps>>;
