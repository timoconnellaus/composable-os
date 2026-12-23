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
import { PanelRow } from "@composable-os/ui/components/side-panel";
import type { ComponentProps } from "react";
import { BodyDesktopGap16 } from "../../../../packs/programs/blocks/programs-parts/body-desktop-gap-16";

export interface CoverageViewBar extends Pick<ComponentProps<typeof Bar>, "share"> {
  id: string;
}

export interface CoverageViewBar2 extends Pick<ComponentProps<typeof Bar>, "share"> {
  id: string;
  tone: NonNullable<ComponentProps<typeof Bar>["tone"]>;
}

export interface CoverageViewBarCell {
  id: string;
  value: string;
  bars: CoverageViewBar2[];
}

export interface CoverageViewOutlineRow {
  id: string;
  facts: string;
  note: string;
  title: string;
}

export interface CoverageViewProps {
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
  bars: CoverageViewBar[];
  value: string;
  bars2: CoverageViewBar[];
  value2: string;
  bars3: CoverageViewBar[];
  value3: string;
  bars4: CoverageViewBar[];
  value4: string;
  value5: string;
  value11: string;
  barCells: CoverageViewBarCell[];
  bars10: CoverageViewBar[];
  value12: string;
  bars11: CoverageViewBar[];
  value13: string;
  bars12: CoverageViewBar[];
  value14: string;
  bars13: CoverageViewBar[];
  value15: string;
  value16: string;
  value22: string;
  barCells2: CoverageViewBarCell[];
  bars19: CoverageViewBar[];
  value23: string;
  bars20: CoverageViewBar[];
  value24: string;
  bars21: CoverageViewBar[];
  value25: string;
  bars22: CoverageViewBar[];
  value26: string;
  value27: string;
  value33: string;
  barCells3: CoverageViewBarCell[];
  bars28: CoverageViewBar[];
  value34: string;
  bars29: CoverageViewBar[];
  value35: string;
  bars30: CoverageViewBar[];
  value36: string;
  value37: string;
  bars31: CoverageViewBar[];
  value38: string;
  bars32: CoverageViewBar[];
  value39: string;
  bars33: CoverageViewBar[];
  value40: string;
  value41: string;
  bars34: CoverageViewBar[];
  value42: string;
  bars35: CoverageViewBar[];
  value43: string;
  value44: string;
  value45: string;
  value46: string;
  note4: string;
  label4: string;
  name2: string;
  label5: string;
  label6: string;
  value52: string;
  barCells4: CoverageViewBarCell[];
  value58: string;
  barCells5: CoverageViewBarCell[];
  value64: string;
  barCells6: CoverageViewBarCell[];
  value70: string;
  barCells7: CoverageViewBarCell[];
  value76: string;
  barCells8: CoverageViewBarCell[];
  facts5: string;
  note5: string;
  facts6: string;
  facts7: string;
  note6: string;
  facts8: string;
  note7: string;
  facts12: string;
  note11: string;
  name3: string;
  outlineRows: CoverageViewOutlineRow[];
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
}

export function CoverageView({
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
  value5,
  value11,
  barCells,
  bars10,
  value12,
  bars11,
  value13,
  bars12,
  value14,
  bars13,
  value15,
  value16,
  value22,
  barCells2,
  bars19,
  value23,
  bars20,
  value24,
  bars21,
  value25,
  bars22,
  value26,
  value27,
  value33,
  barCells3,
  bars28,
  value34,
  bars29,
  value35,
  bars30,
  value36,
  value37,
  bars31,
  value38,
  bars32,
  value39,
  bars33,
  value40,
  value41,
  bars34,
  value42,
  bars35,
  value43,
  value44,
  value45,
  value46,
  note4,
  label4,
  name2,
  label5,
  label6,
  value52,
  barCells4,
  value58,
  barCells5,
  value64,
  barCells6,
  value70,
  barCells7,
  value76,
  barCells8,
  facts5,
  note5,
  facts6,
  facts7,
  note6,
  facts8,
  note7,
  facts12,
  note11,
  name3,
  outlineRows,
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
}: CoverageViewProps) {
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
                              value={value5}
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
                              value={value11}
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
                              value={value12}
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
                              value={value13}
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
                              value={value14}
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
                              value={value15}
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
                              value={value16}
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
                              value={value22}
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
                              value={value23}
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
                              value={value24}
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
                              value={value25}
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
                              value={value26}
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
                              value={value27}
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
                              value={value33}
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
                              value={value34}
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
                              value={value35}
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
                              value={value36}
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
                              value={value37}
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
                              value={value38}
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
                              value={value39}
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
                              value={value40}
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
                              value={value41}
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
                              value={value42}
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
                              value={value43}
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
                              value={value44}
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
                            <BarCell className="w-39.5 shrink-0" value={value45} />
                            <PlanCell
                              className="min-w-0 flex-1 h-11"
                              state="none"
                              shaded={false}
                              hasSecond={false}
                              value={value46}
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
                              value={value52}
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
                              value={value58}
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
                              value={value64}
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
                              value={value70}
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
                              value={value76}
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
            <ChartPair className="self-stretch">
              {
                <>
                  <OutlineGroup
                    className="min-w-0 flex-1"
                    hasNote
                    label={t("gym.programs.membersGoalsAgainstTheTimetable")}
                    note={t("gym.programs.classesAWeekForEachTraining")}
                    rows={
                      <>
                        <OutlineRow
                          className="self-stretch text-destructive"
                          state="rest"
                          tone="check"
                          facts={facts5}
                          hasFacts
                          hasMore={false}
                          hasNote
                          hasNoteFor={false}
                          hasTag={false}
                          hasUnder={false}
                          label=""
                          note={note5}
                          title={t("gym.programs.mobility")}
                        />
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
                          note={t("gym.programs.noClass")}
                          title={t("gym.programs.aerobicEndurance")}
                        />
                        <OutlineRow
                          className="self-stretch"
                          state="rest"
                          tone="plain"
                          facts={facts7}
                          hasFacts
                          hasMore={false}
                          hasNote
                          hasNoteFor={false}
                          hasTag={false}
                          hasUnder={false}
                          label=""
                          note={note6}
                          title={t("gym.programs.strength")}
                        />
                        <OutlineRow
                          className="self-stretch"
                          state="rest"
                          tone="plain"
                          facts={facts8}
                          hasFacts
                          hasMore={false}
                          hasNote
                          hasNoteFor={false}
                          hasTag={false}
                          hasUnder={false}
                          label=""
                          note={note7}
                          title={t("gym.programs.skill")}
                        />
                      </>
                    }
                  />
                  <OutlineGroup
                    className="min-w-0 flex-1"
                    hasNote
                    label={t("gym.programs.resultsByProgram")}
                    note={t("gym.programs.membersCloserToAGoalSince")}
                    rows={
                      <>
                        {outlineRows.map((outlineRow) => (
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
                        <OutlineRow
                          className="self-stretch text-destructive"
                          state="rest"
                          tone="check"
                          facts={facts12}
                          hasFacts
                          hasMore={false}
                          hasNote
                          hasNoteFor={false}
                          hasTag={false}
                          hasUnder={false}
                          label=""
                          note={note11}
                          title={name3}
                        />
                      </>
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
