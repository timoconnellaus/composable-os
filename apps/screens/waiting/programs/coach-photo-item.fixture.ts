// The sample data of CoachPhotoItemView's mock-ups: each one's rows and data, in the operation's
// output shape.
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
