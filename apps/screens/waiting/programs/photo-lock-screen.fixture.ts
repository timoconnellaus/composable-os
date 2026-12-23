// The sample data of PhotoLockScreenView's mock-ups: each one's rows and data, in the operation's
// output shape.
import type { PhotoLockScreenViewProps } from "./photo-lock-screen.tsx";

export const fixture = {
  /** Frame 208083. */
  main: {
    text: "2026-12-07",
    business: "Ghetto Movement",
    name: "Nina Kowalski",
    pose: "Front split",
    coachName: "Tess Walker",
  },
  /** Frame 208968. */
  coachShared: {
    text: "2026-12-07",
    business: "Ghetto Movement",
    coachName: "Tess Walker",
    name: "Nina Kowalski",
    pose: "Front split",
    coachShared: true,
  },
} satisfies Record<string, Partial<PhotoLockScreenViewProps>>;
