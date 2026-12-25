import { BirthDate } from "../../../blocks/ui-birth-date/birth-date.tsx";

export const width = 420;

export default function Preview() {
  return (
    <div className="grid gap-6">
      <BirthDate thisYear={2026} onChange={() => {}} />
      <BirthDate
        label="Leo's date of birth"
        defaultValue="2017-03-04"
        thisYear={2026}
        onChange={() => {}}
      />
    </div>
  );
}
