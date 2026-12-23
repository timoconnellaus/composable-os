import {
  createStockHooks,
  STOCK_HOOKS_CALL,
  type StockOperations,
} from "@composable-os/pack-stockkeeping/client";
import { Stock } from "../../../packs/stockkeeping/blocks/stockkeeping-stock/stock.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { staff, stockList } from "./data/stockkeeping.ts";

const stockkeeping = createStockHooks(
  react,
  fakeClient<StockOperations>(STOCK_HOOKS_CALL, {
    "x.stockkeeping.stockList": stockList,
    "user.list": staff,
  }),
);

export const width = 960;

export default function Preview() {
  return <Stock stockkeeping={stockkeeping} />;
}
