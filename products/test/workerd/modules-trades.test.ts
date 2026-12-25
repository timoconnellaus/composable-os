// Every shared module on a trades business (products/src/testing/modules.ts). The Tradies product
// is in a repository of its own, so this is a stand-in with what matters here: a business that is
// no gym, and a product that names no words of its own, so every module says the platform's
// ("staff member", "customer", "business").
import { defineProduct } from "../../src/product.ts";
import { modulesTest } from "../../src/testing/modules.ts";

const trades = defineProduct({
  id: "trades",
  label: "Trades",
  packs: ["invoicing", "jobs", "pipelines", "rostering", "stockkeeping"],
  retired: [],
  menu: {
    places: [{ key: "today", label: "Today", icon: "sun", holds: [{ core: "today" }] }],
    menus: { admin: ["today"], member: ["today"], viewer: ["today"] },
    landing: "today",
  },
  setup: [],
});

modulesTest(trades, {
  // A trades business has customers, not members: only a staff or team member, and the role.
  words: ["coach", "gym", "athlete", "workout", "trainer", /(?<!staff |team )\bmembers?\b(?!$)/i],
});
