import {
  createStockHooks,
  STOCK_HOOKS_CALL,
  type StockOperations,
} from "@composable-os/pack-stockkeeping/client";
import { MyStockScreen } from "../../../packs/stockkeeping/blocks/stockkeeping-native-my-stock/my-stock-screen.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { myPlaces, myStockAt, myStocktake, myTransfers } from "./data/stockkeeping.ts";

const stockkeeping = createStockHooks(
  react,
  fakeClient<StockOperations>(STOCK_HOOKS_CALL, {
    "x.stockkeeping.myPlaces": myPlaces,
    "x.stockkeeping.myStockAt": myStockAt,
    "x.stockkeeping.myStocktake": myStocktake,
    "x.stockkeeping.myTransfers": myTransfers,
  }),
);

export default function Preview() {
  return <MyStockScreen stockkeeping={stockkeeping} />;
}
