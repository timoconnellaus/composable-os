// The Daily checklists pack's words (stage 86 Part H): what its screens, blocks, mail and refusals say to a
// person. A screen reads them with `useMessages("dailychecks")`, a block through the pack's `client/`,
// the host's mail through the translator with the product's glossary. Glossary terms are written
// `{term:person}`, never spelled out (`scripts/check-glossary.mjs`).
import { defineMessages } from "@composable-os/sdk";

export default defineMessages({
  "pack.label": "Daily checklists",
});
