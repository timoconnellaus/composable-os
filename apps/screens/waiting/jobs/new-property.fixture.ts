// The sample data of NewPropertyView's frames (design/apps/trade.figcraft#45652), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { NewPropertyViewProps } from "./new-property.tsx";

export const fixture = {
  /** Frame 45652. */
  main: {
    pageCount: "8",
    address: "9 Terminus Street, Petersham NSW 2049",
    agency: "Belle & Hart Real Estate",
    placeholder: "04",
  },
} satisfies Record<string, Partial<NewPropertyViewProps>>;
