// Dummy data the date of birth previews share: a parent asked for their child's.
import type { AgeRefusal } from "@composable-os/client";

export const leosDate: AgeRefusal & { personId: string } = {
  rule: "birth_date_needed",
  message: "Little Movers is for ages 6 to 12. Add Leo's date of birth to book.",
  personId: "p_11",
  name: "Leo",
  self: false,
  title: "Little Movers",
  words: "Ages 6 to 12",
  signIn: false,
};
