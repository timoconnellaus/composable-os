// The sample data of MyCodeView's frames (design/apps/gym.figcraft#82871), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import { createElement } from "react";
import type { MyCodeViewProps } from "../../../../packs/bookings/blocks/bookings-native-check-in/my-code-view.tsx";
import { patternUrl } from "./check-in-pattern.ts";

// The QR the app draws, as the frame draws it (its pattern, exported from the design).
const pattern = createElement("img", { src: patternUrl, width: 168, height: 168, alt: "" });

export const fixture = {
  /** Frame 82871. */
  main: {
    texts: [
      {
        id: "1",
        code: "482 915",
        size: "title",
        tone: "default",
      },
      {
        id: "2",
        code: "New code in 18 seconds",
        size: "small",
        tone: "muted",
      },
    ],
    detail: "Set",
    pattern,
    bookingsLine: "5:30 pm Handstands",
  },
  /** Frame 82873. */
  noSignal: {
    texts: [
      {
        id: "1",
        code: "482 915",
        size: "title",
        tone: "default",
      },
      {
        id: "2",
        code: "New code in 18 seconds",
        size: "small",
        tone: "muted",
      },
    ],
    detail: "Set",
    pattern,
    bookingsLine: "5:30 pm Handstands",
    noSignal: true,
  },
} satisfies Record<string, Partial<MyCodeViewProps>>;
