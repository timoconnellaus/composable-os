import {
  createStockHooks,
  STOCK_HOOKS_CALL,
  type StockOperations,
} from "@composable-os/pack-stockkeeping/client";
import { Screen } from "../../../blocks/native-base/screen.tsx";
import { UsePartScreen } from "../../../packs/stockkeeping/blocks/stockkeeping-native-use-part/use-part.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { myPlaces, myStockAt } from "./data/stockkeeping.ts";

const stockkeeping = createStockHooks(
  react,
  fakeClient<StockOperations>(STOCK_HOOKS_CALL, {
    "x.stockkeeping.myPlaces": myPlaces,
    "x.stockkeeping.myStockAt": myStockAt,
  }),
);

export default function Preview() {
  return (
    <Screen>
      <UsePartScreen
        stockkeeping={stockkeeping}
        on="on this job"
        back="Parts used"
        onBack={() => {}}
      />
    </Screen>
  );
}
