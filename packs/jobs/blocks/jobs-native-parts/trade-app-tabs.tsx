import { t } from "@composable-os/pack-jobs/messages";

/** Each label is read as it is drawn, once the app knows the product's words. */
export const tradeAppTabs = {
  crew: [
    {
      key: "myDay",
      get label() {
        return t("trade.app.tab.myDay");
      },
    },
    {
      key: "vanStock",
      get label() {
        return t("trade.app.tab.vanStock");
      },
    },
    {
      key: "transfers",
      get label() {
        return t("trade.app.tab.transfers");
      },
    },
  ],
  store: [
    {
      key: "stock",
      get label() {
        return t("trade.app.tab.stock");
      },
    },
    {
      key: "transfers",
      get label() {
        return t("trade.app.tab.transfers");
      },
    },
    {
      key: "deliveries",
      get label() {
        return t("trade.app.tab.deliveries");
      },
    },
    {
      key: "stockTakes",
      get label() {
        return t("trade.app.tab.stockTakes");
      },
    },
  ],
} as const;
