// The sample data of VisitsAgreedView's frames (design/apps/trade.figcraft#39553), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { VisitsAgreedViewProps } from "./visits-agreed.tsx";

export const fixture = {
  /** Frame 39553. */
  main: {
    description:
      "Tenant · Cooks River M‑2284 · 104 Illawarra Road, Marrickville · Leak under the bathroom vanity",
    title: "Grace O'Neill",
    phone: "0447 555 126",
    timeZone: "Australia/Sydney",
    when: "Thu 10 Dec, 12 to 2 pm",
    textMessages: [
      {
        id: "1",
        meta: "Mon 7 Dec, 3:20 pm · Delivered",
        text: "Hi Grace, it's Jo from Marsh Plumbing & Gas. Cooks River Realty asked us to fix the leak under your bathroom vanity. Can we come Wed 9 Dec between 12 and 2 pm?",
        from: "us",
      },
      {
        id: "2",
        meta: "Mon 7 Dec, 6:02 pm",
        text: "Hi Jo, I work Wednesdays. Any chance of Thursday?",
        from: "them",
      },
      {
        id: "3",
        meta: "Today, 8:30 am · Delivered",
        text: "No problem. We are already booked at yours Thu 10 Dec between 12 and 2 pm for the shower head. Shall we fix the vanity leak in the same visit?",
        from: "us",
      },
      {
        id: "4",
        meta: "Today, 8:41 am",
        text: "Yes that works, thank you",
        from: "them",
      },
    ],
  },
} satisfies Record<string, Partial<VisitsAgreedViewProps>>;
