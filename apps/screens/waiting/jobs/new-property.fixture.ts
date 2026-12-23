// The sample data of NewPropertyView's mock-ups: each one's rows and data, in the operation's
// output shape.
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
