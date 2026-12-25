import { t } from "@composable-os/pack-jobs/messages";
import { Paper, PaperText } from "@composable-os/ui/components/paper";
import { Photo } from "@composable-os/ui/components/photo";
import { DetailItem } from "@composable-os/ui/components/record";
import { Letterhead } from "../../../../packs/jobs/blocks/jobs-parts/letterhead";
import { ReportSection } from "../../../../packs/jobs/blocks/jobs-parts/report-section";

export interface JobReportEmailViewPhoto {
  id: string;
  caption: string;
  picture?: string;
}

export interface JobReportEmailViewProps {
  from: string;
  to: string;
  subject: string;
  from2: string;
  fromLines: string;
  number: string;
  property: string;
  yourWorkOrder: string;
  visit: string;
  text: string;
  photos: JobReportEmailViewPhoto[];
  text2: string;
  text3: string;
}

export function JobReportEmailView({
  from,
  to,
  subject,
  from2,
  fromLines,
  number,
  property,
  yourWorkOrder,
  visit,
  text,
  photos,
  text2,
  text3,
}: JobReportEmailViewProps) {
  return (
    <div className="flex flex-col gap-4 px-15 pt-8 pb-12 items-start bg-muted overflow-hidden">
      <div className="flex flex-col gap-2.5 items-start self-stretch">
        <DetailItem
          className="self-stretch"
          label={t("trade.jobReport.detail.from")}
          value={from}
        />
        <DetailItem className="self-stretch" label={t("trade.jobReport.detail.to")} value={to} />
        <DetailItem
          className="self-stretch"
          label={t("trade.jobReport.detail.subject")}
          value={subject}
        />
      </div>
      <Paper
        className="self-stretch"
        content={
          <>
            <Letterhead
              className="self-stretch"
              from={from2}
              fromLines={fromLines}
              number={number}
            />
            <div className="flex flex-wrap gap-x-6 gap-y-4 items-start self-stretch">
              <DetailItem
                className="min-w-0 flex-1 min-w-35"
                label={t("trade.jobReport.paper.property")}
                value={property}
              />
              <DetailItem
                className="min-w-0 flex-1 min-w-35"
                label={t("trade.jobReport.paper.yourWorkOrder")}
                value={yourWorkOrder}
              />
              <DetailItem
                className="min-w-0 flex-1 min-w-35"
                label={t("trade.jobReport.paper.visit")}
                value={visit}
              />
            </div>
            <ReportSection
              className="self-stretch *:self-stretch w-auto"
              content={
                <>
                  <PaperText
                    className="self-stretch"
                    kind="heading"
                    text={t("trade.jobReport.paper.whatWeFoundAndDid")}
                  />
                  <PaperText className="self-stretch" kind="body" text={text} />
                </>
              }
            />
            <div className="flex flex-wrap gap-x-3 gap-y-4 items-start self-stretch">
              {photos.map((photo) => (
                <Photo
                  key={photo.id}
                  className="min-w-0 flex-1 min-w-40"
                  size="lg"
                  pick="none"
                  caption={photo.caption}
                  hasCaption
                  picture={photo.picture}
                />
              ))}
            </div>
            <ReportSection
              className="self-stretch *:self-stretch w-auto"
              content={
                <>
                  <PaperText
                    className="self-stretch"
                    kind="heading"
                    text={t("trade.jobReport.paper.recommendations")}
                  />
                  <PaperText className="self-stretch" kind="body" text={text2} />
                </>
              }
            />
            <ReportSection
              className="self-stretch *:self-stretch w-auto"
              content={
                <>
                  <PaperText
                    className="self-stretch"
                    kind="heading"
                    text={t("trade.jobReport.paper.cost")}
                  />
                  <PaperText className="self-stretch" kind="body" text={text3} />
                </>
              }
            />
          </>
        }
      />
    </div>
  );
}
