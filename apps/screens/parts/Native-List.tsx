// The parts checks' preview of Native / List: its rows are the design's, or none (stage 95).
import { List } from "../../../blocks/native-base/list.tsx";
import { Row } from "../../../blocks/native-base/row.tsx";

export default function Preview({
  values,
  texts,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  if (values.content === "empty") return <List empty={texts.empty}>{[]}</List>;
  return (
    <List>
      {[
        <Row key="sam" title="Sam Okafor" detail="Van 1" />,
        <Row key="dale" title="Dale Nguyen" detail="Van 2" />,
      ]}
    </List>
  );
}
