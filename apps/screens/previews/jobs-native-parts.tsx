import { View } from "react-native";
import { NextVisit } from "../../../packs/jobs/blocks/jobs-native-parts/next-visit.tsx";
import { TradeApp } from "../../../packs/jobs/blocks/jobs-native-parts/trade-app.tsx";
import { VisitHeading } from "../../../packs/jobs/blocks/jobs-native-parts/visit-heading.tsx";

export default function Preview() {
  return (
    <TradeApp
      tabs="crew"
      tabBarCurrent="myDay"
      tabBarOnChange={() => undefined}
      screen={
        <View style={{ gap: 16, padding: 16 }}>
          <VisitHeading
            address="12 Example Road, Sampletown"
            summary="Blocked kitchen sink · tenant"
          />
          <NextVisit />
        </View>
      }
    />
  );
}
