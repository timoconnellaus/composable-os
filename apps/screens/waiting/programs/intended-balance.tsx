import { t } from "@composable-os/pack-programs/messages";
import { Bar, BarCell, LegendKey } from "@composable-os/ui/components/bar-chart";
import { Button } from "@composable-os/ui/components/button";
import { ChartPair } from "@composable-os/ui/components/line-chart";
import { OutlineBody, OutlineGroup, OutlineRow } from "@composable-os/ui/components/outline";
import { PageHeader } from "@composable-os/ui/components/page-layout";
import {
  PlanCell,
  PlanColumn,
  PlanGrid,
  PlanRow,
  PlanTop,
} from "@composable-os/ui/components/plan-grid";
import { RadarChart, RadarMark } from "@composable-os/ui/components/radar-chart";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@composable-os/ui/components/sheet";
import {
  PanelGroup,
  PanelNote,
  PanelRow,
  PanelText,
} from "@composable-os/ui/components/side-panel";
import { ToggleGroup, ToggleGroupItem } from "@composable-os/ui/components/toggle-group";
import { PlusIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { BodyDesktopGap16 } from "../../../../packs/programs/blocks/programs-parts/body-desktop-gap-16";

export interface IntendedBalanceViewBar extends Pick<ComponentProps<typeof Bar>, "share"> {
  id: string;
}

export interface IntendedBalanceViewBar2 extends Pick<ComponentProps<typeof Bar>, "share"> {
  id: string;
  tone: NonNullable<ComponentProps<typeof Bar>["tone"]>;
}

export interface IntendedBalanceViewBarCell {
  id: string;
  value: string;
  bars: IntendedBalanceViewBar2[];
}

export interface IntendedBalanceViewProps {
  intendedBalancePress?: Partial<ComponentProps<typeof Button>>;
  note: string;
  note2: string;
  facts: string;
  facts2: string;
  facts3: string;
  facts4: string;
  note3: string;
  label: string;
  name: string;
  label2: string;
  label3: string;
  bars: IntendedBalanceViewBar[];
  value: string;
  bars2: IntendedBalanceViewBar[];
  value2: string;
  bars3: IntendedBalanceViewBar[];
  value3: string;
  bars4: IntendedBalanceViewBar[];
  value4: string;
  barCells: IntendedBalanceViewBarCell[];
  bars10: IntendedBalanceViewBar[];
  value10: string;
  bars11: IntendedBalanceViewBar[];
  value11: string;
  bars12: IntendedBalanceViewBar[];
  value12: string;
  bars13: IntendedBalanceViewBar[];
  value13: string;
  barCells2: IntendedBalanceViewBarCell[];
  bars19: IntendedBalanceViewBar[];
  value19: string;
  bars20: IntendedBalanceViewBar[];
  value20: string;
  bars21: IntendedBalanceViewBar[];
  value21: string;
  bars22: IntendedBalanceViewBar[];
  value22: string;
  barCells3: IntendedBalanceViewBarCell[];
  bars28: IntendedBalanceViewBar[];
  value28: string;
  bars29: IntendedBalanceViewBar[];
  value29: string;
  bars30: IntendedBalanceViewBar[];
  value30: string;
  bars31: IntendedBalanceViewBar[];
  value31: string;
  bars32: IntendedBalanceViewBar[];
  value32: string;
  bars33: IntendedBalanceViewBar[];
  value33: string;
  bars34: IntendedBalanceViewBar[];
  value34: string;
  bars35: IntendedBalanceViewBar[];
  value35: string;
  value36: string;
  note4: string;
  label4: string;
  name2: string;
  label5: string;
  label6: string;
  barCells4: IntendedBalanceViewBarCell[];
  barCells5: IntendedBalanceViewBarCell[];
  barCells6: IntendedBalanceViewBarCell[];
  barCells7: IntendedBalanceViewBarCell[];
  barCells8: IntendedBalanceViewBarCell[];
  nonePress?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  lightPress?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  somePress?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  mainPress?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  nonePress2?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  lightPress2?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  somePress2?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  mainPress2?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  nonePress3?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  lightPress3?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  somePress3?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  mainPress3?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  nonePress4?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  lightPress4?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  somePress4?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  mainPress4?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  nonePress5?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  lightPress5?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  somePress5?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  mainPress5?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  nonePress6?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  lightPress6?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  somePress6?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  mainPress6?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  nonePress7?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  lightPress7?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  somePress7?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  mainPress7?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  nonePress8?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  lightPress8?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  somePress8?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  mainPress8?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  nonePress9?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  lightPress9?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  somePress9?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  mainPress9?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  nonePress10?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  lightPress10?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  somePress10?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  mainPress10?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  nonePress11?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  lightPress11?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  somePress11?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  mainPress11?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  nonePress12?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  lightPress12?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  somePress12?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  mainPress12?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  nonePress13?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  lightPress13?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  somePress13?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  mainPress13?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  nonePress14?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  lightPress14?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  somePress14?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  mainPress14?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  nonePress15?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  lightPress15?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  somePress15?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  mainPress15?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  name3: string;
  summary: string;
  summary2: string;
  addAClassTypePress?: Partial<ComponentProps<typeof Button>>;
  savePress?: Partial<ComponentProps<typeof Button>>;
  cancelPress?: Partial<ComponentProps<typeof Button>>;
  barShare?: ComponentProps<typeof Bar>["share"];
  radarChartIntended?: ComponentProps<typeof RadarChart>["intended"];
  radarChartEarlier?: ComponentProps<typeof RadarChart>["earlier"];
  radarChartCurrent?: ComponentProps<typeof RadarChart>["current"];
  radarChartAxes?: ComponentProps<typeof RadarChart>["axes"];
  radarChartLabel?: ComponentProps<typeof RadarChart>["label"];
  barShare2?: ComponentProps<typeof Bar>["share"];
  radarChartIntended2?: ComponentProps<typeof RadarChart>["intended"];
  radarChartEarlier2?: ComponentProps<typeof RadarChart>["earlier"];
  radarChartCurrent2?: ComponentProps<typeof RadarChart>["current"];
  radarChartAxes2?: ComponentProps<typeof RadarChart>["axes"];
  radarChartLabel2?: ComponentProps<typeof RadarChart>["label"];
  sheetOnOpenChange?: ComponentProps<typeof Sheet>["onOpenChange"];
}

export function IntendedBalanceView({
  intendedBalancePress,
  note,
  note2,
  facts,
  facts2,
  facts3,
  facts4,
  note3,
  label,
  name,
  label2,
  label3,
  bars,
  value,
  bars2,
  value2,
  bars3,
  value3,
  bars4,
  value4,
  barCells,
  bars10,
  value10,
  bars11,
  value11,
  bars12,
  value12,
  bars13,
  value13,
  barCells2,
  bars19,
  value19,
  bars20,
  value20,
  bars21,
  value21,
  bars22,
  value22,
  barCells3,
  bars28,
  value28,
  bars29,
  value29,
  bars30,
  value30,
  bars31,
  value31,
  bars32,
  value32,
  bars33,
  value33,
  bars34,
  value34,
  bars35,
  value35,
  value36,
  note4,
  label4,
  name2,
  label5,
  label6,
  barCells4,
  barCells5,
  barCells6,
  barCells7,
  barCells8,
  nonePress,
  lightPress,
  somePress,
  mainPress,
  nonePress2,
  lightPress2,
  somePress2,
  mainPress2,
  nonePress3,
  lightPress3,
  somePress3,
  mainPress3,
  nonePress4,
  lightPress4,
  somePress4,
  mainPress4,
  nonePress5,
  lightPress5,
  somePress5,
  mainPress5,
  nonePress6,
  lightPress6,
  somePress6,
  mainPress6,
  nonePress7,
  lightPress7,
  somePress7,
  mainPress7,
  nonePress8,
  lightPress8,
  somePress8,
  mainPress8,
  nonePress9,
  lightPress9,
  somePress9,
  mainPress9,
  nonePress10,
  lightPress10,
  somePress10,
  mainPress10,
  nonePress11,
  lightPress11,
  somePress11,
  mainPress11,
  nonePress12,
  lightPress12,
  somePress12,
  mainPress12,
  nonePress13,
  lightPress13,
  somePress13,
  mainPress13,
  nonePress14,
  lightPress14,
  somePress14,
  mainPress14,
  nonePress15,
  lightPress15,
  somePress15,
  mainPress15,
  name3,
  summary,
  summary2,
  addAClassTypePress,
  savePress,
  cancelPress,
  barShare,
  radarChartIntended,
  radarChartEarlier,
  radarChartCurrent,
  radarChartAxes,
  radarChartLabel,
  barShare2,
  radarChartIntended2,
  radarChartEarlier2,
  radarChartCurrent2,
  radarChartAxes2,
  radarChartLabel2,
  sheetOnOpenChange,
}: IntendedBalanceViewProps) {
  return (
    <div className="flex flex-col items-start">
      <PageHeader
        className="self-stretch"
        title={t("gym.programs.coverage")}
        count={false}
        actions={
          <Button className="h-9" variant="outline" size="default" {...intendedBalancePress}>
            {t("gym.programs.intendedBalance")}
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
                    hasNote
                    label={t("gym.programs.theTimetableTrainingTypes")}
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
                                    label={t("gym.programs.allFourPrograms")}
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
                          </>
                        }
                      />
                    }
                  />
                  <OutlineGroup
                    className="min-w-0 flex-1"
                    hasNote
                    label={t("gym.programs.theTimetableBodyAreas")}
                    note={note2}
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
                                    label={t("gym.programs.allFourPrograms")}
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
              label={t("gym.programs.gaps")}
              note={t("gym.programs.againstTheGymsIntendedBalance")}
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
                    note={t("gym.programs.onlyTheTwoLowerStrengthPrograms")}
                    title={t("gym.programs.conditioning")}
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
                    note={t("gym.programs.noRunningProgramHoldsAny")}
                    title={t("gym.programs.aerobicEndurance")}
                  />
                  <OutlineRow
                    className="self-stretch text-destructive"
                    state="rest"
                    tone="check"
                    facts={facts3}
                    hasFacts
                    hasMore={false}
                    hasNote={false}
                    hasNoteFor={false}
                    hasTag={false}
                    hasUnder={false}
                    label=""
                    title={t("gym.programs.push")}
                  />
                  <OutlineRow
                    className="self-stretch text-destructive"
                    state="rest"
                    tone="check"
                    facts={facts4}
                    hasFacts
                    hasMore={false}
                    hasNote={false}
                    hasNoteFor={false}
                    hasTag={false}
                    hasUnder={false}
                    label=""
                    title={t("gym.programs.pull")}
                  />
                </>
              }
            />
            <OutlineGroup
              className="self-stretch"
              hasNote
              label={t("gym.programs.trainingTypes")}
              note={note3}
              rows={
                <PlanGrid
                  className="self-stretch *:self-stretch w-auto"
                  rows={
                    <>
                      <PlanTop
                        className="self-stretch"
                        cells={
                          <>
                            <PlanColumn className="w-39.5 shrink-0" label={label} />
                            <PlanColumn className="w-39.5 shrink-0" label={name} />
                            <PlanColumn className="w-39.5 shrink-0" label={label2} />
                            <PlanColumn className="w-39.5 shrink-0" label={label3} />
                            <PlanColumn
                              className="w-39.5 shrink-0"
                              label={t("gym.programs.allFour")}
                            />
                            <PlanColumn
                              className="w-39.5 shrink-0"
                              label={t("gym.programs.intended")}
                            />
                          </>
                        }
                      />
                      <PlanRow
                        className="self-stretch"
                        level="item"
                        cells={
                          <>
                            <BarCell
                              className="w-39.5 shrink-0"
                              value={value}
                              bar={bars.map((bar) => (
                                <Bar
                                  key={bar.id}
                                  className="w-6 shrink-0"
                                  tone="main"
                                  share={bar.share}
                                />
                              ))}
                            />
                            <BarCell className="w-39.5 shrink-0" value="–" />
                            <BarCell
                              className="w-39.5 shrink-0"
                              value={value2}
                              bar={bars2.map((bar) => (
                                <Bar
                                  key={bar.id}
                                  className="w-33 shrink-0"
                                  tone="main"
                                  share={bar.share}
                                />
                              ))}
                            />
                            <BarCell
                              className="w-39.5 shrink-0"
                              value={value3}
                              bar={bars3.map((bar) => (
                                <Bar
                                  key={bar.id}
                                  className="w-36 shrink-0"
                                  tone="main"
                                  share={bar.share}
                                />
                              ))}
                            />
                            <BarCell
                              className="w-39.5 shrink-0"
                              value={value4}
                              bar={bars4.map((bar) => (
                                <Bar
                                  key={bar.id}
                                  className="w-18.5 shrink-0"
                                  tone="strong"
                                  share={bar.share}
                                />
                              ))}
                            />
                            <PlanCell
                              className="min-w-0 flex-1 h-11"
                              state="none"
                              shaded={false}
                              hasSecond={false}
                              value={t("gym.programs.main")}
                            />
                          </>
                        }
                        hasTag={false}
                        label=""
                        title={t("gym.programs.strength")}
                      />
                      <PlanRow
                        className="self-stretch"
                        level="item"
                        cells={
                          <>
                            {barCells.map((barCell) => (
                              <BarCell
                                key={barCell.id}
                                className="w-39.5 shrink-0"
                                value={barCell.value}
                                bar={barCell.bars.map((bar) => (
                                  <Bar
                                    key={bar.id}
                                    className="w-6 shrink-0"
                                    tone={bar.tone}
                                    share={bar.share}
                                  />
                                ))}
                              />
                            ))}
                            <PlanCell
                              className="min-w-0 flex-1 h-11"
                              state="none"
                              shaded={false}
                              hasSecond={false}
                              value={t("gym.programs.some")}
                            />
                          </>
                        }
                        hasTag={false}
                        label=""
                        title={t("gym.programs.mobility")}
                      />
                      <PlanRow
                        className="self-stretch"
                        level="item"
                        cells={
                          <>
                            <BarCell
                              className="w-39.5 shrink-0"
                              value={value10}
                              bar={bars10.map((bar) => (
                                <Bar
                                  key={bar.id}
                                  className="w-33 shrink-0"
                                  tone="main"
                                  share={bar.share}
                                />
                              ))}
                            />
                            <BarCell
                              className="w-39.5 shrink-0"
                              value={value11}
                              bar={bars11.map((bar) => (
                                <Bar
                                  key={bar.id}
                                  className="w-6 shrink-0"
                                  tone="main"
                                  share={bar.share}
                                />
                              ))}
                            />
                            <BarCell
                              className="w-39.5 shrink-0"
                              value={value12}
                              bar={bars12.map((bar) => (
                                <Bar
                                  key={bar.id}
                                  className="w-3 shrink-0"
                                  tone="main"
                                  share={bar.share}
                                />
                              ))}
                            />
                            <BarCell className="w-39.5 shrink-0" value="–" />
                            <BarCell
                              className="w-39.5 shrink-0"
                              value={value13}
                              bar={bars13.map((bar) => (
                                <Bar
                                  key={bar.id}
                                  className="w-10.75 shrink-0"
                                  tone="strong"
                                  share={bar.share}
                                />
                              ))}
                            />
                            <PlanCell
                              className="min-w-0 flex-1 h-11"
                              state="none"
                              shaded={false}
                              hasSecond={false}
                              value={t("gym.programs.main")}
                            />
                          </>
                        }
                        hasTag={false}
                        label=""
                        title={t("gym.programs.skill")}
                      />
                      <PlanRow
                        className="self-stretch"
                        level="item"
                        cells={
                          <>
                            {barCells2.map((barCell) => (
                              <BarCell
                                key={barCell.id}
                                className="w-39.5 shrink-0"
                                value={barCell.value}
                                bar={barCell.bars.map((bar) => (
                                  <Bar
                                    key={bar.id}
                                    className="w-9 shrink-0"
                                    tone={bar.tone}
                                    share={bar.share}
                                  />
                                ))}
                              />
                            ))}
                            <PlanCell
                              className="min-w-0 flex-1 h-11"
                              state="none"
                              shaded={false}
                              hasSecond={false}
                              value={t("gym.programs.light")}
                            />
                          </>
                        }
                        hasTag={false}
                        label=""
                        title={t("gym.programs.stabilityAndBalance")}
                      />
                      <PlanRow
                        className="self-stretch"
                        level="item"
                        cells={
                          <>
                            <BarCell
                              className="w-39.5 shrink-0"
                              value={value19}
                              bar={bars19.map((bar) => (
                                <Bar
                                  key={bar.id}
                                  className="w-3 shrink-0"
                                  tone="main"
                                  share={bar.share}
                                />
                              ))}
                            />
                            <BarCell className="w-39.5 shrink-0" value="–" />
                            <BarCell
                              className="w-39.5 shrink-0"
                              value={value20}
                              bar={bars20.map((bar) => (
                                <Bar
                                  key={bar.id}
                                  className="w-9 shrink-0"
                                  tone="main"
                                  share={bar.share}
                                />
                              ))}
                            />
                            <BarCell
                              className="w-39.5 shrink-0"
                              value={value21}
                              bar={bars21.map((bar) => (
                                <Bar
                                  key={bar.id}
                                  className="w-9 shrink-0"
                                  tone="main"
                                  share={bar.share}
                                />
                              ))}
                            />
                            <BarCell
                              className="w-39.5 shrink-0"
                              value={value22}
                              bar={bars22.map((bar) => (
                                <Bar
                                  key={bar.id}
                                  className="w-5.5 shrink-0"
                                  tone="strong"
                                  share={bar.share}
                                />
                              ))}
                            />
                            <PlanCell
                              className="min-w-0 flex-1 h-11"
                              state="none"
                              shaded={false}
                              hasSecond={false}
                              value={t("gym.programs.some")}
                            />
                          </>
                        }
                        hasTag={false}
                        label=""
                        title={t("gym.programs.muscle")}
                      />
                      <PlanRow
                        className="self-stretch"
                        level="item"
                        cells={
                          <>
                            {barCells3.map((barCell) => (
                              <BarCell
                                key={barCell.id}
                                className="w-39.5 shrink-0"
                                value={barCell.value}
                                bar={barCell.bars.map((bar) => (
                                  <Bar
                                    key={bar.id}
                                    className="w-3 shrink-0"
                                    tone={bar.tone}
                                    share={bar.share}
                                  />
                                ))}
                              />
                            ))}
                            <PlanCell
                              className="min-w-0 flex-1 h-11"
                              state="none"
                              shaded={false}
                              hasSecond={false}
                              value={t("gym.programs.light")}
                            />
                          </>
                        }
                        hasTag={false}
                        label=""
                        title={t("gym.programs.muscularEndurance")}
                      />
                      <PlanRow
                        className="self-stretch"
                        level="item"
                        cells={
                          <>
                            <BarCell className="w-39.5 shrink-0" value="–" />
                            <BarCell className="w-39.5 shrink-0" value="–" />
                            <BarCell
                              className="w-39.5 shrink-0"
                              value={value28}
                              bar={bars28.map((bar) => (
                                <Bar
                                  key={bar.id}
                                  className="w-3 shrink-0"
                                  tone="main"
                                  share={bar.share}
                                />
                              ))}
                            />
                            <BarCell
                              className="w-39.5 shrink-0"
                              value={value29}
                              bar={bars29.map((bar) => (
                                <Bar
                                  key={bar.id}
                                  className="w-3 shrink-0"
                                  tone="main"
                                  share={bar.share}
                                />
                              ))}
                            />
                            <BarCell
                              className="w-39.5 shrink-0"
                              value={value30}
                              bar={bars30.map((bar) => (
                                <Bar
                                  key={bar.id}
                                  className="w-1.75 shrink-0"
                                  tone="strong"
                                  share={bar.share}
                                />
                              ))}
                            />
                            <PlanCell
                              className="min-w-0 flex-1 h-11"
                              state="none"
                              shaded={false}
                              hasSecond={false}
                              value={t("gym.programs.light")}
                            />
                          </>
                        }
                        hasTag={false}
                        label=""
                        title={t("gym.programs.power")}
                      />
                      <PlanRow
                        className="self-stretch"
                        level="item"
                        cells={
                          <>
                            <BarCell className="w-39.5 shrink-0" value="–" />
                            <BarCell className="w-39.5 shrink-0" value="–" />
                            <BarCell
                              className="w-39.5 shrink-0"
                              value={value31}
                              bar={bars31.map((bar) => (
                                <Bar
                                  key={bar.id}
                                  className="w-3 shrink-0"
                                  tone="main"
                                  share={bar.share}
                                />
                              ))}
                            />
                            <BarCell
                              className="w-39.5 shrink-0"
                              value={value32}
                              bar={bars32.map((bar) => (
                                <Bar
                                  key={bar.id}
                                  className="w-3 shrink-0"
                                  tone="main"
                                  share={bar.share}
                                />
                              ))}
                            />
                            <BarCell
                              className="w-39.5 shrink-0"
                              value={value33}
                              bar={bars33.map((bar) => (
                                <Bar
                                  key={bar.id}
                                  className="w-1.75 shrink-0"
                                  tone="strong"
                                  share={bar.share}
                                />
                              ))}
                            />
                            <PlanCell
                              className="min-w-0 flex-1 h-11"
                              state="none"
                              shaded={false}
                              hasSecond={false}
                              value={t("gym.programs.some")}
                            />
                          </>
                        }
                        hasTag={false}
                        label=""
                        title={t("gym.programs.conditioning")}
                      />
                      <PlanRow
                        className="self-stretch"
                        level="item"
                        cells={
                          <>
                            <BarCell className="w-39.5 shrink-0" value="–" />
                            <BarCell
                              className="w-39.5 shrink-0"
                              value={value34}
                              bar={bars34.map((bar) => (
                                <Bar
                                  key={bar.id}
                                  className="w-3 shrink-0"
                                  tone="main"
                                  share={bar.share}
                                />
                              ))}
                            />
                            <BarCell className="w-39.5 shrink-0" value="–" />
                            <BarCell className="w-39.5 shrink-0" value="–" />
                            <BarCell
                              className="w-39.5 shrink-0"
                              value={value35}
                              bar={bars35.map((bar) => (
                                <Bar
                                  key={bar.id}
                                  className="w-0.5 shrink-0"
                                  tone="strong"
                                  share={bar.share}
                                />
                              ))}
                            />
                            <PlanCell
                              className="min-w-0 flex-1 h-11"
                              state="none"
                              shaded={false}
                              hasSecond={false}
                              value={t("gym.programs.none")}
                            />
                          </>
                        }
                        hasTag={false}
                        label=""
                        title={t("gym.programs.recoveryAndPrehab")}
                      />
                      <PlanRow
                        className="self-stretch"
                        level="item"
                        cells={
                          <>
                            <BarCell className="w-39.5 shrink-0" value="–" />
                            <BarCell className="w-39.5 shrink-0" value="–" />
                            <BarCell className="w-39.5 shrink-0" value="–" />
                            <BarCell className="w-39.5 shrink-0" value="–" />
                            <BarCell className="w-39.5 shrink-0" value={value36} />
                            <PlanCell
                              className="min-w-0 flex-1 h-11"
                              state="none"
                              shaded={false}
                              hasSecond={false}
                              value={t("gym.programs.light")}
                            />
                          </>
                        }
                        hasTag={false}
                        label=""
                        title={t("gym.programs.aerobicEndurance")}
                      />
                    </>
                  }
                />
              }
            />
            <OutlineGroup
              className="self-stretch"
              hasNote
              label={t("gym.programs.bodyAreas")}
              note={note4}
              rows={
                <PlanGrid
                  className="self-stretch *:self-stretch w-auto"
                  rows={
                    <>
                      <PlanTop
                        className="self-stretch"
                        cells={
                          <>
                            <PlanColumn className="w-39.5 shrink-0" label={label4} />
                            <PlanColumn className="w-39.5 shrink-0" label={name2} />
                            <PlanColumn className="w-39.5 shrink-0" label={label5} />
                            <PlanColumn className="w-39.5 shrink-0" label={label6} />
                            <PlanColumn
                              className="w-39.5 shrink-0"
                              label={t("gym.programs.allFour")}
                            />
                            <PlanColumn
                              className="w-39.5 shrink-0"
                              label={t("gym.programs.intended")}
                            />
                          </>
                        }
                      />
                      <PlanRow
                        className="self-stretch"
                        level="item"
                        cells={
                          <>
                            {barCells4.map((barCell) => (
                              <BarCell
                                key={barCell.id}
                                className="w-39.5 shrink-0"
                                value={barCell.value}
                                bar={barCell.bars.map((bar) => (
                                  <Bar
                                    key={bar.id}
                                    className="w-6 shrink-0"
                                    tone={bar.tone}
                                    share={bar.share}
                                  />
                                ))}
                              />
                            ))}
                            <PlanCell
                              className="min-w-0 flex-1 h-11"
                              state="none"
                              shaded={false}
                              hasSecond={false}
                              value={t("gym.programs.main")}
                            />
                          </>
                        }
                        hasTag={false}
                        label=""
                        title={t("gym.programs.legs")}
                      />
                      <PlanRow
                        className="self-stretch"
                        level="item"
                        cells={
                          <>
                            {barCells5.map((barCell) => (
                              <BarCell
                                key={barCell.id}
                                className="w-39.5 shrink-0"
                                value={barCell.value}
                                bar={barCell.bars.map((bar) => (
                                  <Bar
                                    key={bar.id}
                                    className="w-21 shrink-0"
                                    tone={bar.tone}
                                    share={bar.share}
                                  />
                                ))}
                              />
                            ))}
                            <PlanCell
                              className="min-w-0 flex-1 h-11"
                              state="none"
                              shaded={false}
                              hasSecond={false}
                              value={t("gym.programs.main")}
                            />
                          </>
                        }
                        hasTag={false}
                        label=""
                        title={t("gym.programs.push")}
                      />
                      <PlanRow
                        className="self-stretch"
                        level="item"
                        cells={
                          <>
                            {barCells6.map((barCell) => (
                              <BarCell
                                key={barCell.id}
                                className="w-39.5 shrink-0"
                                value={barCell.value}
                                bar={barCell.bars.map((bar) => (
                                  <Bar
                                    key={bar.id}
                                    className="w-12 shrink-0"
                                    tone={bar.tone}
                                    share={bar.share}
                                  />
                                ))}
                              />
                            ))}
                            <PlanCell
                              className="min-w-0 flex-1 h-11"
                              state="none"
                              shaded={false}
                              hasSecond={false}
                              value={t("gym.programs.main")}
                            />
                          </>
                        }
                        hasTag={false}
                        label=""
                        title={t("gym.programs.pull")}
                      />
                      <PlanRow
                        className="self-stretch"
                        level="item"
                        cells={
                          <>
                            {barCells7.map((barCell) => (
                              <BarCell
                                key={barCell.id}
                                className="w-39.5 shrink-0"
                                value={barCell.value}
                                bar={barCell.bars.map((bar) => (
                                  <Bar
                                    key={bar.id}
                                    className="w-18 shrink-0"
                                    tone={bar.tone}
                                    share={bar.share}
                                  />
                                ))}
                              />
                            ))}
                            <PlanCell
                              className="min-w-0 flex-1 h-11"
                              state="none"
                              shaded={false}
                              hasSecond={false}
                              value={t("gym.programs.some")}
                            />
                          </>
                        }
                        hasTag={false}
                        label=""
                        title={t("gym.programs.core")}
                      />
                      <PlanRow
                        className="self-stretch"
                        level="item"
                        cells={
                          <>
                            {barCells8.map((barCell) => (
                              <BarCell
                                key={barCell.id}
                                className="w-39.5 shrink-0"
                                value={barCell.value}
                                bar={barCell.bars.map((bar) => (
                                  <Bar
                                    key={bar.id}
                                    className="w-3 shrink-0"
                                    tone={bar.tone}
                                    share={bar.share}
                                  />
                                ))}
                              />
                            ))}
                            <PlanCell
                              className="min-w-0 flex-1 h-11"
                              state="none"
                              shaded={false}
                              hasSecond={false}
                              value={t("gym.programs.light")}
                            />
                          </>
                        }
                        hasTag={false}
                        label=""
                        title={t("gym.programs.fullBody")}
                      />
                    </>
                  }
                />
              }
            />
          </>
        }
      />
      <Sheet open onOpenChange={sheetOnOpenChange}>
        <SheetContent side="right" size="wide" showCloseButton>
          <SheetHeader>
            <SheetTitle>{t("gym.programs.intendedBalance")}</SheetTitle>
            <SheetDescription>{t("gym.programs.aLevelForEachTrainingTypeAnd")}</SheetDescription>
          </SheetHeader>
          <SheetBody>
            {
              <>
                <PanelGroup
                  className="self-stretch"
                  content={
                    <>
                      <PanelRow
                        className="self-stretch"
                        content={
                          <>
                            <PanelNote
                              className="min-w-0 flex-1"
                              text={t("gym.programs.strength")}
                            />
                            <ToggleGroup
                              className="w-58 shrink-0 *:self-stretch"
                              defaultValue={"Main"}
                              type="single"
                              variant="outline"
                              size="default"
                              spacing={1}
                            >
                              {
                                <>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.none")}
                                    {...nonePress}
                                  >
                                    {t("gym.programs.none")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.light")}
                                    {...lightPress}
                                  >
                                    {t("gym.programs.light")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.some")}
                                    {...somePress}
                                  >
                                    {t("gym.programs.some")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.main")}
                                    {...mainPress}
                                  >
                                    {t("gym.programs.main")}
                                  </ToggleGroupItem>
                                </>
                              }
                            </ToggleGroup>
                          </>
                        }
                      />
                      <PanelRow
                        className="self-stretch"
                        content={
                          <>
                            <PanelNote className="min-w-0 flex-1" text={t("gym.programs.power")} />
                            <ToggleGroup
                              className="w-58 shrink-0 *:self-stretch"
                              defaultValue={"Light"}
                              type="single"
                              variant="outline"
                              size="default"
                              spacing={1}
                            >
                              {
                                <>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.none")}
                                    {...nonePress2}
                                  >
                                    {t("gym.programs.none")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.light")}
                                    {...lightPress2}
                                  >
                                    {t("gym.programs.light")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.some")}
                                    {...somePress2}
                                  >
                                    {t("gym.programs.some")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.main")}
                                    {...mainPress2}
                                  >
                                    {t("gym.programs.main")}
                                  </ToggleGroupItem>
                                </>
                              }
                            </ToggleGroup>
                          </>
                        }
                      />
                      <PanelRow
                        className="self-stretch"
                        content={
                          <>
                            <PanelNote className="min-w-0 flex-1" text={t("gym.programs.muscle")} />
                            <ToggleGroup
                              className="w-58 shrink-0 *:self-stretch"
                              defaultValue={"Some"}
                              type="single"
                              variant="outline"
                              size="default"
                              spacing={1}
                            >
                              {
                                <>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.none")}
                                    {...nonePress3}
                                  >
                                    {t("gym.programs.none")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.light")}
                                    {...lightPress3}
                                  >
                                    {t("gym.programs.light")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.some")}
                                    {...somePress3}
                                  >
                                    {t("gym.programs.some")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.main")}
                                    {...mainPress3}
                                  >
                                    {t("gym.programs.main")}
                                  </ToggleGroupItem>
                                </>
                              }
                            </ToggleGroup>
                          </>
                        }
                      />
                      <PanelRow
                        className="self-stretch"
                        content={
                          <>
                            <PanelNote
                              className="min-w-0 flex-1"
                              text={t("gym.programs.muscularEndurance")}
                            />
                            <ToggleGroup
                              className="w-58 shrink-0 *:self-stretch"
                              defaultValue={"Light"}
                              type="single"
                              variant="outline"
                              size="default"
                              spacing={1}
                            >
                              {
                                <>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.none")}
                                    {...nonePress4}
                                  >
                                    {t("gym.programs.none")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.light")}
                                    {...lightPress4}
                                  >
                                    {t("gym.programs.light")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.some")}
                                    {...somePress4}
                                  >
                                    {t("gym.programs.some")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.main")}
                                    {...mainPress4}
                                  >
                                    {t("gym.programs.main")}
                                  </ToggleGroupItem>
                                </>
                              }
                            </ToggleGroup>
                          </>
                        }
                      />
                      <PanelRow
                        className="self-stretch"
                        content={
                          <>
                            <PanelNote
                              className="min-w-0 flex-1"
                              text={t("gym.programs.conditioning")}
                            />
                            <ToggleGroup
                              className="w-58 shrink-0 *:self-stretch"
                              defaultValue={"Some"}
                              type="single"
                              variant="outline"
                              size="default"
                              spacing={1}
                            >
                              {
                                <>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.none")}
                                    {...nonePress5}
                                  >
                                    {t("gym.programs.none")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.light")}
                                    {...lightPress5}
                                  >
                                    {t("gym.programs.light")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.some")}
                                    {...somePress5}
                                  >
                                    {t("gym.programs.some")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.main")}
                                    {...mainPress5}
                                  >
                                    {t("gym.programs.main")}
                                  </ToggleGroupItem>
                                </>
                              }
                            </ToggleGroup>
                          </>
                        }
                      />
                      <PanelRow
                        className="self-stretch"
                        content={
                          <>
                            <PanelNote
                              className="min-w-0 flex-1"
                              text={t("gym.programs.aerobicEndurance")}
                            />
                            <ToggleGroup
                              className="w-58 shrink-0 *:self-stretch"
                              defaultValue={"Light"}
                              type="single"
                              variant="outline"
                              size="default"
                              spacing={1}
                            >
                              {
                                <>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.none")}
                                    {...nonePress6}
                                  >
                                    {t("gym.programs.none")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.light")}
                                    {...lightPress6}
                                  >
                                    {t("gym.programs.light")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.some")}
                                    {...somePress6}
                                  >
                                    {t("gym.programs.some")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.main")}
                                    {...mainPress6}
                                  >
                                    {t("gym.programs.main")}
                                  </ToggleGroupItem>
                                </>
                              }
                            </ToggleGroup>
                          </>
                        }
                      />
                      <PanelRow
                        className="self-stretch"
                        content={
                          <>
                            <PanelNote className="min-w-0 flex-1" text={t("gym.programs.skill")} />
                            <ToggleGroup
                              className="w-58 shrink-0 *:self-stretch"
                              defaultValue={"Main"}
                              type="single"
                              variant="outline"
                              size="default"
                              spacing={1}
                            >
                              {
                                <>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.none")}
                                    {...nonePress7}
                                  >
                                    {t("gym.programs.none")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.light")}
                                    {...lightPress7}
                                  >
                                    {t("gym.programs.light")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.some")}
                                    {...somePress7}
                                  >
                                    {t("gym.programs.some")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.main")}
                                    {...mainPress7}
                                  >
                                    {t("gym.programs.main")}
                                  </ToggleGroupItem>
                                </>
                              }
                            </ToggleGroup>
                          </>
                        }
                      />
                      <PanelRow
                        className="self-stretch"
                        content={
                          <>
                            <PanelNote
                              className="min-w-0 flex-1"
                              text={t("gym.programs.mobility")}
                            />
                            <ToggleGroup
                              className="w-58 shrink-0 *:self-stretch"
                              defaultValue={"Some"}
                              type="single"
                              variant="outline"
                              size="default"
                              spacing={1}
                            >
                              {
                                <>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.none")}
                                    {...nonePress8}
                                  >
                                    {t("gym.programs.none")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.light")}
                                    {...lightPress8}
                                  >
                                    {t("gym.programs.light")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.some")}
                                    {...somePress8}
                                  >
                                    {t("gym.programs.some")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.main")}
                                    {...mainPress8}
                                  >
                                    {t("gym.programs.main")}
                                  </ToggleGroupItem>
                                </>
                              }
                            </ToggleGroup>
                          </>
                        }
                      />
                      <PanelRow
                        className="self-stretch"
                        content={
                          <>
                            <PanelNote
                              className="min-w-0 flex-1"
                              text={t("gym.programs.stabilityAndBalance")}
                            />
                            <ToggleGroup
                              className="w-58 shrink-0 *:self-stretch"
                              defaultValue={"Light"}
                              type="single"
                              variant="outline"
                              size="default"
                              spacing={1}
                            >
                              {
                                <>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.none")}
                                    {...nonePress9}
                                  >
                                    {t("gym.programs.none")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.light")}
                                    {...lightPress9}
                                  >
                                    {t("gym.programs.light")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.some")}
                                    {...somePress9}
                                  >
                                    {t("gym.programs.some")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.main")}
                                    {...mainPress9}
                                  >
                                    {t("gym.programs.main")}
                                  </ToggleGroupItem>
                                </>
                              }
                            </ToggleGroup>
                          </>
                        }
                      />
                      <PanelRow
                        className="self-stretch"
                        content={
                          <>
                            <PanelNote
                              className="min-w-0 flex-1"
                              text={t("gym.programs.recoveryAndPrehab")}
                            />
                            <ToggleGroup
                              className="w-58 shrink-0 *:self-stretch"
                              defaultValue={"None"}
                              type="single"
                              variant="outline"
                              size="default"
                              spacing={1}
                            >
                              {
                                <>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.none")}
                                    {...nonePress10}
                                  >
                                    {t("gym.programs.none")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.light")}
                                    {...lightPress10}
                                  >
                                    {t("gym.programs.light")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.some")}
                                    {...somePress10}
                                  >
                                    {t("gym.programs.some")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.main")}
                                    {...mainPress10}
                                  >
                                    {t("gym.programs.main")}
                                  </ToggleGroupItem>
                                </>
                              }
                            </ToggleGroup>
                          </>
                        }
                      />
                    </>
                  }
                  label={t("gym.programs.trainingTypes")}
                />
                <PanelGroup
                  className="self-stretch"
                  content={
                    <>
                      <PanelRow
                        className="self-stretch"
                        content={
                          <>
                            <PanelNote className="min-w-0 flex-1" text={t("gym.programs.push")} />
                            <ToggleGroup
                              className="w-58 shrink-0 *:self-stretch"
                              defaultValue={"Main"}
                              type="single"
                              variant="outline"
                              size="default"
                              spacing={1}
                            >
                              {
                                <>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.none")}
                                    {...nonePress11}
                                  >
                                    {t("gym.programs.none")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.light")}
                                    {...lightPress11}
                                  >
                                    {t("gym.programs.light")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.some")}
                                    {...somePress11}
                                  >
                                    {t("gym.programs.some")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.main")}
                                    {...mainPress11}
                                  >
                                    {t("gym.programs.main")}
                                  </ToggleGroupItem>
                                </>
                              }
                            </ToggleGroup>
                          </>
                        }
                      />
                      <PanelRow
                        className="self-stretch"
                        content={
                          <>
                            <PanelNote className="min-w-0 flex-1" text={t("gym.programs.pull")} />
                            <ToggleGroup
                              className="w-58 shrink-0 *:self-stretch"
                              defaultValue={"Main"}
                              type="single"
                              variant="outline"
                              size="default"
                              spacing={1}
                            >
                              {
                                <>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.none")}
                                    {...nonePress12}
                                  >
                                    {t("gym.programs.none")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.light")}
                                    {...lightPress12}
                                  >
                                    {t("gym.programs.light")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.some")}
                                    {...somePress12}
                                  >
                                    {t("gym.programs.some")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.main")}
                                    {...mainPress12}
                                  >
                                    {t("gym.programs.main")}
                                  </ToggleGroupItem>
                                </>
                              }
                            </ToggleGroup>
                          </>
                        }
                      />
                      <PanelRow
                        className="self-stretch"
                        content={
                          <>
                            <PanelNote className="min-w-0 flex-1" text={t("gym.programs.legs")} />
                            <ToggleGroup
                              className="w-58 shrink-0 *:self-stretch"
                              defaultValue={"Main"}
                              type="single"
                              variant="outline"
                              size="default"
                              spacing={1}
                            >
                              {
                                <>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.none")}
                                    {...nonePress13}
                                  >
                                    {t("gym.programs.none")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.light")}
                                    {...lightPress13}
                                  >
                                    {t("gym.programs.light")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.some")}
                                    {...somePress13}
                                  >
                                    {t("gym.programs.some")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.main")}
                                    {...mainPress13}
                                  >
                                    {t("gym.programs.main")}
                                  </ToggleGroupItem>
                                </>
                              }
                            </ToggleGroup>
                          </>
                        }
                      />
                      <PanelRow
                        className="self-stretch"
                        content={
                          <>
                            <PanelNote className="min-w-0 flex-1" text={t("gym.programs.core")} />
                            <ToggleGroup
                              className="w-58 shrink-0 *:self-stretch"
                              defaultValue={"Some"}
                              type="single"
                              variant="outline"
                              size="default"
                              spacing={1}
                            >
                              {
                                <>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.none")}
                                    {...nonePress14}
                                  >
                                    {t("gym.programs.none")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.light")}
                                    {...lightPress14}
                                  >
                                    {t("gym.programs.light")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.some")}
                                    {...somePress14}
                                  >
                                    {t("gym.programs.some")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.main")}
                                    {...mainPress14}
                                  >
                                    {t("gym.programs.main")}
                                  </ToggleGroupItem>
                                </>
                              }
                            </ToggleGroup>
                          </>
                        }
                      />
                      <PanelRow
                        className="self-stretch"
                        content={
                          <>
                            <PanelNote
                              className="min-w-0 flex-1"
                              text={t("gym.programs.fullBody")}
                            />
                            <ToggleGroup
                              className="w-58 shrink-0 *:self-stretch"
                              defaultValue={"Light"}
                              type="single"
                              variant="outline"
                              size="default"
                              spacing={1}
                            >
                              {
                                <>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.none")}
                                    {...nonePress15}
                                  >
                                    {t("gym.programs.none")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.light")}
                                    {...lightPress15}
                                  >
                                    {t("gym.programs.light")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.some")}
                                    {...somePress15}
                                  >
                                    {t("gym.programs.some")}
                                  </ToggleGroupItem>
                                  <ToggleGroupItem
                                    className="min-w-0 flex-1 h-9 min-w-9"
                                    value={t("gym.programs.main")}
                                    {...mainPress15}
                                  >
                                    {t("gym.programs.main")}
                                  </ToggleGroupItem>
                                </>
                              }
                            </ToggleGroup>
                          </>
                        }
                      />
                    </>
                  }
                  label={t("gym.programs.bodyAreas")}
                />
                <PanelGroup
                  className="self-stretch"
                  content={
                    <>
                      <PanelRow
                        className="self-stretch"
                        content={
                          <>
                            <PanelNote className="min-w-0 flex-1" text={name3} />
                            <PanelText className="w-76 shrink-0" text={summary} />
                          </>
                        }
                      />
                      <PanelRow
                        className="self-stretch"
                        content={
                          <>
                            <PanelNote
                              className="min-w-0 flex-1"
                              text={t("gym.programs.mobility")}
                            />
                            <PanelText className="w-76 shrink-0" text={summary2} />
                          </>
                        }
                      />
                      <Button className="h-8" variant="outline" size="sm" {...addAClassTypePress}>
                        <PlusIcon />
                        {t("gym.programs.addAClassType")}
                      </Button>
                    </>
                  }
                  label={t("gym.programs.classTypesWithTheirOwn")}
                />
              </>
            }
          </SheetBody>
          <SheetFooter>
            {
              <>
                <Button
                  className="h-9 self-stretch w-auto"
                  variant="default"
                  size="default"
                  {...savePress}
                >
                  {t("gym.programs.save")}
                </Button>
                <Button
                  className="h-9 self-stretch w-auto"
                  variant="outline"
                  size="default"
                  {...cancelPress}
                >
                  {t("gym.programs.cancel")}
                </Button>
              </>
            }
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}
