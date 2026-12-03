// A domain pack (ADR 0980), beside the general packs that break the tier rule, as Programs is
// beside Courses in packs/.
import { defineExtension } from "@composable-os/sdk";

export default defineExtension({
  id: "tdomain",
  version: "1.0.0",
  contractVersion: 1,
  tier: "domain",
  label: "Drills",
  objects: {
    drill: {
      label: "Drill",
      plural: "Drills",
      titleField: "name",
      fields: { name: { type: "text", label: "Name", required: true } },
    },
  },
});
