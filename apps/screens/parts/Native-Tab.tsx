// The parts checks' preview of Native / Tab: one tab of the bar, the one shown or not,
// in the list of tabs the bar gives it.
import { View } from "react-native";
import { TabBarTab } from "../../../blocks/native-base/tab-bar.tsx";

export default function Preview({
  values,
  texts,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  return (
    <View accessibilityRole="tablist">
      <TabBarTab
        label={texts.label ?? "Transfers"}
        current={values.current === "true"}
        onPress={() => {}}
      />
    </View>
  );
}
