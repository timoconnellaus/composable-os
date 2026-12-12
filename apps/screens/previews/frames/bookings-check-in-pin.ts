// The sample data of CheckInPinView's frames (design/apps/gym.figcraft#82875), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { CheckInPinViewProps } from "../../../../packs/bookings/blocks/bookings-native-check-in/pin-view.tsx";

export const fixture = {
  /** Frame 82875. */
  main: {
    count: 10,
    pinDotsEntered: "2",
  },
  /** Frame 82876. */
  turnedOff: {
    count: 10,
    pinDotsEntered: "0",
    turnedOff: true,
  },
} satisfies Record<string, Partial<CheckInPinViewProps>>;
