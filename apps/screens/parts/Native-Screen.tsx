// The parts checks' preview of Native / Screen: the design's title over a list of two rows (stage 95).
import { List } from "../../../blocks/native-base/list.tsx";
import { Row } from "../../../blocks/native-base/row.tsx";
import { Screen } from "../../../blocks/native-base/screen.tsx";

export default function Preview({
  values,
  texts,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  return (
    <Screen title={values.hasTitle === "false" ? undefined : texts.title}>
      <List>
        {[
          <Row key="sam" title="Sam Okafor" detail="Van 1" />,
          <Row key="dale" title="Dale Nguyen" detail="Van 2" />,
        ]}
      </List>
    </Screen>
  );
}
