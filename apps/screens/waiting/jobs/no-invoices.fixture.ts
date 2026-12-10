// The sample data of NoInvoicesView's frames (design/apps/trade.figcraft#63965), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { NoInvoicesViewProps } from "./no-invoices.tsx";

export const fixture = {
  /** Frame 63965. */
  main: {},
  /** Frame 64191. */
  mainPhone: {},
} satisfies Record<string, Partial<NoInvoicesViewProps>>;
