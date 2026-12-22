// The sample data of WebsiteMyCodeView's frames (design/apps/gym.figcraft#90146), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import { createElement } from "react";
import type { WebsiteMyCodeViewProps } from "../../../../packs/bookings/blocks/bookings-check-in-code/my-code-view.tsx";

import { patternUrl } from "./check-in-pattern.ts";

// The QR the site draws, as the frame draws it (the app's pattern, exported from the design).
const qr = createElement("img", { src: patternUrl, width: 168, height: 168, alt: "" });

export const fixture = {
  /** Frame 90146. */
  main: {
    summary: "Nina Kowalski · The Athlete",
    code: "482 915",
    seconds: 18,
    qr,
  },
  /** Frame 90147. */
  mainPhone: {
    summary: "Nina Kowalski · The Athlete",
    code: "482 915",
    seconds: 18,
    qr,
  },
} satisfies Record<string, Partial<WebsiteMyCodeViewProps>>;
