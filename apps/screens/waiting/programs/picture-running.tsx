import { t } from "@composable-os/pack-programs/messages";
import { Bar, BarChart, BarColumn, MeasureRow } from "@composable-os/ui/components/bar-chart";
import { Button } from "@composable-os/ui/components/button";
import { StatusText } from "@composable-os/ui/components/inline-edit";
import { ChartPair } from "@composable-os/ui/components/line-chart";
import { OutlineBody, OutlineGroup, OutlineRow } from "@composable-os/ui/components/outline";
import { PageHeader } from "@composable-os/ui/components/page-layout";
import { PanelRow } from "@composable-os/ui/components/side-panel";
import { Step, StepTrack } from "@composable-os/ui/components/step-track";
import { ToggleGroup, ToggleGroupItem } from "@composable-os/ui/components/toggle-group";
import { EllipsisIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { BodyDesktopGap16 } from "../../../../packs/programs/blocks/programs-parts/body-desktop-gap-16";

export interface PictureRunningViewStep {
  id: string;
  stepName: string;
  number: ComponentProps<typeof Step>["number"];
  state: NonNullable<ComponentProps<typeof Step>["state"]>;
}

export interface PictureRunningViewMeasureRow extends Pick<ComponentProps<typeof Bar>, "share"> {
  id: string;
  stepName: string;
  value: string;
}

export interface PictureRunningViewMeasureRow2 extends Pick<ComponentProps<typeof Bar>, "share"> {
  id: string;
  week: string;
  value: string;
}

export interface PictureRunningViewBarColumn
  extends Pick<ComponentProps<typeof BarColumn>, "share"> {
  id: string;
  week: string;
  value: ComponentProps<typeof BarColumn>["value"];
  tone: NonNullable<ComponentProps<typeof BarColumn>["tone"]>;
  hasMark: boolean;
}

export interface PictureRunningViewProps {
  summary: string;
  morePress?: Partial<ComponentProps<typeof Button>>;
  summary2: string;
  programName: string;
  sessionsPress?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  weeks: string;
  toggleGroupItemPress?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  picturePress?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  historyPress?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  facts: string;
  note: string;
  tagLabel: string;
  name: string;
  steps: PictureRunningViewStep[];
  measureRows: PictureRunningViewMeasureRow[];
  facts2: string;
  tagLabel2: string;
  name2: string;
  measureRows2: PictureRunningViewMeasureRow2[];
  note2: string;
  barColumns: PictureRunningViewBarColumn[];
  enterOrCorrectResultsPress?: Partial<ComponentProps<typeof Button>>;
  barChartLabel?: ComponentProps<typeof BarChart>["label"];
}

export function PictureRunningView({
  summary,
  morePress,
  summary2,
  programName,
  sessionsPress,
  weeks,
  toggleGroupItemPress,
  picturePress,
  historyPress,
  facts,
  note,
  tagLabel,
  name,
  steps,
  measureRows,
  facts2,
  tagLabel2,
  name2,
  measureRows2,
  note2,
  barColumns,
  enterOrCorrectResultsPress,
  barChartLabel,
}: PictureRunningViewProps) {
  return (
    <div className="flex flex-col items-start">
      <PageHeader
        className="self-stretch"
        title={programName}
        description={summary2}
        count={false}
        actions={
          <>
            <StatusText text={summary} />
            <Button
              className="w-9 shrink-0 h-9"
              aria-label={t("gym.programs.more")}
              variant="ghost"
              size="icon"
              {...morePress}
            >
              <EllipsisIcon />
            </Button>
          </>
        }
        toolbar={
          <ToggleGroup
            defaultValue={"Picture"}
            type="single"
            variant="outline"
            size="default"
            spacing={0}
          >
            {
              <>
                <ToggleGroupItem
                  className="h-9 min-w-9"
                  value={t("gym.programs.sessions")}
                  {...sessionsPress}
                >
                  {t("gym.programs.sessions")}
                </ToggleGroupItem>
                <ToggleGroupItem className="h-9 min-w-9" value={weeks} {...toggleGroupItemPress}>
                  {weeks}
                </ToggleGroupItem>
                <ToggleGroupItem
                  className="h-9 min-w-9"
                  value={t("gym.programs.picture")}
                  {...picturePress}
                >
                  {t("gym.programs.picture")}
                </ToggleGroupItem>
                <ToggleGroupItem
                  className="h-9 min-w-9"
                  value={t("gym.programs.history")}
                  {...historyPress}
                >
                  {t("gym.programs.history")}
                </ToggleGroupItem>
              </>
            }
          </ToggleGroup>
        }
      />
      <BodyDesktopGap16
        className="self-stretch"
        content={
          <>
            <ChartPair className="self-stretch">
              {
                <>
                  <OutlineGroup
                    className="min-w-0 flex-1"
                    hasNote
                    label={t("gym.programs.goalLadders")}
                    note={t("gym.programs.thePlanAndTheClasssResults")}
                    rows={
                      <>
                        <OutlineRow
                          className="self-stretch"
                          state="rest"
                          tone="plain"
                          facts={facts}
                          hasFacts
                          hasMore={false}
                          hasNote
                          hasNoteFor={false}
                          hasTag
                          hasUnder
                          label=""
                          note={note}
                          tag={tagLabel}
                          title={name}
                          under={
                            <>
                              <StepTrack
                                className="self-stretch"
                                steps={steps.map((step) => (
                                  <Step
                                    key={step.id}
                                    className="min-w-0 flex-1"
                                    state={step.state}
                                    name={step.stepName}
                                    number={step.number}
                                  />
                                ))}
                              />
                              {measureRows.map((measureRow) => (
                                <MeasureRow
                                  key={measureRow.id}
                                  className="self-stretch"
                                  label={measureRow.stepName}
                                  marks={<Bar tone="main" share={measureRow.share} />}
                                  value={measureRow.value}
                                />
                              ))}
                            </>
                          }
                        />
                        <OutlineRow
                          className="self-stretch"
                          state="rest"
                          tone="plain"
                          facts={facts2}
                          hasFacts
                          hasMore={false}
                          hasNote={false}
                          hasNoteFor={false}
                          hasTag
                          hasUnder
                          label=""
                          tag={tagLabel2}
                          title={name2}
                          under={measureRows2.map((measureRow) => (
                            <MeasureRow
                              key={measureRow.id}
                              className="self-stretch"
                              label={measureRow.week}
                              marks={<Bar tone="main" share={measureRow.share} />}
                              value={measureRow.value}
                            />
                          ))}
                        />
                      </>
                    }
                  />
                  <OutlineGroup
                    className="min-w-0 flex-1"
                    hasNote
                    label={t("gym.programs.setsByWeek")}
                    note={note2}
                    rows={
                      <OutlineBody
                        className="self-stretch"
                        content={
                          <BarChart
                            className="self-stretch"
                            label={barChartLabel}
                            columns={barColumns.map((barColumn) => (
                              <BarColumn
                                key={barColumn.id}
                                className="min-w-0 flex-1"
                                tone={barColumn.tone}
                                value={barColumn.value}
                                label={barColumn.week}
                                mark={t("gym.programs.assessment")}
                                hasMark={barColumn.hasMark}
                                share={barColumn.share}
                              />
                            ))}
                          />
                        }
                      />
                    }
                  />
                </>
              }
            </ChartPair>
            <PanelRow
              className="self-stretch max-w-190"
              content={
                <Button className="h-8" variant="outline" size="sm" {...enterOrCorrectResultsPress}>
                  {t("gym.programs.enterOrCorrectResults")}
                </Button>
              }
            />
          </>
        }
      />
    </div>
  );
}
