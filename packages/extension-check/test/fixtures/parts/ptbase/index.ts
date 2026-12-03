// The pack ptuser's part needs (stage 78 step 5), beside it as Programs is beside Courses in packs/.
import { defineExtension } from "@composable-os/sdk";

export default defineExtension({
  id: "ptbase",
  version: "1.0.0",
  contractVersion: 1,
  label: "Visits",
  objects: {
    visit: {
      label: "Visit",
      plural: "Visits",
      titleField: "name",
      fields: { name: { type: "text", label: "Name" } },
    },
  },
});
