// A made-up family's question before a class: Leo is 9, and the class wants an adult with under 13s.
import type { AdultRefused } from "@composable-os/pack-bookings/client";

export const whoStays: AdultRefused = {
  reason: "adult_needed",
  message: "Leo is 9. An adult must be with Leo.",
  name: "Leo",
  place: false,
  tick: null,
  adults: [
    { personId: "per_priya", name: "Priya", self: true },
    { personId: "per_sam", name: "Sam", self: false },
  ],
};

export const toTick: AdultRefused = {
  ...whoStays,
  reason: "tick_needed",
  message: "",
  tick: "Leo can swim 50 metres",
};
