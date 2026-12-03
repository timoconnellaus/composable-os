// Broken on purpose: a general pack that names a domain pack's object outside a part that needs
// it (ADR 0980, stage 78 step 4), without requiring it.
import { defineExtension } from "@composable-os/sdk";

export default defineExtension({
  id: "tnames",
  version: "1.0.0",
  contractVersion: 1,
  tier: "general",
  label: "Notes",
  objects: {
    note: {
      label: "Note",
      plural: "Notes",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name", required: true },
        drill: { type: "relation", label: "Drill", to: "tdomain.drill" },
      },
    },
  },
});
