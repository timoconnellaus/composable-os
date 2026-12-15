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
  /** Frame 25059. */
  notCovered: {
    when: "Today, 4:30 to 5:30 pm",
    className: "SPT - Lift & Build",
    value: "Tess Walker",
    value2: "The floor",
    value3: "1 of 4",
    value4: "Classes, not SPT",
    time: "Wed 3:30 pm",
    membershipName: "The Athlete",
    notCovered: true,
  },
  /** Frame 25127. */
  leave: {
    when: "Wed 9 Dec, 5:30 to 6:30 pm",
    className: "Bodyweight",
    value: "Tess Walker",
    value2: "The floor",
    value3: "None of 14",
    value4: "2nd on the waitlist",
    time: "Wed 3:30 pm",
    membershipName: "The Athlete",
    leave: true,
  },
  /** Frame 25195. */
  join: {
    when: "Wed 9 Dec, 5:30 to 6:30 pm",
    className: "Bodyweight",
    value: "Tess Walker",
    value2: "The floor",
    value3: "None of 14",
    value4: "1 waiting",
    membershipName: "The Athlete",
    time: "Wed 3:30 pm",
    join: true,
  },
} satisfies Record<string, Partial<ClassViewProps>>;
