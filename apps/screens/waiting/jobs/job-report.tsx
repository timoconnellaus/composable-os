import { formatMinor } from "@composable-os/client";
import { t } from "@composable-os/pack-jobs/messages";
import { Alert, AlertDescription, AlertTitle } from "@composable-os/ui/components/alert";
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import { Field, FieldDescription, FieldLabel } from "@composable-os/ui/components/field";
import { MessageDraft } from "@composable-os/ui/components/messages";
import { Paper, PaperText } from "@composable-os/ui/components/paper";
import { Photo } from "@composable-os/ui/components/photo";
import {
  DetailItem,
  RecordHeader,
  RecordSection,
  RecordTab,
  RecordTabsBar,
} from "@composable-os/ui/components/record";
import { Separator } from "@composable-os/ui/components/separator";
import { Tabs, TabsList } from "@composable-os/ui/components/tabs";
import { Textarea } from "@composable-os/ui/components/textarea";
import { TimelineEntry } from "@composable-os/ui/components/timeline";
import { cn } from "@composable-os/ui/lib/utils";
import { CircleAlertIcon, EllipsisIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { Letterhead } from "../../../../packs/jobs/blocks/jobs-parts/letterhead";
import { ReportFacts } from "../../../../packs/jobs/blocks/jobs-parts/report-facts";
import { ReportFactsPhone } from "../../../../packs/jobs/blocks/jobs-parts/report-facts-phone";
import { ReportPhotos } from "../../../../packs/jobs/blocks/jobs-parts/report-photos";
import { ReportSection } from "../../../../packs/jobs/blocks/jobs-parts/report-section";
import { ReportSend } from "../../../../packs/jobs/blocks/jobs-parts/report-send";
import { VisitPhotos } from "../../../../packs/jobs/blocks/jobs-parts/visit-photos";

export interface JobReportViewRecordTab {
  id: string;
  label: string;
  countValue?: ComponentProps<typeof RecordTab>["count"];
  active: boolean;
  hasCount: boolean;
}

export interface JobReportViewPhoto {
  id: string;
  caption: string;
  picture?: string;
  pick: NonNullable<ComponentProps<typeof Photo>["pick"]>;
}

export interface JobReportViewPaperText {
  id: string;
  text: string;
  kind: NonNullable<ComponentProps<typeof PaperText>["kind"]>;
}

export interface JobReportViewPhoto2 {
  id: string;
  caption: string;
  picture?: string;
}

export interface JobReportViewReportSection {
  id: string;
  paperTexts: JobReportViewPaperText[];
}

export interface JobReportViewProps {
  noPhoto?: boolean;
  emailed?: boolean;
  morePress?: Partial<ComponentProps<typeof Button>>;
  subtitle: string;
  title: string;
  recordTabs: JobReportViewRecordTab[];
  caption2: string;
  picture2?: string;
  photos: JobReportViewPhoto[];
  whatWeFoundAndDid: string;
  foundTextarea?: Partial<ComponentProps<typeof Textarea>>;
  person: string;
  notes: string;
  recommendations: string;
  knowTextarea?: Partial<ComponentProps<typeof Textarea>>;
  cost: string;
  emailTo: string;
  name: string;
  sendPress?: Partial<ComponentProps<typeof Button>>;
  from: string;
  fromLines: string;
  number: string;
  property: string;
  yourWorkOrder: string;
  visit: string;
  text: string;
  paperTexts: JobReportViewPaperText[];
  photos2: JobReportViewPhoto2[];
  reportSections: JobReportViewReportSection[];
  subtitle2: string;
  name2: string;
  agency: string;
  count: number;
  phone: string;
  name3: string;
  sendPress2?: Partial<ComponentProps<typeof Button>>;
  photos3: JobReportViewPhoto2[];
  amount: number;
  currency: string;
  makeInvoicePress?: Partial<ComponentProps<typeof Button>>;
  body: string;
  meta: string;
  what: string;
  meta2: string;
  recordHeaderBackHref?: ComponentProps<typeof RecordHeader>["backHref"];
}

export function JobReportView({
  noPhoto = false,
  emailed = false,
  morePress,
  subtitle,
  title,
  recordTabs,
  caption2,
  picture2,
  photos,
  whatWeFoundAndDid,
  foundTextarea,
  person,
  notes,
  recommendations,
  knowTextarea,
  cost,
  emailTo,
  name,
  sendPress,
  from,
  fromLines,
  number,
  property,
  yourWorkOrder,
  visit,
  text,
  paperTexts,
  photos2,
  reportSections,
  subtitle2,
  name2,
  agency,
  count,
  phone,
  name3,
  sendPress2,
  photos3,
  amount,
  currency,
  makeInvoicePress,
  body,
  meta,
  what,
  meta2,
  recordHeaderBackHref,
}: JobReportViewProps) {
  return (
    <div className={cn("flex flex-col items-start", !noPhoto && "max-md:bg-background")}>
      <>
        {!emailed && (
          <RecordHeader
            className="self-stretch max-md:hidden"
            avatar="square"
            hasAvatar={false}
            title={title}
            subtitle={subtitle}
            backLabel={t("trade.jobReport.back")}
            back
            backHref={recordHeaderBackHref}
            hasSubtitle
            hasBadge
            badge={<Badge variant="secondary">{t("trade.jobReport.state.reportNotSent")}</Badge>}
            actions={
              <Button className="w-9 shrink-0 h-9" variant="outline" size="icon" {...morePress}>
                <EllipsisIcon />
              </Button>
            }
            hasBanner={false}
          />
        )}
        <RecordHeader
          className="self-stretch md:hidden"
          avatar="square"
          hasAvatar={false}
          title={title}
          subtitle={subtitle2}
          backLabel={t("trade.jobReport.back")}
          back
          backHref={recordHeaderBackHref}
          hasSubtitle
          hasBadge={false}
          actions={
            <Button
              className="w-11 shrink-0 h-11"
              variant="outline"
              size="icon-touch"
              {...morePress}
            >
              <EllipsisIcon />
            </Button>
          }
          hasBanner={false}
        />
        {emailed && (
          <RecordHeader
            className="self-stretch max-md:hidden"
            avatar="square"
            hasAvatar={false}
            title={title}
            subtitle={subtitle}
            backLabel={t("trade.jobReport.back")}
            back
            backHref={recordHeaderBackHref}
            hasSubtitle
            hasBadge
            badge={
              <Badge variant="secondary">{t("trade.jobReport.state.reportSentToInvoice")}</Badge>
            }
            actions={
              <>
                <Button className="h-8" variant="default" size="sm" {...makeInvoicePress}>
                  {t("trade.jobReport.makeInvoice", { amount: formatMinor(amount, currency) })}
                </Button>
                <Button className="w-8 shrink-0 h-8" variant="outline" size="icon" {...morePress}>
                  <EllipsisIcon />
                </Button>
              </>
            }
            hasBanner={false}
          />
        )}
      </>
      <>
        <RecordTabsBar
          className="self-stretch px-6 max-md:hidden"
          tabs={
            <Tabs className="contents" value={recordTabs.find((tab) => tab.active)?.id}>
              <TabsList variant="line" className="contents">
                {recordTabs.map((recordTab) => (
                  <RecordTab
                    tabsTriggerValue={recordTab.id}
                    key={recordTab.id}
                    className="h-9"
                    active={recordTab.active}
                    size="default"
                    count={recordTab.countValue}
                    hasCount={recordTab.hasCount}
                    label={recordTab.label}
                  />
                ))}
              </TabsList>
            </Tabs>
          }
        />
        <RecordTabsBar
          className="self-stretch px-4 md:hidden"
          tabs={
            <Tabs className="contents" value={recordTabs.find((tab) => tab.active)?.id}>
              <TabsList variant="line" className="contents">
                {recordTabs.map((recordTab) => (
                  <RecordTab
                    tabsTriggerValue={recordTab.id}
                    key={recordTab.id}
                    className="h-11"
                    active={recordTab.active}
                    size="touch"
                    count={recordTab.countValue}
                    hasCount={recordTab.hasCount}
                    label={recordTab.label}
                  />
                ))}
              </TabsList>
            </Tabs>
          }
        />
      </>
      <Separator className="h-px self-stretch" orientation="horizontal" />
      <div className="flex flex-col gap-6 md:px-6 md:pt-5 md:pb-8 items-start self-stretch max-md:px-4 max-md:pt-4 max-md:pb-6">
        <div className="flex md:gap-8 items-start self-stretch max-md:flex-col max-md:gap-6">
          <div className="flex flex-col gap-5 items-start md:w-93 md:shrink-0 max-md:self-stretch">
            {emailed && (
              <TimelineEntry
                className="self-stretch max-md:hidden"
                kind="default"
                body={body}
                hasBody
                meta={meta}
                what={what}
              />
            )}
            {emailed && (
              <TimelineEntry
                className="self-stretch max-md:hidden"
                kind="default"
                hasBody={false}
                meta={meta2}
                what={t("trade.jobReport.toast.reportEmailed", { name })}
              />
            )}
            {noPhoto && (
              <Alert className="self-stretch" variant="destructive">
                <CircleAlertIcon />
                <AlertTitle>{t("trade.jobReport.alert.noAfterPhoto")}</AlertTitle>
                <AlertDescription>
                  {t("trade.jobReport.alert.noAfterPhoto.description", { agency, person, count })}
                </AlertDescription>
              </Alert>
            )}
            {!emailed && (
              <>
                {!noPhoto && (
                  <RecordSection
                    className="self-stretch"
                    label={t("trade.jobReport.section.photos")}
                    content={
                      <div className="flex flex-col gap-3 self-stretch">
                        <VisitPhotos
                          className="self-stretch *:self-stretch w-auto"
                          content={photos.map((photo) => (
                            <Photo
                              key={photo.id}
                              className="w-42 shrink-0"
                              size="md"
                              pick={photo.pick}
                              caption={photo.caption}
                              hasCaption
                              picture={photo.picture}
                            />
                          ))}
                        />
                      </div>
                    }
                  />
                )}
                {noPhoto && (
                  <RecordSection
                    className="self-stretch"
                    label={t("trade.jobReport.section.photos")}
                    content={
                      <div className="flex flex-col gap-3 self-stretch">
                        <VisitPhotos
                          className="self-stretch *:self-stretch w-auto"
                          content={photos2.map((photo) => (
                            <Photo
                              key={photo.id}
                              className="w-42 shrink-0"
                              size="md"
                              pick="picked"
                              caption={photo.caption}
                              hasCaption
                              picture={photo.picture}
                            />
                          ))}
                        />
                      </div>
                    }
                  />
                )}
              </>
            )}
            {noPhoto && (
              <>
                <MessageDraft
                  className="self-stretch max-md:hidden"
                  actions={
                    <Button className="h-9" variant="default" size="default" {...sendPress}>
                      {t("trade.jobReport.askPhoto.send", { name })}
                    </Button>
                  }
                  hasActions
                  hasAttached={false}
                  hasSubject={false}
                  text={text}
                  to={t("trade.jobReport.askPhoto.to", { name: name2, phone })}
                />
                <MessageDraft
                  className="self-stretch md:hidden"
                  actions={
                    <Button
                      className="h-11 self-stretch min-w-11 w-auto"
                      variant="default"
                      size="touch"
                      {...sendPress}
                    >
                      {t("trade.jobReport.askPhoto.send", { name })}
                    </Button>
                  }
                  hasActions
                  hasAttached={false}
                  hasSubject={false}
                  text={text}
                  to={t("trade.jobReport.askPhoto.to", { name: name2, phone })}
                />
              </>
            )}
            <>
              {!noPhoto && !emailed && (
                <RecordSection
                  className="self-stretch max-md:hidden"
                  label={t("trade.jobReport.section.found")}
                  content={
                    <div className="flex flex-col gap-3 self-stretch">
                      <Field className="self-stretch gap-1.5" orientation="vertical">
                        {
                          <>
                            <Textarea
                              className="self-stretch px-3 py-2"
                              defaultValue={whatWeFoundAndDid}
                              {...foundTextarea}
                            />
                            <FieldDescription className="self-stretch">
                              {t("trade.jobReport.technicianNotes", { person, notes })}
                            </FieldDescription>
                          </>
                        }
                      </Field>
                    </div>
                  }
                />
              )}
              {!noPhoto && (
                <RecordSection
                  className="self-stretch md:hidden"
                  label={t("trade.jobReport.section.found")}
                  content={
                    <div className="flex flex-col gap-3 self-stretch">
                      <Field className="self-stretch gap-1.5" orientation="vertical">
                        {
                          <>
                            <Textarea
                              className="self-stretch px-3 py-2"
                              defaultValue={whatWeFoundAndDid}
                              {...foundTextarea}
                            />
                            <FieldDescription className="self-stretch">
                              {t("trade.jobReport.technicianNotes", { person, notes })}
                            </FieldDescription>
                          </>
                        }
                      </Field>
                    </div>
                  }
                />
              )}
            </>
            <>
              {!noPhoto && !emailed && (
                <Field className="self-stretch gap-1.5 max-md:hidden" orientation="vertical">
                  {
                    <>
                      <FieldLabel>{t("trade.jobReport.know")}</FieldLabel>
                      <Textarea
                        className="self-stretch px-3 py-2"
                        defaultValue={recommendations}
                        {...knowTextarea}
                      />
                    </>
                  }
                </Field>
              )}
              {!noPhoto && (
                <Field className="self-stretch gap-1.5 md:hidden" orientation="vertical">
                  {
                    <>
                      <FieldLabel>{t("trade.jobReport.know")}</FieldLabel>
                      <Textarea
                        className="self-stretch px-3 py-2"
                        defaultValue={recommendations}
                        {...knowTextarea}
                      />
                    </>
                  }
                </Field>
              )}
            </>
            <>
              {!noPhoto && !emailed && (
                <DetailItem
                  className="self-stretch max-md:hidden"
                  label={t("trade.jobReport.detail.cost")}
                  value={cost}
                />
              )}
              {!noPhoto && (
                <DetailItem
                  className="self-stretch md:hidden"
                  label={t("trade.jobReport.detail.cost")}
                  value={cost}
                />
              )}
            </>
          </div>
          <div className="flex flex-col gap-4 items-start md:min-w-0 md:flex-1 max-md:self-stretch">
            {!emailed && (
              <>
                {!noPhoto && (
                  <div className="flex gap-3 items-center self-stretch max-md:hidden">
                    <DetailItem
                      className="min-w-0 flex-1"
                      label={t("trade.jobReport.detail.emailTo")}
                      value={emailTo}
                    />
                    <Button className="h-9" variant="default" size="default" {...sendPress}>
                      {t("trade.jobReport.send", { name })}
                    </Button>
                  </div>
                )}
                {!noPhoto && (
                  <ReportSend className="self-stretch md:hidden" emailTo={emailTo} name={name2} />
                )}
                {noPhoto && (
                  <div className="flex gap-3 items-center self-stretch max-md:hidden">
                    <DetailItem
                      className="min-w-0 flex-1"
                      label={t("trade.jobReport.detail.emailTo")}
                      value={emailTo}
                    />
                    <Button
                      className="h-9"
                      variant="default"
                      size="default"
                      disabled
                      {...sendPress2}
                    >
                      {t("trade.jobReport.send", { name: name3 })}
                    </Button>
                  </div>
                )}
                {noPhoto && (
                  <div className="flex flex-col gap-3 items-start self-stretch md:hidden">
                    <DetailItem
                      className="self-stretch"
                      label={t("trade.jobReport.detail.emailTo")}
                      value={emailTo}
                    />
                    <Button
                      className="h-11 self-stretch min-w-11 w-auto"
                      variant="default"
                      size="touch"
                      disabled
                      {...sendPress2}
                    >
                      {t("trade.jobReport.send", { name: name3 })}
                    </Button>
                  </div>
                )}
              </>
            )}
            <>
              {!noPhoto && (
                <Paper
                  className="self-stretch max-md:hidden"
                  content={
                    <>
                      <Letterhead
                        className="self-stretch"
                        from={from}
                        fromLines={fromLines}
                        number={number}
                      />
                      <ReportFacts
                        className="h-19.5 self-stretch"
                        property={property}
                        yourWorkOrder={yourWorkOrder}
                        visit={visit}
                      />
                      <ReportSection
                        className="desk:h-auto self-stretch *:self-stretch w-auto"
                        content={paperTexts.map((paperText) => (
                          <PaperText
                            key={paperText.id}
                            className="self-stretch"
                            kind={paperText.kind}
                            text={paperText.text}
                          />
                        ))}
                      />
                      <ReportPhotos
                        className="desk:h-auto self-stretch"
                        photos={photos2.map((photo) => (
                          <Photo
                            key={photo.id}
                            className="min-w-0 flex-1"
                            size="lg"
                            pick="none"
                            caption={photo.caption}
                            hasCaption
                            picture={photo.picture}
                          />
                        ))}
                      />
                      {reportSections.map((reportSection) => (
                        <ReportSection
                          key={reportSection.id}
                          className="desk:h-auto self-stretch *:self-stretch w-auto"
                          content={reportSection.paperTexts.map((paperText) => (
                            <PaperText
                              key={paperText.id}
                              className="self-stretch"
                              kind={paperText.kind}
                              text={paperText.text}
                            />
                          ))}
                        />
                      ))}
                    </>
                  }
                />
              )}
              {!noPhoto && (
                <Paper
                  className="self-stretch md:hidden"
                  content={
                    <>
                      <Letterhead
                        className="self-stretch"
                        from={from}
                        fromLines={fromLines}
                        number={number}
                      />
                      <ReportFactsPhone
                        className="desk:h-auto self-stretch *:self-stretch w-auto"
                        content={
                          <>
                            <DetailItem
                              className="self-stretch"
                              label={t("trade.jobReport.paper.property")}
                              value={property}
                            />
                            <DetailItem
                              className="self-stretch"
                              label={t("trade.jobReport.paper.yourWorkOrder")}
                              value={yourWorkOrder}
                            />
                            <DetailItem
                              className="self-stretch"
                              label={t("trade.jobReport.paper.visit")}
                              value={visit}
                            />
                          </>
                        }
                      />
                      <ReportSection
                        className="desk:h-auto self-stretch *:self-stretch w-auto"
                        content={paperTexts.map((paperText) => (
                          <PaperText
                            key={paperText.id}
                            className="self-stretch"
                            kind={paperText.kind}
                            text={paperText.text}
                          />
                        ))}
                      />
                      <VisitPhotos
                        className="desk:h-auto self-stretch *:self-stretch w-auto"
                        content={photos2.map((photo) => (
                          <Photo
                            key={photo.id}
                            className="w-42 shrink-0"
                            size="md"
                            pick="none"
                            caption={photo.caption}
                            hasCaption
                            picture={photo.picture}
                          />
                        ))}
                      />
                      {reportSections.map((reportSection) => (
                        <ReportSection
                          key={reportSection.id}
                          className="desk:h-auto self-stretch *:self-stretch w-auto"
                          content={reportSection.paperTexts.map((paperText) => (
                            <PaperText
                              key={paperText.id}
                              className="self-stretch"
                              kind={paperText.kind}
                              text={paperText.text}
                            />
                          ))}
                        />
                      ))}
                    </>
                  }
                />
              )}
              {noPhoto && (
                <Paper
                  className="self-stretch max-md:hidden"
                  content={
                    <>
                      <Letterhead
                        className="self-stretch"
                        from={from}
                        fromLines={fromLines}
                        number={number}
                      />
                      <ReportFacts
                        className="h-19.5 self-stretch"
                        property={property}
                        yourWorkOrder={yourWorkOrder}
                        visit={visit}
                      />
                      <ReportSection
                        className="desk:h-auto self-stretch *:self-stretch w-auto"
                        content={paperTexts.map((paperText) => (
                          <PaperText
                            key={paperText.id}
                            className="self-stretch"
                            kind={paperText.kind}
                            text={paperText.text}
                          />
                        ))}
                      />
                      <div className="flex gap-3 items-start self-stretch">
                        <Photo
                          className="w-66 shrink-0"
                          size="lg"
                          pick="none"
                          caption={caption2}
                          hasCaption
                          picture={picture2}
                        />
                      </div>
                      {reportSections.map((reportSection) => (
                        <ReportSection
                          key={reportSection.id}
                          className="desk:h-auto self-stretch *:self-stretch w-auto"
                          content={reportSection.paperTexts.map((paperText) => (
                            <PaperText
                              key={paperText.id}
                              className="self-stretch"
                              kind={paperText.kind}
                              text={paperText.text}
                            />
                          ))}
                        />
                      ))}
                    </>
                  }
                />
              )}
              {noPhoto && (
                <Paper
                  className="self-stretch md:hidden"
                  content={
                    <>
                      <Letterhead
                        className="self-stretch"
                        from={from}
                        fromLines={fromLines}
                        number={number}
                      />
                      <ReportFactsPhone
                        className="desk:h-auto self-stretch *:self-stretch w-auto"
                        content={
                          <>
                            <DetailItem
                              className="self-stretch"
                              label={t("trade.jobReport.paper.property")}
                              value={property}
                            />
                            <DetailItem
                              className="self-stretch"
                              label={t("trade.jobReport.paper.yourWorkOrder")}
                              value={yourWorkOrder}
                            />
                            <DetailItem
                              className="self-stretch"
                              label={t("trade.jobReport.paper.visit")}
                              value={visit}
                            />
                          </>
                        }
                      />
                      <ReportSection
                        className="desk:h-auto self-stretch *:self-stretch w-auto"
                        content={paperTexts.map((paperText) => (
                          <PaperText
                            key={paperText.id}
                            className="self-stretch"
                            kind={paperText.kind}
                            text={paperText.text}
                          />
                        ))}
                      />
                      <VisitPhotos
                        className="desk:h-auto self-stretch *:self-stretch w-auto"
                        content={photos3.map((photo) => (
                          <Photo
                            key={photo.id}
                            className="w-42 shrink-0"
                            size="md"
                            pick="none"
                            caption={photo.caption}
                            hasCaption
                            picture={photo.picture}
                          />
                        ))}
                      />
                      {reportSections.map((reportSection) => (
                        <ReportSection
                          key={reportSection.id}
                          className="desk:h-auto self-stretch *:self-stretch w-auto"
                          content={reportSection.paperTexts.map((paperText) => (
                            <PaperText
                              key={paperText.id}
                              className="self-stretch"
                              kind={paperText.kind}
                              text={paperText.text}
                            />
                          ))}
                        />
                      ))}
                    </>
                  }
                />
              )}
            </>
          </div>
        </div>
      </div>
      {emailed && (
        <div className="contents max-md:hidden">
          {/* On the action that raises it: toast.success(t("trade.jobReport.toast.reportEmailed", { name: name2 }), { description: "", action: undoAction }) */}
        </div>
      )}
    </div>
  );
}
