// A pack with a declared part that needs ptbase (stage 78 step 5): checked against ptbase, which
// `cos ext check` installs first. Its view names a misspelt object, reported at the part. Its
// switchable part is checked too.
import { defineExtension } from "@composable-os/sdk";

export default defineExtension({
  id: "ptuser",
  version: "1.0.0",
  contractVersion: 1,
  label: "Notes",
  objects: {
    note: {
      label: "Note",
      plural: "Notes",
      titleField: "name",
      fields: { name: { type: "text", label: "Name" } },
    },
  },
  parts: {
    visits: {
      label: "Notes about visits",
      description: "A note names the visit it is about.",
      needs: ["ptbase"],
      fields: { note: { visit: { type: "relation", label: "Visit", to: "ptbase.visit" } } },
      views: { visits: { label: "Visits", object: "ptbase.visits" } },
    },
    moods: {
      label: "Moods",
      description: "A note's mood.",
      switchable: true,
      fields: {
        note: {
          mood: {
            type: "select",
            label: "Mood",
            options: [
              { value: "glad", label: "Glad" },
              { value: "glad", label: "Also glad" },
            ],
          },
        },
      },
    },
  },
});
