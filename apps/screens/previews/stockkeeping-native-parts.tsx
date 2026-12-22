import { Screen } from "../../../blocks/native-base/screen.tsx";
import { CountingParts } from "../../../packs/stockkeeping/blocks/stockkeeping-native-parts/counting.tsx";
import { stocktake } from "./data/stockkeeping.ts";

// Counting a place: the parts left and those counted, as a screen draws them under its heading.
export default function Preview() {
  return (
    <Screen title="Van 1 stocktake">
      <CountingParts
        detail={stocktake}
        useFind={() => ({ data: undefined, error: null, isPending: false })}
        saving={false}
        onSave={async () => undefined}
      />
    </Screen>
  );
}
