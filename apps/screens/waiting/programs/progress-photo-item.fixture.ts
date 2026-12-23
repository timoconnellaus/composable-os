// The sample data of ProgressPhotoItemView's mock-ups: each one's rows and data, in the operation's
// output shape.
import type { ProgressPhotoItemViewProps } from "./progress-photo-item.tsx";

export const fixture = {
  main: {
    exerciseName: "Front split",
    programName: "Lower strength",
    value: "Mon 2 Nov, week 1",
    value2: "Only you, until you share it",
    nativeBackHeaderLine: "Photo · week 6",
    day: "2026-11-02",
    line: "Photo · week 6",
  },
  first: {
    exerciseName: "Front split",
    programName: "Lower strength",
    value: "Mon 2 Nov, week 1",
    value2: "Only you, until you share it",
    first: true,
    day: "2026-11-02",
    line: "Photo · week 6",
  },
  camera: {
    exerciseName: "Front split",
    programName: "Lower strength",
    value: "Mon 2 Nov, week 1",
    value2: "Only you, until you share it",
    camera: true,
    takeYourPhotoLine: "Over your photo of Mon 2 Nov",
    line: "Photo · week 6",
    day: "2026-11-02",
  },
  notSent: {
    exerciseName: "Front split",
    programName: "Lower strength",
    value: "Mon 2 Nov, week 1",
    value2: "Only you, until you share it",
    notSent: true,
    day: "2026-11-02",
    line: "Photo · week 6",
  },
  storageFull: {
    exerciseName: "Front split",
    programName: "Lower strength",
    value: "Mon 2 Nov, week 1",
    value2: "Only you, until you share it",
    storageFull: true,
    day: "2026-11-02",
    line: "Photo · week 6",
  },
} satisfies Record<string, Partial<ProgressPhotoItemViewProps>>;
