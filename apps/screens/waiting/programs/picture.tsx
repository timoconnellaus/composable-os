import { t } from "@composable-os/pack-programs/messages";
import {
  Bar,
  BarChart,
  BarColumn,
  LegendKey,
  MeasureRow,
} from "@composable-os/ui/components/bar-chart";
import { Button } from "@composable-os/ui/components/button";
import { HeatCell } from "@composable-os/ui/components/heat-map";
import { StatusText } from "@composable-os/ui/components/inline-edit";
import { ChartPair, LineChart, LineMark } from "@composable-os/ui/components/line-chart";
import { OutlineBody, OutlineGroup, OutlineRow } from "@composable-os/ui/components/outline";
import { PageHeader } from "@composable-os/ui/components/page-layout";
import {
  PlanColumn,
  PlanGrid,
  PlanHead,
  PlanRow,
  PlanTop,
} from "@composable-os/ui/components/plan-grid";
import { RadarChart, RadarMark } from "@composable-os/ui/components/radar-chart";
import { PanelRow } from "@composable-os/ui/components/side-panel";
import { Step, StepTrack } from "@composable-os/ui/components/step-track";
import { ToggleGroup, ToggleGroupItem } from "@composable-os/ui/components/toggle-group";
import { EllipsisIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { BodyDesktopGap16 } from "../../../../packs/programs/blocks/programs-parts/body-desktop-gap-16";

export interface PictureViewPlanHead {
  id: string;
  label: string;
}

export interface PictureViewPlanColumn {
  id: string;
  label: ComponentProps<typeof PlanColumn>["label"];
}

export interface PictureViewHeatCell extends Pick<ComponentProps<typeof HeatCell>, "level"> {
  id: string;
  value: ComponentProps<typeof HeatCell>["value"];
}

export interface PictureViewStep {
  id: string;
  name: string;
  number: ComponentProps<typeof Step>["number"];
}

export interface PictureViewProps {
  summary: string;
  morePress?: Partial<ComponentProps<typeof Button>>;
  publishPress?: Partial<ComponentProps<typeof Button>>;
  summary2: string;
  programName: string;
  sessionsPress?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  weeks: string;
  toggleGroupItemPress?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  picturePress?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  historyPress?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  note: string;
  measure: string;
  label: string;
  label2: string;
  label3: string;
  planHeads: PictureViewPlanHead[];
  week: string;
  value: ComponentProps<typeof BarColumn>["value"];
  week2: string;
  value2: ComponentProps<typeof BarColumn>["value"];
  week3: string;
  value3: ComponentProps<typeof BarColumn>["value"];
  week4: string;
  value4: ComponentProps<typeof BarColumn>["value"];
  week5: string;
  value5: ComponentProps<typeof BarColumn>["value"];
  week6: string;
  value6: ComponentProps<typeof BarColumn>["value"];
  week7: string;
  value7: ComponentProps<typeof BarColumn>["value"];
  week8: string;
  value8: ComponentProps<typeof BarColumn>["value"];
  note2: string;
  planColumns: PictureViewPlanColumn[];
  heatCells: PictureViewHeatCell[];
  heatCells2: PictureViewHeatCell[];
  heatCells3: PictureViewHeatCell[];
  heatCells4: PictureViewHeatCell[];
  heatCells5: PictureViewHeatCell[];
  value49: ComponentProps<typeof HeatCell>["value"];
  value50: ComponentProps<typeof HeatCell>["value"];
  value51: ComponentProps<typeof HeatCell>["value"];
  value52: ComponentProps<typeof HeatCell>["value"];
  value53: ComponentProps<typeof HeatCell>["value"];
  value54: ComponentProps<typeof HeatCell>["value"];
  value55: ComponentProps<typeof HeatCell>["value"];
  value56: ComponentProps<typeof HeatCell>["value"];
  value57: ComponentProps<typeof HeatCell>["value"];
  value58: ComponentProps<typeof HeatCell>["value"];
  value59: ComponentProps<typeof HeatCell>["value"];
  value60: ComponentProps<typeof HeatCell>["value"];
  value61: ComponentProps<typeof HeatCell>["value"];
  value62: ComponentProps<typeof HeatCell>["value"];
  value63: ComponentProps<typeof HeatCell>["value"];
  value64: ComponentProps<typeof HeatCell>["value"];
  value65: ComponentProps<typeof HeatCell>["value"];
  value66: ComponentProps<typeof HeatCell>["value"];
  value67: ComponentProps<typeof HeatCell>["value"];
  value68: ComponentProps<typeof HeatCell>["value"];
  value69: ComponentProps<typeof HeatCell>["value"];
  value70: ComponentProps<typeof HeatCell>["value"];
  value71: ComponentProps<typeof HeatCell>["value"];
  note3: string;
  value72: string;
  value73: string;
  value74: string;
  value75: string;
  value76: string;
  value77: string;
  value78: string;
  value79: string;
  value80: string;
  facts: string;
  facts2: string;
  note4: string;
  note5: string;
  value81: string;
  value82: string;
  value83: string;
  value84: string;
  value85: string;
  facts3: string;
  tagLabel: string;
  name: string;
  steps: PictureViewStep[];
  facts4: string;
  name6: string;
  steps2: PictureViewStep[];
  facts5: string;
  title: string;
  steps3: PictureViewStep[];
  barShare?: ComponentProps<typeof Bar>["share"];
  barColumnShare?: ComponentProps<typeof BarColumn>["share"];
  barColumnShare2?: ComponentProps<typeof BarColumn>["share"];
  barColumnShare3?: ComponentProps<typeof BarColumn>["share"];
  barColumnShare4?: ComponentProps<typeof BarColumn>["share"];
  barColumnShare5?: ComponentProps<typeof BarColumn>["share"];
  barColumnShare6?: ComponentProps<typeof BarColumn>["share"];
  barColumnShare7?: ComponentProps<typeof BarColumn>["share"];
  lineChartBodyweightHeaviestSetPoints?: ComponentProps<typeof LineChart>["points"];
  lineChartBodyweightHeaviestSetLabel?: ComponentProps<typeof LineChart>["label"];
  barChartLabel?: ComponentProps<typeof BarChart>["label"];
  heatCellLevel?: ComponentProps<typeof HeatCell>["level"];
  heatCellLevel2?: ComponentProps<typeof HeatCell>["level"];
  heatCellLevel3?: ComponentProps<typeof HeatCell>["level"];
  heatCellLevel4?: ComponentProps<typeof HeatCell>["level"];
  heatCellLevel5?: ComponentProps<typeof HeatCell>["level"];
  heatCellLevel6?: ComponentProps<typeof HeatCell>["level"];
  heatCellLevel7?: ComponentProps<typeof HeatCell>["level"];
  heatCellLevel8?: ComponentProps<typeof HeatCell>["level"];
  heatCellLevel9?: ComponentProps<typeof HeatCell>["level"];
  heatCellLevel10?: ComponentProps<typeof HeatCell>["level"];
  heatCellLevel11?: ComponentProps<typeof HeatCell>["level"];
  heatCellLevel12?: ComponentProps<typeof HeatCell>["level"];
  heatCellLevel13?: ComponentProps<typeof HeatCell>["level"];
  heatCellLevel14?: ComponentProps<typeof HeatCell>["level"];
  heatCellLevel15?: ComponentProps<typeof HeatCell>["level"];
  heatCellLevel16?: ComponentProps<typeof HeatCell>["level"];
  heatCellLevel17?: ComponentProps<typeof HeatCell>["level"];
  heatCellLevel18?: ComponentProps<typeof HeatCell>["level"];
  heatCellLevel19?: ComponentProps<typeof HeatCell>["level"];
  heatCellLevel20?: ComponentProps<typeof HeatCell>["level"];
  heatCellLevel21?: ComponentProps<typeof HeatCell>["level"];
  heatCellLevel22?: ComponentProps<typeof HeatCell>["level"];
  heatCellLevel23?: ComponentProps<typeof HeatCell>["level"];
  heatCellLevel24?: ComponentProps<typeof HeatCell>["level"];
  heatCellLevel25?: ComponentProps<typeof HeatCell>["level"];
  heatCellLevel26?: ComponentProps<typeof HeatCell>["level"];
  heatCellLevel27?: ComponentProps<typeof HeatCell>["level"];
  heatCellLevel28?: ComponentProps<typeof HeatCell>["level"];
  heatCellLevel29?: ComponentProps<typeof HeatCell>["level"];
  heatCellLevel30?: ComponentProps<typeof HeatCell>["level"];
  heatCellLevel31?: ComponentProps<typeof HeatCell>["level"];
  heatCellLevel32?: ComponentProps<typeof HeatCell>["level"];
  barShare2?: ComponentProps<typeof Bar>["share"];
  radarChartIntended?: ComponentProps<typeof RadarChart>["intended"];
  radarChartEarlier?: ComponentProps<typeof RadarChart>["earlier"];
  radarChartCurrent?: ComponentProps<typeof RadarChart>["current"];
  radarChartAxes?: ComponentProps<typeof RadarChart>["axes"];
  radarChartLabel?: ComponentProps<typeof RadarChart>["label"];
  barShare3?: ComponentProps<typeof Bar>["share"];
  barShare4?: ComponentProps<typeof Bar>["share"];
  barShare5?: ComponentProps<typeof Bar>["share"];
  barShare6?: ComponentProps<typeof Bar>["share"];
  barShare7?: ComponentProps<typeof Bar>["share"];
  barShare8?: ComponentProps<typeof Bar>["share"];
  barShare9?: ComponentProps<typeof Bar>["share"];
  barShare10?: ComponentProps<typeof Bar>["share"];
  barShare11?: ComponentProps<typeof Bar>["share"];
  barShare12?: ComponentProps<typeof Bar>["share"];
  radarChartIntended2?: ComponentProps<typeof RadarChart>["intended"];
  radarChartEarlier2?: ComponentProps<typeof RadarChart>["earlier"];
  radarChartCurrent2?: ComponentProps<typeof RadarChart>["current"];
  radarChartAxes2?: ComponentProps<typeof RadarChart>["axes"];
  radarChartLabel2?: ComponentProps<typeof RadarChart>["label"];
  barShare13?: ComponentProps<typeof Bar>["share"];
  barShare14?: ComponentProps<typeof Bar>["share"];
  barShare15?: ComponentProps<typeof Bar>["share"];
  barShare16?: ComponentProps<typeof Bar>["share"];
  barShare17?: ComponentProps<typeof Bar>["share"];
}

export function PictureView({
  summary,
  morePress,
  publishPress,
  summary2,
  programName,
  sessionsPress,
  weeks,
  toggleGroupItemPress,
  picturePress,
  historyPress,
  note,
  measure,
  label,
  label2,
  label3,
  planHeads,
  week,
  value,
  week2,
  value2,
  week3,
  value3,
  week4,
  value4,
  week5,
  value5,
  week6,
  value6,
  week7,
  value7,
  week8,
  value8,
  note2,
  planColumns,
  heatCells,
  heatCells2,
  heatCells3,
  heatCells4,
  heatCells5,
  value49,
  value50,
  value51,
  value52,
  value53,
  value54,
  value55,
  value56,
  value57,
  value58,
  value59,
  value60,
  value61,
  value62,
  value63,
  value64,
  value65,
  value66,
  value67,
  value68,
  value69,
  value70,
  value71,
  note3,
  value72,
  value73,
  value74,
  value75,
  value76,
  value77,
  value78,
  value79,
  value80,
  facts,
  facts2,
  note4,
  note5,
  value81,
  value82,
  value83,
  value84,
  value85,
  facts3,
  tagLabel,
  name,
  steps,
  facts4,
  name6,
  steps2,
  facts5,
  title,
  steps3,
  barShare,
  barColumnShare,
  barColumnShare2,
  barColumnShare3,
  barColumnShare4,
  barColumnShare5,
  barColumnShare6,
  barColumnShare7,
  lineChartBodyweightHeaviestSetPoints,
  lineChartBodyweightHeaviestSetLabel,
  barChartLabel,
  heatCellLevel,
  heatCellLevel2,
  heatCellLevel3,
  heatCellLevel4,
  heatCellLevel5,
  heatCellLevel6,
  heatCellLevel7,
  heatCellLevel8,
  heatCellLevel9,
  heatCellLevel10,
  heatCellLevel11,
  heatCellLevel12,
  heatCellLevel13,
  heatCellLevel14,
  heatCellLevel15,
  heatCellLevel16,
  heatCellLevel17,
  heatCellLevel18,
  heatCellLevel19,
  heatCellLevel20,
  heatCellLevel21,
  heatCellLevel22,
  heatCellLevel23,
  heatCellLevel24,
  heatCellLevel25,
  heatCellLevel26,
  heatCellLevel27,
  heatCellLevel28,
  heatCellLevel29,
  heatCellLevel30,
  heatCellLevel31,
  heatCellLevel32,
  barShare2,
  radarChartIntended,
  radarChartEarlier,
  radarChartCurrent,
  radarChartAxes,
  radarChartLabel,
  barShare3,
  barShare4,
  barShare5,
  barShare6,
  barShare7,
  barShare8,
  barShare9,
  barShare10,
  barShare11,
  barShare12,
  radarChartIntended2,
  radarChartEarlier2,
  radarChartCurrent2,
  radarChartAxes2,
  radarChartLabel2,
  barShare13,
  barShare14,
  barShare15,
  barShare16,
  barShare17,
}: PictureViewProps) {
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
            <Button className="h-9" variant="default" size="default" {...publishPress}>
              {t("gym.programs.publish")}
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
                    label={t("gym.programs.loadByWeek")}
                    note={note}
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
                                      <Bar className="w-4 shrink-0" tone="main" share={barShare} />
                                    }
                                    label={t("gym.programs.sets")}
                                  />
                                  <LegendKey
                                    mark={
                                      <div className="flex items-center h-2 self-stretch">
                                        <LineMark tone="line" />
                                      </div>
                                    }
                                    label={measure}
                                  />
                                </>
                              }
                            />
                            <PanelRow
                              className="self-stretch"
                              content={
                                <>
                                  <PlanHead className="w-52.75 shrink-0" label={label} />
                                  <PlanHead className="w-16.25 shrink-0" label={label2} />
                                  <PlanHead className="w-34.5 shrink-0" label={label3} />
                                  {planHeads.map((planHead) => (
                                    <PlanHead
                                      key={planHead.id}
                                      className="w-16.25 shrink-0"
                                      label={planHead.label}
                                    />
                                  ))}
                                </>
                              }
                            />
                            <BarChart
                              className="self-stretch"
                              label={barChartLabel}
                              columns={
                                <div className="flex pt-12 items-end min-w-0 flex-1 self-stretch">
                                  <BarColumn
                                    className="min-w-0 flex-1 h-39"
                                    tone="main"
                                    value={value}
                                    label={week}
                                    mark={t("gym.programs.assessment")}
                                    hasMark
                                    share={barColumnShare}
                                  />
                                  <BarColumn
                                    className="min-w-0 flex-1 h-34.5"
                                    tone="main"
                                    value={value2}
                                    label={week2}
                                    share={barColumnShare2}
                                  />
                                  <BarColumn
                                    className="min-w-0 flex-1 h-35.75"
                                    tone="main"
                                    value={value3}
                                    label={week3}
                                    share={barColumnShare3}
                                  />
                                  <BarColumn
                                    className="min-w-0 flex-1 h-28.5"
                                    tone="quiet"
                                    value={value4}
                                    label={week4}
                                    share={barColumnShare4}
                                  />
                                  <BarColumn
                                    className="min-w-0 flex-1 h-38"
                                    tone="main"
                                    value={value5}
                                    label={week5}
                                    share={barColumnShare5}
                                  />
                                  <BarColumn
                                    className="min-w-0 flex-1 h-39.25"
                                    tone="main"
                                    value={value6}
                                    label={week6}
                                    share={barColumnShare6}
                                  />
                                  <BarColumn
                                    className="min-w-0 flex-1 h-31"
                                    tone="main"
                                    value={value7}
                                    label={week7}
                                    share={barColumnShare7}
                                  />
                                  <BarColumn
                                    className="min-w-0 flex-1 h-26"
                                    tone="main"
                                    value={value8}
                                    label={week8}
                                    mark={t("gym.programs.assessment")}
                                    hasMark
                                    share={barColumnShare}
                                  />
                                </div>
                              }
                              overlay={
                                <LineChart
                                  label={lineChartBodyweightHeaviestSetLabel}
                                  points={lineChartBodyweightHeaviestSetPoints}
                                />
                              }
                            />
                          </>
                        }
                      />
                    }
                  />
                  <OutlineGroup
                    className="min-w-0 flex-1"
                    hasNote
                    label={t("gym.programs.typesByWeek")}
                    note={note2}
                    rows={
                      <PlanGrid
                        className="self-stretch *:self-stretch w-auto"
                        rows={
                          <>
                            <PlanTop
                              className="self-stretch"
                              cells={planColumns.map((planColumn) => (
                                <PlanColumn
                                  key={planColumn.id}
                                  className="min-w-0 max-w-12.5 flex-1"
                                  label={planColumn.label}
                                />
                              ))}
                            />
                            <PlanRow
                              className="self-stretch"
                              level="item"
                              cells={
                                <div className="flex min-w-0 flex-1 items-start h-11 self-stretch">
                                  {heatCells.map((heatCell) => (
                                    <HeatCell
                                      key={heatCell.id}
                                      className="min-w-0 max-w-12.5 flex-1 self-stretch"
                                      level={heatCell.level}
                                      value={heatCell.value}
                                    />
                                  ))}
                                </div>
                              }
                              hasTag={false}
                              label=""
                              title={t("gym.programs.strength")}
                            />
                            <PlanRow
                              className="self-stretch"
                              level="item"
                              cells={
                                <div className="flex min-w-0 flex-1 items-start h-11 self-stretch">
                                  {heatCells2.map((heatCell) => (
                                    <HeatCell
                                      key={heatCell.id}
                                      className="min-w-0 max-w-12.5 flex-1 self-stretch"
                                      level={heatCell.level}
                                      value={heatCell.value}
                                    />
                                  ))}
                                </div>
                              }
                              hasTag={false}
                              label=""
                              title={t("gym.programs.skill")}
                            />
                            <PlanRow
                              className="self-stretch"
                              level="item"
                              cells={
                                <div className="flex min-w-0 flex-1 items-start h-11 self-stretch">
                                  {heatCells3.map((heatCell) => (
                                    <HeatCell
                                      key={heatCell.id}
                                      className="min-w-0 max-w-12.5 flex-1 self-stretch"
                                      level={heatCell.level}
                                      value={heatCell.value}
                                    />
                                  ))}
                                </div>
                              }
                              hasTag={false}
                              label=""
                              title={t("gym.programs.muscle")}
                            />
                            <PlanRow
                              className="self-stretch"
                              level="item"
                              cells={
                                <div className="flex min-w-0 flex-1 items-start h-11 self-stretch">
                                  {heatCells4.map((heatCell) => (
                                    <HeatCell
                                      key={heatCell.id}
                                      className="min-w-0 max-w-12.5 flex-1 self-stretch"
                                      level={heatCell.level}
                                      value={heatCell.value}
                                    />
                                  ))}
                                </div>
                              }
                              hasTag={false}
                              label=""
                              title={t("gym.programs.stabilityAndBalance")}
                            />
                            <PlanRow
                              className="self-stretch"
                              level="item"
                              cells={
                                <div className="flex min-w-0 flex-1 items-start h-11 self-stretch">
                                  {heatCells5.map((heatCell) => (
                                    <HeatCell
                                      key={heatCell.id}
                                      className="min-w-0 max-w-12.5 flex-1 self-stretch"
                                      level={heatCell.level}
                                      value={heatCell.value}
                                    />
                                  ))}
                                </div>
                              }
                              hasTag={false}
                              label=""
                              title={t("gym.programs.mobility")}
                            />
                            <PlanRow
                              className="self-stretch"
                              level="item"
                              cells={
                                <div className="flex min-w-0 flex-1 items-start h-11 self-stretch">
                                  <HeatCell
                                    className="min-w-0 max-w-12.5 flex-1 self-stretch"
                                    level={heatCellLevel}
                                    value={value49}
                                  />
                                  <HeatCell
                                    className="min-w-0 max-w-12.5 flex-1 self-stretch"
                                    level={heatCellLevel2}
                                    value={value50}
                                  />
                                  <HeatCell
                                    className="min-w-0 max-w-12.5 flex-1 self-stretch"
                                    level={heatCellLevel3}
                                    value={value51}
                                  />
                                  <HeatCell
                                    className="min-w-0 max-w-12.5 flex-1 self-stretch"
                                    level={heatCellLevel4}
                                    value={value52}
                                  />
                                  <HeatCell
                                    className="min-w-0 max-w-12.5 flex-1 self-stretch"
                                    level={heatCellLevel5}
                                    value={value53}
                                  />
                                  <HeatCell
                                    className="min-w-0 max-w-12.5 flex-1 self-stretch"
                                    level={heatCellLevel6}
                                    value={value54}
                                  />
                                  <HeatCell
                                    className="min-w-0 max-w-12.5 flex-1 self-stretch"
                                    level={heatCellLevel7}
                                    value={value55}
                                  />
                                  <HeatCell
                                    className="min-w-0 max-w-12.5 flex-1 self-stretch"
                                    level={heatCellLevel8}
                                    value="–"
                                  />
                                </div>
                              }
                              hasTag={false}
                              label=""
                              title={t("gym.programs.conditioning")}
                            />
                            <PlanRow
                              className="self-stretch"
                              level="item"
                              cells={
                                <div className="flex min-w-0 flex-1 items-start h-11 self-stretch">
                                  <HeatCell
                                    className="min-w-0 max-w-12.5 flex-1 self-stretch"
                                    level={heatCellLevel9}
                                    value={value56}
                                  />
                                  <HeatCell
                                    className="min-w-0 max-w-12.5 flex-1 self-stretch"
                                    level={heatCellLevel10}
                                    value={value57}
                                  />
                                  <HeatCell
                                    className="min-w-0 max-w-12.5 flex-1 self-stretch"
                                    level={heatCellLevel11}
                                    value={value58}
                                  />
                                  <HeatCell
                                    className="min-w-0 max-w-12.5 flex-1 self-stretch"
                                    level={heatCellLevel12}
                                    value="–"
                                  />
                                  <HeatCell
                                    className="min-w-0 max-w-12.5 flex-1 self-stretch"
                                    level={heatCellLevel13}
                                    value={value59}
                                  />
                                  <HeatCell
                                    className="min-w-0 max-w-12.5 flex-1 self-stretch"
                                    level={heatCellLevel14}
                                    value={value60}
                                  />
                                  <HeatCell
                                    className="min-w-0 max-w-12.5 flex-1 self-stretch"
                                    level={heatCellLevel15}
                                    value={value61}
                                  />
                                  <HeatCell
                                    className="min-w-0 max-w-12.5 flex-1 self-stretch"
                                    level={heatCellLevel16}
                                    value={value62}
                                  />
                                </div>
                              }
                              hasTag={false}
                              label=""
                              title={t("gym.programs.power")}
                            />
                            <PlanRow
                              className="self-stretch"
                              level="item"
                              cells={
                                <div className="flex min-w-0 flex-1 items-start h-11 self-stretch">
                                  <HeatCell
                                    className="min-w-0 max-w-12.5 flex-1 self-stretch"
                                    level={heatCellLevel17}
                                    value={value63}
                                  />
                                  <HeatCell
                                    className="min-w-0 max-w-12.5 flex-1 self-stretch"
                                    level={heatCellLevel18}
                                    value={value64}
                                  />
                                  <HeatCell
                                    className="min-w-0 max-w-12.5 flex-1 self-stretch"
                                    level={heatCellLevel19}
                                    value={value65}
                                  />
                                  <HeatCell
                                    className="min-w-0 max-w-12.5 flex-1 self-stretch"
                                    level={heatCellLevel20}
                                    value={value66}
                                  />
                                  <HeatCell
                                    className="min-w-0 max-w-12.5 flex-1 self-stretch"
                                    level={heatCellLevel21}
                                    value={value67}
                                  />
                                  <HeatCell
                                    className="min-w-0 max-w-12.5 flex-1 self-stretch"
                                    level={heatCellLevel22}
                                    value={value68}
                                  />
                                  <HeatCell
                                    className="min-w-0 max-w-12.5 flex-1 self-stretch"
                                    level={heatCellLevel23}
                                    value={value69}
                                  />
                                  <HeatCell
                                    className="min-w-0 max-w-12.5 flex-1 self-stretch"
                                    level={heatCellLevel24}
                                    value="–"
                                  />
                                </div>
                              }
                              hasTag={false}
                              label=""
                              title={t("gym.programs.muscularEndurance")}
                            />
                            <PlanRow
                              className="self-stretch"
                              level="item"
                              cells={
                                <div className="flex min-w-0 flex-1 items-start h-11 self-stretch">
                                  <HeatCell
                                    className="min-w-0 max-w-12.5 flex-1 self-stretch"
                                    level={heatCellLevel25}
                                    value={value70}
                                  />
                                  <HeatCell
                                    className="min-w-0 max-w-12.5 flex-1 self-stretch"
                                    level={heatCellLevel26}
                                    value="–"
                                  />
                                  <HeatCell
                                    className="min-w-0 max-w-12.5 flex-1 self-stretch"
                                    level={heatCellLevel27}
                                    value="–"
                                  />
                                  <HeatCell
                                    className="min-w-0 max-w-12.5 flex-1 self-stretch"
                                    level={heatCellLevel28}
                                    value="–"
                                  />
                                  <HeatCell
                                    className="min-w-0 max-w-12.5 flex-1 self-stretch"
                                    level={heatCellLevel29}
                                    value="–"
                                  />
                                  <HeatCell
                                    className="min-w-0 max-w-12.5 flex-1 self-stretch"
                                    level={heatCellLevel30}
                                    value="–"
                                  />
                                  <HeatCell
                                    className="min-w-0 max-w-12.5 flex-1 self-stretch"
                                    level={heatCellLevel31}
                                    value="–"
                                  />
                                  <HeatCell
                                    className="min-w-0 max-w-12.5 flex-1 self-stretch"
                                    level={heatCellLevel32}
                                    value={value71}
                                  />
                                </div>
                              }
                              hasTag={false}
                              label=""
                              title={t("gym.programs.assessments")}
                            />
                          </>
                        }
                      />
                    }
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
                    label={t("gym.programs.trainingTypes")}
                    note={note3}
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
                                    label={t("gym.programs.thisProgram")}
                                  />
                                  <LegendKey
                                    mark={
                                      <div className="flex items-center h-2 self-stretch">
                                        <RadarMark shape="intended" />
                                      </div>
                                    }
                                    label={t("gym.programs.intendedBalance")}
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
                              marks={<Bar tone="main" share={barShare3} />}
                              value={value72}
                            />
                            <MeasureRow
                              className="self-stretch"
                              label={t("gym.programs.skill")}
                              marks={<Bar tone="main" share={barShare4} />}
                              value={value73}
                            />
                            <MeasureRow
                              className="self-stretch"
                              label={t("gym.programs.muscle")}
                              marks={<Bar tone="main" share={barShare5} />}
                              value={value74}
                            />
                            <MeasureRow
                              className="self-stretch"
                              label={t("gym.programs.stabilityAndBalance")}
                              marks={<Bar tone="main" share={barShare6} />}
                              value={value75}
                            />
                            <MeasureRow
                              className="self-stretch"
                              label={t("gym.programs.mobility")}
                              marks={<Bar tone="main" share={barShare7} />}
                              value={value76}
                            />
                            <MeasureRow
                              className="self-stretch"
                              label={t("gym.programs.conditioning")}
                              marks={<Bar tone="main" share={barShare8} />}
                              value={value77}
                            />
                            <MeasureRow
                              className="self-stretch"
                              label={t("gym.programs.power")}
                              marks={<Bar tone="main" share={barShare9} />}
                              value={value78}
                            />
                            <MeasureRow
                              className="self-stretch"
                              label={t("gym.programs.muscularEndurance")}
                              marks={<Bar tone="main" share={barShare10} />}
                              value={value79}
                            />
                            <MeasureRow
                              className="self-stretch"
                              label={t("gym.programs.aerobicEndurance")}
                              marks={<Bar tone="main" share={barShare11} />}
                              value={value80}
                            />
                            <OutlineRow
                              className="self-stretch text-destructive"
                              state="rest"
                              tone="plain"
                              facts={facts}
                              hasFacts
                              hasMore={false}
                              hasNote
                              hasNoteFor={false}
                              hasTag={false}
                              hasUnder={false}
                              label=""
                              note={t("gym.programs.countedNotOnTheRadar")}
                              title={t("gym.programs.recoveryAndPrehab")}
                            />
                            <OutlineRow
                              className="self-stretch text-destructive"
                              state="rest"
                              tone="check"
                              facts={facts2}
                              hasFacts
                              hasMore={false}
                              hasNote
                              hasNoteFor={false}
                              hasTag={false}
                              hasUnder={false}
                              label=""
                              note={note4}
                              title={t("gym.programs.noType")}
                            />
                          </>
                        }
                      />
                    }
                  />
                  <OutlineGroup
                    className="min-w-0 flex-1"
                    hasNote
                    label={t("gym.programs.bodyAreas")}
                    note={note5}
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
                                      <Bar
                                        className="w-4 shrink-0"
                                        tone="main"
                                        share={barShare12}
                                      />
                                    }
                                    label={t("gym.programs.thisProgram")}
                                  />
                                  <LegendKey
                                    mark={
                                      <div className="flex items-center h-2 self-stretch">
                                        <RadarMark shape="intended" />
                                      </div>
                                    }
                                    label={t("gym.programs.intendedBalance")}
                                  />
                                </>
                              }
                            />
                            <RadarChart
                              label={radarChartLabel2}
                              axes={radarChartAxes2}
                              current={radarChartCurrent2}
                              earlier={radarChartEarlier2}
                              intended={radarChartIntended2}
                            />
                            <MeasureRow
                              className="self-stretch"
                              label={t("gym.programs.push")}
                              marks={<Bar tone="main" share={barShare13} />}
                              value={value81}
                            />
                            <MeasureRow
                              className="self-stretch"
                              label={t("gym.programs.pull")}
                              marks={<Bar tone="main" share={barShare14} />}
                              value={value82}
                            />
                            <MeasureRow
                              className="self-stretch"
                              label={t("gym.programs.legs")}
                              marks={<Bar tone="main" share={barShare15} />}
                              value={value83}
                            />
                            <MeasureRow
                              className="self-stretch"
                              label={t("gym.programs.core")}
                              marks={<Bar tone="main" share={barShare16} />}
                              value={value84}
                            />
                            <MeasureRow
                              className="self-stretch"
                              label={t("gym.programs.fullBody")}
                              marks={<Bar tone="main" share={barShare17} />}
                              value={value85}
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
              hasNote
              label={t("gym.programs.goalLadders")}
              note={t("gym.programs.plannedStepsByWeek")}
              rows={
                <>
                  <OutlineRow
                    className="self-stretch"
                    state="rest"
                    tone="plain"
                    facts={facts3}
                    hasFacts
                    hasMore={false}
                    hasNote={false}
                    hasNoteFor={false}
                    hasTag
                    hasUnder
                    label=""
                    tag={tagLabel}
                    title={name}
                    under={
                      <StepTrack
                        className="self-stretch"
                        steps={steps.map((step) => (
                          <Step
                            key={step.id}
                            className="min-w-0 flex-1"
                            state="planned"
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
                    facts={facts4}
                    hasFacts
                    hasMore={false}
                    hasNote={false}
                    hasNoteFor={false}
                    hasTag={false}
                    hasUnder
                    label=""
                    title={name6}
                    under={
                      <StepTrack
                        className="self-stretch"
                        steps={steps2.map((step) => (
                          <Step
                            key={step.id}
                            className="min-w-0 flex-1"
                            state="planned"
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
                    facts={facts5}
                    hasFacts
                    hasMore={false}
                    hasNote={false}
                    hasNoteFor={false}
                    hasTag={false}
                    hasUnder
                    label=""
                    title={title}
                    under={
                      <StepTrack
                        className="self-stretch"
                        steps={steps3.map((step) => (
                          <Step
                            key={step.id}
                            className="min-w-0 flex-1"
                            state="planned"
                            name={step.name}
                            number={step.number}
                          />
                        ))}
                      />
                    }
                  />
                </>
              }
            />
          </>
        }
      />
    </div>
  );
}
