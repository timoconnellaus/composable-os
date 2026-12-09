import { Letterhead } from "../../../packs/jobs/blocks/jobs-parts/letterhead.tsx";
import { ReportPhotos } from "../../../packs/jobs/blocks/jobs-parts/report-photos.tsx";
import { ReportSection } from "../../../packs/jobs/blocks/jobs-parts/report-section.tsx";

export const width = 640;

export default function Preview() {
  return (
    <div className="flex flex-col gap-6">
      <Letterhead className="self-stretch" />
      <ReportSection className="self-stretch" content={<ReportPhotos className="self-stretch" />} />
    </div>
  );
}
