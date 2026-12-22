import {
  createStockHooks,
  STOCK_HOOKS_CALL,
  type StockOperations,
} from "@composable-os/pack-stockkeeping/client";
import { StocktakesScreen } from "../../../packs/stockkeeping/blocks/stockkeeping-native-stocktakes/stocktakes-screen.tsx";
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

// The picture is a stocktake being counted: the list's first row pressed.
export const click = "Van 1";

export default function Preview() {
  return <StocktakesScreen stockkeeping={stockkeeping} />;
}
