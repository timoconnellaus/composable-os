import { Photo } from "../../../blocks/ui-photo/photo.tsx";

export const width = 480;

export default function Preview() {
  return (
    <div className="flex items-start gap-3">
      <Photo className="min-w-0 flex-1" size="md" caption="Before: tap dripping" />
      <Photo className="min-w-0 flex-1" size="md" pick="picked" caption="After: new washer" />
      <Photo
        className="min-w-0 flex-1"
        size="md"
        pick="left out"
        caption="Left out of the report"
      />
    </div>
  );
}
