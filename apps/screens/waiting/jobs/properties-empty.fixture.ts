// The sample data of NoPropertiesView's mock-ups: each one's rows and data, in the operation's
// output shape.
import type { NoPropertiesViewProps } from "./properties-empty.tsx";

export const fixture = {
  /** Frame 45829. */
  main: {},
  /** Frame 46055. */
  mainPhone: {},
} satisfies Record<string, Partial<NoPropertiesViewProps>>;
