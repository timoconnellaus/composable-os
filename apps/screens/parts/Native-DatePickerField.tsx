// The parts checks' preview of Native / DatePickerField: the field in each mode, holding the
// design's Thursday 10 December at 2:30 pm, or nothing (set=false).
import { DatePickerField } from "../../../blocks/native-base/date-picker.tsx";

export default function Preview({
  values,
  texts,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  const set = values.set !== "false";
  const caption = values.hasCaption === "false" ? undefined : (texts.caption ?? "Delivery due");
  const label = texts.caption ?? "Delivery due";
  const save = () => {};
  if (values.mode === "day-month")
    return (
      <DatePickerField
        mode="day-month"
        label={label}
        caption={caption}
        value={set ? { day: 10, month: 12 } : null}
        onSave={save}
      />
    );
  if (values.mode === "time" || values.mode === "datetime")
    return (
      <DatePickerField
        mode={values.mode}
        zone="Australia/Sydney"
        label={label}
        caption={caption}
        value={set ? "2026-12-10T03:30:00.000Z" : null}
        onSave={save}
      />
    );
  return (
    <DatePickerField
      mode="date"
      label={label}
      caption={caption}
      value={set ? "2026-12-10" : null}
      onSave={save}
    />
  );
}
