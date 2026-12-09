import { View } from "react-native";
import { NextVisit } from "../../../packs/jobs/blocks/jobs-native-parts/next-visit.tsx";
import { VisitHeading } from "../../../packs/jobs/blocks/jobs-native-parts/visit-heading.tsx";

export default function Preview() {
  return (
    <View style={{ gap: 16, width: 358 }}>
      <VisitHeading address="12 Example Road, Sampletown" summary="Blocked kitchen sink · tenant" />
      <NextVisit />
    </View>
  );
}
