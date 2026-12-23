import { t } from "@composable-os/pack-jobs/messages";

export const tradeAppTabs = {
  crew: [
    { key: "myDay", label: t("trade.app.tab.myDay") },
    { key: "vanStock", label: t("trade.app.tab.vanStock") },
    { key: "transfers", label: t("trade.app.tab.transfers") },
  ],
  store: [
    { key: "stock", label: t("trade.app.tab.stock") },
    { key: "transfers", label: t("trade.app.tab.transfers") },
    { key: "deliveries", label: t("trade.app.tab.deliveries") },
    { key: "stockTakes", label: t("trade.app.tab.stockTakes") },
  ],
} as const;
