// The sample data of CheckInPinView's mock-ups: each one's rows and data, in the operation's output
// shape.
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
