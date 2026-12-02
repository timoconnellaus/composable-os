// The CRM product's message file, English (stage 86 Part H, ADR 1080 decision 5). A key is dotted
// and says where its words are: `slice.<key>` is a slice's name. The product's terms (a client)
// are its glossary (`product.ts`), never spelled out here.
import { defineMessages } from "@composable-os/sdk/messages";

export default defineMessages({
  "product.label": "CRM",
  "slice.sales": "Sales",
} as const);
