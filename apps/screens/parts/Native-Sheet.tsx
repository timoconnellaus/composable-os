// The parts checks' preview of Native / Sheet: its panel, with the design's title over a row (stage 95).
import { Row } from "../../../blocks/native-base/row.tsx";
import { SheetPanel } from "../../../blocks/native-base/sheet.tsx";

export default function Preview({ values, texts }: { values: Record<string, string>; texts: Record<string, string> }) {
  return (
    <SheetPanel title={values.hasTitle === "false" ? undefined : texts.title}>
      <Row title="Van 1" />
    </SheetPanel>
  );
}
