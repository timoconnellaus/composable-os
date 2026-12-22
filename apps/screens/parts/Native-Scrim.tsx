// The parts checks' preview of Native / Scrim: behind a sheet, the height of the design's phone (stage 95).
import { View } from "react-native";
import { Scrim } from "../../../blocks/native-base/sheet.tsx";

export default function Preview(_: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  return (
    <View style={{ height: 844 }}>
      <Scrim onPress={() => {}} />
    </View>
  );
}
