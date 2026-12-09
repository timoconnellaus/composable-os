import { DetailItem } from "../../../blocks/ui-record/record.tsx";

export const width = 320;

export default function Preview() {
  return (
    <div className="flex flex-col gap-3">
      <DetailItem label="Check-in" value="Opens Wed 4:30 pm" />
      <DetailItem label="Coach" value="Tess Walker" />
    </div>
  );
}
