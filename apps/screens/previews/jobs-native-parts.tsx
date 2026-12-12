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
            window="8 to 10 am"
          />
          <NextVisit
            n={2}
            total={5}
            minutes="8"
            time="2026-12-08T08:00:00+11:00"
            timeZone="Australia/Sydney"
          />
        </View>
      }
    />
  );
}
