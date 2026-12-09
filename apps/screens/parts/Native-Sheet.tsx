// The parts checks' preview of Native / Sheet: its panel, with the design's title over its button (stage 95).
import { Button } from "../../../blocks/native-base/button.tsx";
import { SheetPanel } from "../../../blocks/native-base/sheet.tsx";

export default function Preview({
  values,
  texts,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  return (
    <SheetPanel title={values.hasTitle === "false" ? undefined : texts.title}>
      <Button label="Use 1 on this job" onPress={() => {}} />
    </SheetPanel>
  );
}
