// The sample data of ClassView's frames (design/apps/gym.figcraft#24991), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { ClassViewProps } from "../../../../packs/bookings/blocks/bookings-native-timetable/class-view.tsx";

export const fixture = {
  /** Frame 24991. */
  main: {
    className: "Lift & Build",
    classesLine: "Today, 6:30 to 7:30 pm",
    value: "Tess Walker",
    value2: "The floor",
    value3: "5 of 14",
    value4: "Until 2:30 pm today",
    membershipName: "The Athlete",
    when: "Today, 6:30 to 7:30 pm",
  },
} satisfies Record<string, Partial<ClassViewProps>>;
