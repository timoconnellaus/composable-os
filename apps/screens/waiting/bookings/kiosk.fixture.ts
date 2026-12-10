// The sample data of KioskView's frames (design/apps/gym.figcraft#89971), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { KioskViewProps } from "./kiosk.tsx";

export const fixture = {
  /** Frame 89971. */
  main: {
    timeZone: "Australia/Sydney",
    time: "2026-12-08T17:26:00+11:00",
    personName: "Nina K.",
    pinDotsEntered: "2",
  },
  /** Frame 89972. */
  notFound: {
    timeZone: "Australia/Sydney",
    time: "2026-12-08T17:26:00+11:00",
    personName: "Nina K.",
    notFound: true,
  },
  /** Frame 89973. */
  off: {
    timeZone: "Australia/Sydney",
    time: "2026-12-08T17:26:00+11:00",
    personName: "Nina K.",
    off: true,
  },
} satisfies Record<string, Partial<KioskViewProps>>;
