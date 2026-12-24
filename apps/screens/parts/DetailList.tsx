// A record's details as one list: two terms and their values.
import { DetailItem, DetailList } from "@composable-os/ui/components/record";

export default function DetailListPreview() {
  return (
    <DetailList className="flex flex-col gap-4">
      <DetailItem label="Getting in" value="Key safe by the side gate" />
      <DetailItem label="Owner" value="Harbour Strata" />
    </DetailList>
  );
}
