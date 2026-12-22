// The sample data of CheckInOpenView's frames (design/apps/gym.figcraft#82870), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { CheckInOpenViewProps } from "./check-in-open.tsx";

export const fixture = {
  /** Frame 82870. */
  main: {
    itemRows: [
      {
        id: "1",
        detail: "60 min · Tess Walker",
        status: "2nd on the waitlist",
        title: "Wed 9 Dec, 5:30 pm · Bodyweight",
        divider: false,
      },
      {
        id: "2",
        detail: "60 min · Kai Mercer",
        status: "Booked",
        title: "Thu 10 Dec, 6:00 am · Bodyweight",
        divider: true,
      },
    ],
    action: "Undo",
    message: "You are checked in for Handstands.",
    kicker: "Today",
    line: "5:30 pm · Kai Mercer · Check-in is open",
    className: "Handstands",
    count: "2",
  },
  /** Frame 82872. */
  checkedIn: {
    itemRows: [
      {
        id: "1",
        detail: "60 min · Tess Walker",
        status: "2nd on the waitlist",
        title: "Wed 9 Dec, 5:30 pm · Bodyweight",
        divider: false,
      },
      {
        id: "2",
        detail: "60 min · Kai Mercer",
        status: "Booked",
        title: "Thu 10 Dec, 6:00 am · Bodyweight",
        divider: true,
      },
    ],
    action: "Undo",
    message: "You are checked in for Handstands.",
    nativeNoticeBarMessage: "You are checked in for Handstands.",
    checkedIn: true,
    kicker: "Today",
    line: "5:30 pm · Kai Mercer · Checked in 5:21 pm",
    className: "Handstands",
    count: "2",
  },
} satisfies Record<string, Partial<CheckInOpenViewProps>>;
