// The sample data of SentTransferView's frames (design/apps/trade.figcraft#122082), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { SentTransferViewProps } from "./sent-transfer.tsx";

export const fixture = {
  /** Frame 122082. */
  main: {
    when: "today 4:10 pm",
    person: "Priya Shah",
    title: "Van 1 to Van 3",
    stockRows: [
      {
        id: "1",
        detail: "Length",
        quantity: "1",
        title: "Copper tube 15 mm, 3 m",
        divider: false,
      },
      {
        id: "2",
        detail: "Length",
        quantity: "1",
        title: "Copper tube 20 mm, 3 m",
        divider: true,
      },
    ],
  },
} satisfies Record<string, Partial<SentTransferViewProps>>;
