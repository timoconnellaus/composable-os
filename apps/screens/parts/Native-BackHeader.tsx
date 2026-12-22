// The parts checks' preview of Native / BackHeader: the header with the design's words, its line
// and its action when the design shows them.
import { BackHeader } from "../../../blocks/native-base/back-header.tsx";

export default function Preview({
  values,
  texts,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  return (
    <BackHeader
      back={texts.back ?? "Back"}
      onBack={() => {}}
      title={texts.title ?? "Parts used"}
      line={values.hasLine === "false" ? null : (texts.line ?? null)}
      action={
        values.hasAction === "true" ? { label: texts.action ?? "Edit", onPress: () => {} } : null
      }
    />
  );
}
