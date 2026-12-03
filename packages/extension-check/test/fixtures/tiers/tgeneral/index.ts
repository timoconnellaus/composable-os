// Broken on purpose: a general pack that requires a domain pack (ADR 0980, stage 78 step 4).
import { defineExtension } from "@composable-os/sdk";

export default defineExtension({
  id: "tgeneral",
  version: "1.0.0",
  contractVersion: 1,
  tier: "general",
  label: "Sessions",
  requires: ["tdomain"],
  objects: {
    session: {
      label: "Session",
      plural: "Sessions",
      titleField: "name",
      fields: { name: { type: "text", label: "Name", required: true } },
    },
  },
});
