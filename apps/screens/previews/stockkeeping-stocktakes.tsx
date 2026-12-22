import {
  createStockHooks,
  STOCK_HOOKS_CALL,
  type StockOperations,
} from "@composable-os/pack-stockkeeping/client";
import { Stocktakes } from "../../../packs/stockkeeping/blocks/stockkeeping-stocktakes/stocktakes.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { places, stocktake, stocktakes } from "./data/stockkeeping.ts";

const stockkeeping = createStockHooks(
  react,
  fakeClient<StockOperations>(STOCK_HOOKS_CALL, {
    "x.stockkeeping.stocktakes": stocktakes,
    "x.stockkeeping.places": places,
    "x.stockkeeping.stocktake": stocktake,
  }),
);

export const width = 960;

export default function Preview() {
  return <Stocktakes stockkeeping={stockkeeping} />;
}
