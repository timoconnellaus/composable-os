// The sample data of NewPropertyView's frames (design/apps/trade.figcraft#45652), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { NewPropertyViewProps } from "../../../../packs/jobs/blocks/jobs-properties/new-property-view.tsx";

export const fixture = {
  /** Frame 45652. */
  main: {
    fields: [
      {
        id: "1",
      },
      {
        id: "2",
      },
    ],
    fields2: [
      {
        id: "1",
      },
      {
        id: "2",
      },
      {
        id: "3",
      },
    ],
  },
} satisfies Record<string, Partial<NewPropertyViewProps>>;
