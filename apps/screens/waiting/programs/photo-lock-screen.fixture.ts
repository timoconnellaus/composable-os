// The sample data of PhotoLockScreenView's frames (design/apps/gym.figcraft#208083), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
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
