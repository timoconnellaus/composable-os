// The CRM: the first product on the platform (ADR 0400). Names only.
import { defineHost } from "@composable-os/product";

export const host = defineHost({
  id: "crm",
  label: "CRM",
  names: {
    app: "crm-app",
    runner: "crm-runner",
    gatekeeperPrefix: "crm-gatekeeper-",
    database: "crm",
    resourcePrefix: "crm-",
  },
  packs: ["deals", "leads", "lifecycle"],
  // Its product (stage 81 step 6, ADR 1002): the CRM's packs and its menu (stage 79, ADR 1000:
  // its places, Organisations kept as one). A deployment's COS_PRODUCT var overrides it.
  defaultProduct: "crm",
  updateRepository: "timoconnellaus/composable-os",
  // Where the hosted CRM is served from is still open (ADR 0400): the value is unchanged.
  billingUrl: "https://app.relationshiposcrm.com/billing",
  // The builder's model use included each month, per client (stage 87 step 7, ADR 1090): what the
  // operator's COS_BUILD_MONTHLY_USD for a client replaces.
  buildMonthlyUsd: 20,
  strings: {
    name: "CRM",
  },
});
