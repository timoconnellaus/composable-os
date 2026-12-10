// The sample data of ProgressPhotoItemView's frames (design/apps/gym.figcraft#193027), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { ProgressPhotoItemViewProps } from "./progress-photo-item.tsx";

export const fixture = {
  main: {
    exerciseName: "Front split",
    programName: "Lower strength",
    value: "Mon 2 Nov, week 1",
    value2: "Only you, until you share it",
    nativeBackHeaderLine: "Photo · week 6",
  },
  first: {
    exerciseName: "Front split",
    programName: "Lower strength",
    value: "Mon 2 Nov, week 1",
    value2: "Only you, until you share it",
    first: true,
  },
  camera: {
    exerciseName: "Front split",
    programName: "Lower strength",
    value: "Mon 2 Nov, week 1",
    value2: "Only you, until you share it",
    camera: true,
    takeYourPhotoLine: "Over your photo of Mon 2 Nov",
  },
  notSent: {
    exerciseName: "Front split",
    programName: "Lower strength",
    value: "Mon 2 Nov, week 1",
    value2: "Only you, until you share it",
    notSent: true,
  },
  storageFull: {
    exerciseName: "Front split",
    programName: "Lower strength",
    value: "Mon 2 Nov, week 1",
    value2: "Only you, until you share it",
    storageFull: true,
  },
} satisfies Record<string, Partial<ProgressPhotoItemViewProps>>;
