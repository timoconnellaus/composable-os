import { formatDay } from "@composable-os/client";
import { t } from "@composable-os/pack-programs/messages";
import {
  Bar,
  BarChart,
  BarColumn,
  LegendKey,
  MeasureRow,
  Tick,
} from "@composable-os/ui/components/bar-chart";
import { Button } from "@composable-os/ui/components/button";
import { ChartPair } from "@composable-os/ui/components/line-chart";
import { OutlineBody, OutlineGroup, OutlineRow } from "@composable-os/ui/components/outline";
import { PageBack, PageBackMark, PageHeader } from "@composable-os/ui/components/page-layout";
import { RadarChart, RadarMark } from "@composable-os/ui/components/radar-chart";
import { PanelRow } from "@composable-os/ui/components/side-panel";
import { Step, StepTrack } from "@composable-os/ui/components/step-track";
import { PlusIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { BodyDesktopGap16 } from "../../../../packs/programs/blocks/programs-parts/body-desktop-gap-16";

export interface TrainingProfileViewStep {
  id: string;
  name: string;
  number: ComponentProps<typeof Step>["number"];
  state: NonNullable<ComponentProps<typeof Step>["state"]>;
}

export interface TrainingProfileViewBar extends Pick<ComponentProps<typeof Bar>, "share"> {
  id: string;
  tone: NonNullable<ComponentProps<typeof Bar>["tone"]>;
}

export interface TrainingProfileViewOutlineRow {
  id: string;
  facts: string;
  title: string;
}

export interface TrainingProfileViewOutlineRow2 {
  id: string;
  facts: string;
  note: string;
  title: string;
}

export interface TrainingProfileViewOutlineRow3 {
  id: string;
  facts: string;
  note: string;
  name: string;
}

export interface TrainingProfileViewProps {
  addAGoalPress?: Partial<ComponentProps<typeof Button>>;
  summary: string;
  personName: string;
  facts: string;
  note: string;
  name: string;
  facts2: string;
  note2: string;
  tagLabel: string;
  title: string;
  steps: TrainingProfileViewStep[];
  facts3: string;
  note3: string;
  title2: string;
  measure: string;
  name6: string;
  note4: string;
  count: number;
  count2: number;
  name7: string;
  bars: TrainingProfileViewBar[];
  value: string;
  bars2: TrainingProfileViewBar[];
  value2: string;
  bars3: TrainingProfileViewBar[];
  value3: string;
  bars4: TrainingProfileViewBar[];
  value4: string;
  bars5: TrainingProfileViewBar[];
  value5: string;
  bars6: TrainingProfileViewBar[];
  value6: string;
  outlineRows: TrainingProfileViewOutlineRow[];
  name8: string;
  facts6: string;
  note5: string;
  name9: string;
  outlineRows2: TrainingProfileViewOutlineRow2[];
  outlineRows3: TrainingProfileViewOutlineRow3[];
  label: string;
  note11: string;
  month: string;
  value7: ComponentProps<typeof BarColumn>["value"];
  month2: string;
  value8: ComponentProps<typeof BarColumn>["value"];
  month3: string;
  value9: ComponentProps<typeof BarColumn>["value"];
  month4: string;
  value10: ComponentProps<typeof BarColumn>["value"];
  month5: string;
  weight: ComponentProps<typeof BarColumn>["value"];
  name13: string;
  month6: string;
  value11: ComponentProps<typeof BarColumn>["value"];
  month7: string;
  value12: ComponentProps<typeof BarColumn>["value"];
  month8: string;
  value13: ComponentProps<typeof BarColumn>["value"];
  month9: string;
  value14: ComponentProps<typeof BarColumn>["value"];
  month10: string;
  value15: ComponentProps<typeof BarColumn>["value"];
  pageHeaderHref?: ComponentProps<typeof PageBack>["href"];
  barShare?: ComponentProps<typeof Bar>["share"];
  tickAt?: ComponentProps<typeof Tick>["at"];
  barShare2?: ComponentProps<typeof Bar>["share"];
  radarChartIntended?: ComponentProps<typeof RadarChart>["intended"];
  radarChartEarlier?: ComponentProps<typeof RadarChart>["earlier"];
  radarChartCurrent?: ComponentProps<typeof RadarChart>["current"];
  radarChartAxes?: ComponentProps<typeof RadarChart>["axes"];
  radarChartLabel?: ComponentProps<typeof RadarChart>["label"];
  barColumnShare?: ComponentProps<typeof BarColumn>["share"];
  barColumnShare2?: ComponentProps<typeof BarColumn>["share"];
  barColumnShare3?: ComponentProps<typeof BarColumn>["share"];
  barColumnShare4?: ComponentProps<typeof BarColumn>["share"];
  barColumnShare5?: ComponentProps<typeof BarColumn>["share"];
  barChartLabel?: ComponentProps<typeof BarChart>["label"];
  barColumnShare6?: ComponentProps<typeof BarColumn>["share"];
  barColumnShare7?: ComponentProps<typeof BarColumn>["share"];
  barColumnShare8?: ComponentProps<typeof BarColumn>["share"];
  barColumnShare9?: ComponentProps<typeof BarColumn>["share"];
  barColumnShare10?: ComponentProps<typeof BarColumn>["share"];
  barChartLabel2?: ComponentProps<typeof BarChart>["label"];
}

export function TrainingProfileView({
  addAGoalPress,
  summary,
  personName,
  facts,
  note,
  name,
  facts2,
  note2,
  tagLabel,
  title,
  steps,
  facts3,
  note3,
  title2,
  measure,
  name6,
  note4,
  count,
  count2,
  name7,
  bars,
  value,
  bars2,
  value2,
  bars3,
  value3,
  bars4,
  value4,
  bars5,
  value5,
  bars6,
  value6,
  outlineRows,
  name8,
  facts6,
  note5,
  name9,
  outlineRows2,
  outlineRows3,
  label,
  note11,
  month,
  value7,
  month2,
  value8,
  month3,
  value9,
  month4,
  value10,
  month5,
  weight,
  name13,
  month6,
  value11,
  month7,
  value12,
  month8,
  value13,
  month9,
  value14,
  month10,
  value15,
  pageHeaderHref,
  barShare,
  tickAt,
  barShare2,
  radarChartIntended,
  radarChartEarlier,
  radarChartCurrent,
  radarChartAxes,
  radarChartLabel,
  barColumnShare,
  barColumnShare2,
  barColumnShare3,
  barColumnShare4,
  barColumnShare5,
  barChartLabel,
  barColumnShare6,
  barColumnShare7,
  barColumnShare8,
  barColumnShare9,
  barColumnShare10,
  barChartLabel2,
}: TrainingProfileViewProps) {
  return (
    <div className="flex flex-col items-start">
      <PageHeader
        className="self-stretch"
        title={personName}
        description={summary}
        count={false}
        back={
          <PageBack href={pageHeaderHref}>
            <PageBackMark />
            {t("gym.programs.memberProfiles")}
          </PageBack>
        }
        actions={
          <Button className="h-9" variant="outline" size="default" {...addAGoalPress}>
            <PlusIcon />
            {t("gym.programs.addAGoal")}
          </Button>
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
                    hasNote={false}
                    label={t("gym.programs.goals")}
                    rows={
                      <>
                        <OutlineRow
                          className="self-stretch text-destructive"
                          state="rest"
                          tone="check"
                          facts={facts}
                          hasFacts
                          hasMore={false}
                          hasNote
                          hasNoteFor={false}
                          hasTag={false}
                          hasUnder={false}
                          label=""
                          note={note}
                          title={name}
                        />
                        <OutlineRow
                          className="self-stretch"
                          state="rest"
                          tone="plain"
                          facts={facts2}
                          hasFacts
                          hasMore={false}
                          hasNote
                          hasNoteFor={false}
                          hasTag
                          hasUnder
                          label=""
                          note={note2}
                          tag={tagLabel}
                          title={title}
                          under={
                            <StepTrack
                              className="self-stretch"
                              steps={steps.map((step) => (
                                <Step
                                  key={step.id}
                                  className="min-w-0 flex-1"
                                  state={step.state}
                                  name={step.name}
                                  number={step.number}
                                />
                              ))}
                            />
                          }
                        />
                        <OutlineRow
                          className="self-stretch"
                          state="rest"
                          tone="plain"
                          facts={facts3}
                          hasFacts
                          hasMore={false}
                          hasNote
                          hasNoteFor={false}
                          hasTag={false}
                          hasUnder
                          label=""
                          note={note3}
                          title={title2}
                          under={
                            <MeasureRow
                              className="self-stretch"
                              label={measure}
                              marks={
                                <>
                                  <Bar tone="main" share={barShare} />
                                  <Tick className="h-4 shrink-0 w-0.5" at={tickAt} />
                                </>
                              }
                              value=""
                            />
                          }
                        />
                      </>
                    }
                  />
                  <OutlineGroup
                    className="min-w-0 flex-1"
                    hasNote
                    label={t("gym.programs.whatSheTrains", { name: name6 })}
                    note={note4}
                    rows={
                      <OutlineBody
                        className="self-stretch"
                        content={
                          <>
                            <PanelRow
                              className="self-stretch"
                              content={
                                <>
                                  <LegendKey
                                    mark={
                                      <Bar className="w-4 shrink-0" tone="main" share={barShare2} />
                                    }
                                    label={t("gym.programs.lastWeeks", { count })}
                                  />
                                  <LegendKey
                                    mark={<RadarMark shape="earlier" />}
                                    label={t("gym.programs.weeksBefore", { count: count2 })}
                                  />
                                  <LegendKey
                                    mark={
                                      <div className="flex items-center h-2 self-stretch">
                                        <RadarMark shape="intended" />
                                      </div>
                                    }
                                    label={t("gym.programs.whatHerGoalsNeed", { name: name7 })}
                                  />
                                </>
                              }
                            />
                            <RadarChart
                              label={radarChartLabel}
                              axes={radarChartAxes}
                              current={radarChartCurrent}
                              earlier={radarChartEarlier}
                              intended={radarChartIntended}
                            />
                            <MeasureRow
                              className="self-stretch"
                              label={t("gym.programs.strength")}
                              marks={bars.map((bar) => (
                                <Bar key={bar.id} tone={bar.tone} share={bar.share} />
                              ))}
                              value={value}
                            />
                            <MeasureRow
                              className="self-stretch"
                              label={t("gym.programs.skill")}
                              marks={bars2.map((bar) => (
                                <Bar key={bar.id} tone={bar.tone} share={bar.share} />
                              ))}
                              value={value2}
                            />
                            <MeasureRow
                              className="self-stretch"
                              label={t("gym.programs.muscle")}
                              marks={bars3.map((bar) => (
                                <Bar key={bar.id} tone={bar.tone} share={bar.share} />
                              ))}
                              value={value3}
                            />
                            <MeasureRow
                              className="self-stretch"
                              label={t("gym.programs.stabilityAndBalance")}
                              marks={bars4.map((bar) => (
                                <Bar key={bar.id} tone={bar.tone} share={bar.share} />
                              ))}
                              value={value4}
                            />
                            <MeasureRow
                              className="self-stretch"
                              label={t("gym.programs.mobility")}
                              marks={bars5.map((bar) => (
                                <Bar key={bar.id} tone={bar.tone} share={bar.share} />
                              ))}
                              value={value5}
                            />
                            <MeasureRow
                              className="self-stretch"
                              label={t("gym.programs.conditioning")}
                              marks={bars6.map((bar) => (
                                <Bar key={bar.id} tone={bar.tone} share={bar.share} />
                              ))}
                              value={value6}
                            />
                          </>
                        }
                      />
                    }
                  />
                </>
              }
            </ChartPair>
            <OutlineGroup
              className="self-stretch"
              hasNote={false}
              label={t("gym.programs.workingOnNow")}
              rows={outlineRows.map((outlineRow) => (
                <OutlineRow
                  key={outlineRow.id}
                  className="self-stretch"
                  state="rest"
                  tone="plain"
                  facts={outlineRow.facts}
                  hasFacts
                  hasMore={false}
                  hasNote={false}
                  hasNoteFor={false}
                  hasTag={false}
                  hasUnder={false}
                  label=""
                  title={outlineRow.title}
                />
              ))}
            />
            <ChartPair className="self-stretch">
              {
                <>
                  <OutlineGroup
                    className="min-w-0 flex-1"
                    hasNote={false}
                    label={t("gym.programs.classesAndProgramsForHerGoals", { name: name8 })}
                    rows={
                      <>
                        <OutlineRow
                          className="self-stretch text-destructive"
                          state="rest"
                          tone="check"
                          facts={facts6}
                          hasFacts
                          hasMore={false}
                          hasNote
                          hasNoteFor={false}
                          hasTag={false}
                          hasUnder={false}
                          label=""
                          note={note5}
                          title={name9}
                        />
                        {outlineRows2.map((outlineRow) => (
                          <OutlineRow
                            key={outlineRow.id}
                            className="self-stretch"
                            state="rest"
                            tone="plain"
                            facts={outlineRow.facts}
                            hasFacts
                            hasMore={false}
                            hasNote
                            hasNoteFor={false}
                            hasTag={false}
                            hasUnder={false}
                            label=""
                            note={outlineRow.note}
                            title={outlineRow.title}
                          />
                        ))}
                      </>
                    }
                  />
                  <OutlineGroup
                    className="min-w-0 flex-1"
                    hasNote={false}
                    label={t("gym.programs.stepChanges")}
                    rows={outlineRows3.map((outlineRow) => (
                      <OutlineRow
                        key={outlineRow.id}
                        className="self-stretch"
                        state="rest"
                        tone="plain"
                        facts={formatDay(outlineRow.facts, { weekday: "short", year: false })}
                        hasFacts
                        hasMore={false}
                        hasNote
                        hasNoteFor={false}
                        hasTag={false}
                        hasUnder={false}
                        label=""
                        note={outlineRow.note}
                        title={outlineRow.name}
                      />
                    ))}
                  />
                </>
              }
            </ChartPair>
            <ChartPair className="self-stretch">
              {
                <>
                  <OutlineGroup
                    className="min-w-0 flex-1"
                    hasNote
                    label={label}
                    note={note11}
                    rows={
                      <OutlineBody
                        className="self-stretch"
                        content={
                          <BarChart
                            className="self-stretch"
                            label={barChartLabel}
                            columns={
                              <>
                                <BarColumn
                                  className="min-w-0 flex-1 h-32"
                                  tone="main"
                                  value={value7}
                                  label={month}
                                  share={barColumnShare}
                                />
                                <BarColumn
                                  className="min-w-0 flex-1 h-34"
                                  tone="main"
                                  value={value8}
                                  label={month2}
                                  share={barColumnShare2}
                                />
                                <BarColumn
                                  className="min-w-0 flex-1 h-35"
                                  tone="main"
                                  value={value9}
                                  label={month3}
                                  share={barColumnShare3}
                                />
                                <BarColumn
                                  className="min-w-0 flex-1 h-36"
                                  tone="main"
                                  value={value10}
                                  label={month4}
                                  share={barColumnShare4}
                                />
                                <BarColumn
                                  className="min-w-0 flex-1 h-37"
                                  tone="main"
                                  value={weight}
                                  label={month5}
                                  share={barColumnShare5}
                                />
                              </>
                            }
                          />
                        }
                      />
                    }
                  />
                  <OutlineGroup
                    className="min-w-0 flex-1"
                    hasNote
                    label={name13}
                    note={t("gym.programs.seconds")}
                    rows={
                      <OutlineBody
                        className="self-stretch"
                        content={
                          <BarChart
                            className="self-stretch"
                            label={barChartLabel2}
                            columns={
                              <>
                                <BarColumn
                                  className="min-w-0 flex-1 h-23.5"
                                  tone="main"
                                  value={value11}
                                  label={month6}
                                  share={barColumnShare6}
                                />
                                <BarColumn
                                  className="min-w-0 flex-1 h-28"
                                  tone="main"
                                  value={value12}
                                  label={month7}
                                  share={barColumnShare7}
                                />
                                <BarColumn
                                  className="min-w-0 flex-1 h-31"
                                  tone="main"
                                  value={value13}
                                  label={month8}
                                  share={barColumnShare8}
                                />
                                <BarColumn
                                  className="min-w-0 flex-1 h-32.5"
                                  tone="main"
                                  value={value14}
                                  label={month9}
                                  share={barColumnShare9}
                                />
                                <BarColumn
                                  className="min-w-0 flex-1 h-34"
                                  tone="main"
                                  value={value15}
                                  label={month10}
                                  share={barColumnShare10}
                                />
                              </>
                            }
                          />
                        }
                      />
                    }
                  />
                </>
              }
            </ChartPair>
          </>
        }
      />
    </div>
  );
}
