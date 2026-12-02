// glossary.get (stage 86 Part H): the product's words for the terms packs name neutrally
// (`{term:person}` → "member" in the gym, "client" in the CRM), for a client app's blocks. The
// staff app has them with `places.mine`; a client app's web and native blocks, which a customer
// or a visitor uses, read them here. The glossary is the product's own words, the same for
// every caller, so it is open to all.
import { z } from "zod";
import { defineOperation } from "../operation.ts";
import { productGlossary } from "../words.ts";

export const glossaryGet = defineOperation({
  name: "glossary.get",
  description:
    "The business's words for the terms its screens name neutrally: each term (person, class, " +
    "coach, session, pass) with its one and other forms, the product's over the platform's " +
    "defaults (a gym says member and members). The same for every caller. Read-only.",
  input: z.object({}),
  output: z.object({
    glossary: z.record(z.string(), z.object({ one: z.string(), other: z.string() })),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer", "public"],
  mcp: { idempotent: true },
  async handler() {
    return { glossary: { ...productGlossary() } };
  },
});

export const glossaryOperations = [glossaryGet] as const;
