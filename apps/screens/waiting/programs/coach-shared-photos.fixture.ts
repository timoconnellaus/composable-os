// The sample data of CoachSharedPhotosView's mock-ups: each one's rows and data, in the operation's
// output shape.
import picture from "./assets/3925389d7a4e3c4b.png";
import type { CoachSharedPhotosViewProps } from "./coach-shared-photos.tsx";

export const fixture = {
  /** Frame 194146. */
  main: {
    clientName: "Nina Kowalski",
    title: "Nina Kowalski, photos",
    count: 2,
    photoRows: [
      {
        id: "1",
        photoTiles: [
          {
            id: "1",
            picture,
            name: "Front split",
            week: "Week 6 · Mon 7 Dec · Nina took it",
          },
          {
            id: "2",
            picture,
            name: "Standing, front",
            week: "Week 1 · Mon 2 Nov · you took it",
          },
        ],
      },
    ],
  },
  /** Frame 194319. */
  none: {
    clientName: "Nina Kowalski",
    count: 0,
    title: "Nina Kowalski, photos",
    photoRows: [],
    none: true,
  },
} satisfies Record<string, Partial<CoachSharedPhotosViewProps>>;
