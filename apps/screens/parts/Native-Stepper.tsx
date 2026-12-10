// The parts checks' preview of Native / Stepper: least is the number at its least (stage 95).
import { Stepper } from "../../../blocks/native-base/stepper.tsx";

export default function Preview({
  values,
  texts,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  return (
    <Stepper
      label="PVC trap 50 mm"
      value={values.least === "true" ? 0 : Number(texts.value ?? 2)}
      onChange={() => {}}
      size={values.size === "large" ? "large" : undefined}
      caption={texts.caption}
    />
  );
}
