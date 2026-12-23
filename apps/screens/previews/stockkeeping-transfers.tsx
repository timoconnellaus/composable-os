import {
  createStockHooks,
  STOCK_HOOKS_CALL,
  type StockOperations,
} from "@composable-os/pack-stockkeeping/client";
import { Transfers } from "../../../packs/stockkeeping/blocks/stockkeeping-transfers/transfers.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { staff, transfers } from "./data/stockkeeping.ts";

const stockkeeping = createStockHooks(
  react,
  fakeClient<StockOperations>(STOCK_HOOKS_CALL, {
    "x.stockkeeping.transfers": transfers,
    "user.list": staff,
  }),
);

export const width = 960;

export default function Preview() {
  return <Transfers stockkeeping={stockkeeping} />;
}
