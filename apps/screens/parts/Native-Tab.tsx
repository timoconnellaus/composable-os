// The parts checks' preview of Native / Tab: one tab of the bar, the one shown or not.
import { TabBarTab } from "../../../blocks/native-base/tab-bar.tsx";

export default function Preview({
  values,
  texts,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  return (
    <TabBarTab
      label={texts.label ?? "Transfers"}
      current={values.current === "true"}
      onPress={() => {}}
    />
  );
}
