// The sample data of CoachPhotoItemView's frames (design/apps/gym.figcraft#208585), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { CoachPhotoItemViewProps } from "./coach-photo-item.tsx";

export const fixture = {
  /** Frame 208585. */
  main: {
    summary: "Bodyweight · Mon 6:00 am · C4",
    title: "Front split, photo",
    workRows: [
      {
        id: "1",
        title: "Nina Kowalski",
        divider: false,
      },
      {
        id: "2",
        title: "Sam Okafor",
        divider: true,
      },
      {
        id: "3",
        title: "Priya Nair",
        divider: true,
      },
      {
        id: "4",
        title: "Jordan Lee",
        divider: true,
      },
    ],
    sessionName: "Push and planche",
  },
} satisfies Record<string, Partial<CoachPhotoItemViewProps>>;
