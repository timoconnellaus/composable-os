import { t } from "@composable-os/pack-programs/messages";
import { Bar, BarCell, LegendKey } from "@composable-os/ui/components/bar-chart";
import { ChartPair } from "@composable-os/ui/components/line-chart";
import { OutlineBody, OutlineGroup, OutlineRow } from "@composable-os/ui/components/outline";
import { PageHeader } from "@composable-os/ui/components/page-layout";
import { PlanColumn, PlanGrid, PlanRow, PlanTop } from "@composable-os/ui/components/plan-grid";
import { RadarChart, RadarMark } from "@composable-os/ui/components/radar-chart";
import { PanelRow } from "@composable-os/ui/components/side-panel";
import type { ComponentProps } from "react";
import { BodyDesktopGap16 } from "../../../../packs/programs/blocks/programs-parts/body-desktop-gap-16";

export interface CoachesViewLegendKey extends Pick<ComponentProps<typeof Bar>, "share"> {
  id: string;
}

export interface CoachesViewBar extends Pick<ComponentProps<typeof Bar>, "share"> {
  id: string;
}

export interface CoachesViewBar2 extends Pick<ComponentProps<typeof Bar>, "share"> {
  id: string;
  tone: NonNullable<ComponentProps<typeof Bar>["tone"]>;
}

export interface CoachesViewBarCell {
  id: string;
  value: string;
  bars: CoachesViewBar2[];
}

export interface CoachesViewProps {
  label: string;
  legendKeys: CoachesViewLegendKey[];
  label2: string;
  legendKeys2: CoachesViewLegendKey[];
  label3: string;
  summary: string;
  legendKeys3: CoachesViewLegendKey[];
  facts: string;
  facts2: string;
  note: string;
  facts3: string;
  note2: string;
  facts4: string;
  facts5: string;
  note3: string;
  facts6: string;
  note4: string;
  label4: string;
  label5: string;
  label6: string;
  bars: CoachesViewBar[];
  value: string;
  bars2: CoachesViewBar[];
  value2: string;
  bars3: CoachesViewBar[];
  value3: ComponentProps<typeof BarCell>["value"];
  barCells: CoachesViewBarCell[];
  barCells2: CoachesViewBarCell[];
  bars12: CoachesViewBar[];
  value12: string;
  bars13: CoachesViewBar[];
  value13: string;
  bars14: CoachesViewBar[];
  value14: ComponentProps<typeof BarCell>["value"];
  bars15: CoachesViewBar[];
  value15: string;
  bars16: CoachesViewBar[];
  value16: string;
  bars17: CoachesViewBar[];
  value17: ComponentProps<typeof BarCell>["value"];
  barCells3: CoachesViewBarCell[];
  bars22: CoachesViewBar[];
  value22: ComponentProps<typeof BarCell>["value"];
  bars23: CoachesViewBar[];
  value23: ComponentProps<typeof BarCell>["value"];
  barShare?: ComponentProps<typeof Bar>["share"];
  radarChartIntended?: ComponentProps<typeof RadarChart>["intended"];
  radarChartEarlier?: ComponentProps<typeof RadarChart>["earlier"];
  radarChartCurrent?: ComponentProps<typeof RadarChart>["current"];
  radarChartAxes?: ComponentProps<typeof RadarChart>["axes"];
  radarChartLabel?: ComponentProps<typeof RadarChart>["label"];
  radarChartIntended2?: ComponentProps<typeof RadarChart>["intended"];
  radarChartEarlier2?: ComponentProps<typeof RadarChart>["earlier"];
  radarChartCurrent2?: ComponentProps<typeof RadarChart>["current"];
  radarChartAxes2?: ComponentProps<typeof RadarChart>["axes"];
  radarChartLabel2?: ComponentProps<typeof RadarChart>["label"];
  radarChartIntended3?: ComponentProps<typeof RadarChart>["intended"];
  radarChartEarlier3?: ComponentProps<typeof RadarChart>["earlier"];
  radarChartCurrent3?: ComponentProps<typeof RadarChart>["current"];
  radarChartAxes3?: ComponentProps<typeof RadarChart>["axes"];
  radarChartLabel3?: ComponentProps<typeof RadarChart>["label"];
  radarChartIntended4?: ComponentProps<typeof RadarChart>["intended"];
  radarChartEarlier4?: ComponentProps<typeof RadarChart>["earlier"];
  radarChartCurrent4?: ComponentProps<typeof RadarChart>["current"];
  radarChartAxes4?: ComponentProps<typeof RadarChart>["axes"];
  radarChartLabel4?: ComponentProps<typeof RadarChart>["label"];
}

export function CoachesView({
  label,
  legendKeys,
  label2,
  legendKeys2,
  label3,
  summary,
  legendKeys3,
  facts,
  facts2,
  note,
  facts3,
  note2,
  facts4,
  facts5,
  note3,
  facts6,
  note4,
  label4,
  label5,
  label6,
  bars,
  value,
  bars2,
  value2,
  bars3,
  value3,
  barCells,
  barCells2,
  bars12,
  value12,
  bars13,
  value13,
  bars14,
  value14,
  bars15,
  value15,
  bars16,
  value16,
  bars17,
  value17,
  barCells3,
  bars22,
  value22,
  bars23,
  value23,
  barShare,
  radarChartIntended,
  radarChartEarlier,
  radarChartCurrent,
  radarChartAxes,
  radarChartLabel,
  radarChartIntended2,
  radarChartEarlier2,
  radarChartCurrent2,
  radarChartAxes2,
  radarChartLabel2,
  radarChartIntended3,
  radarChartEarlier3,
  radarChartCurrent3,
  radarChartAxes3,
  radarChartLabel3,
  radarChartIntended4,
  radarChartEarlier4,
  radarChartCurrent4,
  radarChartAxes4,
  radarChartLabel4,
}: CoachesViewProps) {
  return (
    <div className="flex flex-col items-start">
      <PageHeader className="self-stretch" title={t("gym.programs.coaches")} count={false} />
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
                    label={t("gym.programs.theGym")}
                    note={t("gym.programs.whatCoachesCoverAgainstWhatMembers")}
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
                                    label={t("gym.programs.coachingAllCoaches")}
                                  />
                                  <LegendKey
                                    mark={
                                      <div className="flex items-center h-2 self-stretch">
                                        <RadarMark shape="intended" />
                                      </div>
                                    }
                                    label={t("gym.programs.membersGoals")}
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
                    label={label}
                    note={t("gym.programs.strength")}
                    rows={
                      <OutlineBody
                        className="self-stretch"
                        content={
                          <>
                            <PanelRow
                              className="self-stretch"
                              content={legendKeys.map((legendKey) => (
                                <LegendKey
                                  key={legendKey.id}
                                  mark={
                                    <Bar
                                      className="w-4 shrink-0"
                                      tone="main"
                                      share={legendKey.share}
                                    />
                                  }
                                  label={t("gym.programs.shareOfTheSetsTheyProgramAnd")}
                                />
                              ))}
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
            <ChartPair className="self-stretch">
              {
                <>
                  <OutlineGroup
                    className="min-w-0 flex-1"
                    hasNote
                    label={label2}
                    note={t("gym.programs.skill")}
                    rows={
                      <OutlineBody
                        className="self-stretch"
                        content={
                          <>
                            <PanelRow
                              className="self-stretch"
                              content={legendKeys2.map((legendKey) => (
                                <LegendKey
                                  key={legendKey.id}
                                  mark={
                                    <Bar
                                      className="w-4 shrink-0"
                                      tone="main"
                                      share={legendKey.share}
                                    />
                                  }
                                  label={t("gym.programs.shareOfTheSetsTheyProgramAnd")}
                                />
                              ))}
                            />
                            <RadarChart
                              label={radarChartLabel3}
                              axes={radarChartAxes3}
                              current={radarChartCurrent3}
                              earlier={radarChartEarlier3}
                              intended={radarChartIntended3}
                            />
                          </>
                        }
                      />
                    }
                  />
                  <OutlineGroup
                    className="min-w-0 flex-1"
                    hasNote
                    label={label3}
                    note={summary}
                    rows={
                      <OutlineBody
                        className="self-stretch"
                        content={
                          <>
                            <PanelRow
                              className="self-stretch"
                              content={legendKeys3.map((legendKey) => (
                                <LegendKey
                                  key={legendKey.id}
                                  mark={
                                    <Bar
                                      className="w-4 shrink-0"
                                      tone="main"
                                      share={legendKey.share}
                                    />
                                  }
                                  label={t("gym.programs.shareOfTheSetsTheyProgramAnd")}
                                />
                              ))}
                            />
                            <RadarChart
                              label={radarChartLabel4}
                              axes={radarChartAxes4}
                              current={radarChartCurrent4}
                              earlier={radarChartEarlier4}
                              intended={radarChartIntended4}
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
                    hasNote={false}
                    label={t("gym.programs.gapsAndCoverRisk")}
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
                          note={t("gym.programs.noClassAndNoCoachCovers")}
                          title={t("gym.programs.aerobicEndurance")}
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
                          note={note}
                          title={t("gym.programs.mobility")}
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
                          hasUnder={false}
                          label=""
                          note={note2}
                          title={t("gym.programs.skill")}
                        />
                      </>
                    }
                  />
                  <OutlineGroup
                    className="min-w-0 flex-1"
                    hasNote={false}
                    label={t("gym.programs.toDevelopOrHire")}
                    rows={
                      <>
                        <OutlineRow
                          className="self-stretch text-destructive"
                          state="rest"
                          tone="check"
                          facts={facts4}
                          hasFacts
                          hasMore={false}
                          hasNote
                          hasNoteFor={false}
                          hasTag={false}
                          hasUnder={false}
                          label=""
                          note={t("gym.programs.nobodyProgramsOrCoachesIt")}
                          title={t("gym.programs.aerobicEndurance")}
                        />
                        <OutlineRow
                          className="self-stretch"
                          state="rest"
                          tone="plain"
                          facts={facts5}
                          hasFacts
                          hasMore={false}
                          hasNote
                          hasNoteFor={false}
                          hasTag={false}
                          hasUnder={false}
                          label=""
                          note={note3}
                          title={t("gym.programs.mobility")}
                        />
                        <OutlineRow
                          className="self-stretch"
                          state="rest"
                          tone="plain"
                          facts={facts6}
                          hasFacts
                          hasMore={false}
                          hasNote
                          hasNoteFor={false}
                          hasTag={false}
                          hasUnder={false}
                          label=""
                          note={note4}
                          title={t("gym.programs.power")}
                        />
                      </>
                    }
                  />
                </>
              }
            </ChartPair>
            <OutlineGroup
              className="self-stretch"
              hasNote
              label={t("gym.programs.whatEachCoachCovers")}
              note={t("gym.programs.shareOfTheSetsTheyProgramAnd")}
              rows={
                <PlanGrid
                  className="self-stretch *:self-stretch w-auto"
                  rows={
                    <>
                      <PlanTop
                        className="self-stretch"
                        cells={
                          <>
                            <PlanColumn className="w-59.5 shrink-0" label={label4} />
                            <PlanColumn className="w-59.5 shrink-0" label={label5} />
                            <PlanColumn className="w-59.5 shrink-0" label={label6} />
                            <PlanColumn
                              className="w-59.5 shrink-0"
                              label={t("gym.programs.membersWithAGoal")}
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
                              className="w-59.5 shrink-0"
                              value={value}
                              bar={bars.map((bar) => (
                                <Bar
                                  key={bar.id}
                                  className="w-35 shrink-0"
                                  tone="main"
                                  share={bar.share}
                                />
                              ))}
                            />
                            <BarCell
                              className="w-59.5 shrink-0"
                              value={value2}
                              bar={bars2.map((bar) => (
                                <Bar
                                  key={bar.id}
                                  className="w-10.5 shrink-0"
                                  tone="main"
                                  share={bar.share}
                                />
                              ))}
                            />
                            <BarCell className="w-59.5 shrink-0" value="–" />
                            <BarCell
                              className="w-59.5 shrink-0"
                              value={value3}
                              bar={bars3.map((bar) => (
                                <Bar
                                  key={bar.id}
                                  className="w-43.25 shrink-0"
                                  tone="strong"
                                  share={bar.share}
                                />
                              ))}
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
                        cells={barCells.map((barCell) => (
                          <BarCell
                            key={barCell.id}
                            className="w-59.5 shrink-0"
                            value={barCell.value}
                            bar={barCell.bars.map((bar) => (
                              <Bar
                                key={bar.id}
                                className="w-14 shrink-0"
                                tone={bar.tone}
                                share={bar.share}
                              />
                            ))}
                          />
                        ))}
                        hasTag={false}
                        label=""
                        title={t("gym.programs.skill")}
                      />
                      <PlanRow
                        className="self-stretch"
                        level="item"
                        cells={barCells2.map((barCell) => (
                          <BarCell
                            key={barCell.id}
                            className="w-59.5 shrink-0"
                            value={barCell.value}
                            bar={barCell.bars.map((bar) => (
                              <Bar
                                key={bar.id}
                                className="w-3.5 shrink-0"
                                tone={bar.tone}
                                share={bar.share}
                              />
                            ))}
                          />
                        ))}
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
                              className="w-59.5 shrink-0"
                              value={value12}
                              bar={bars12.map((bar) => (
                                <Bar
                                  key={bar.id}
                                  className="w-7 shrink-0"
                                  tone="main"
                                  share={bar.share}
                                />
                              ))}
                            />
                            <BarCell
                              className="w-59.5 shrink-0"
                              value={value13}
                              bar={bars13.map((bar) => (
                                <Bar
                                  key={bar.id}
                                  className="w-3.5 shrink-0"
                                  tone="main"
                                  share={bar.share}
                                />
                              ))}
                            />
                            <BarCell className="w-59.5 shrink-0" value="–" />
                            <BarCell
                              className="w-59.5 shrink-0"
                              value={value14}
                              bar={bars14.map((bar) => (
                                <Bar
                                  key={bar.id}
                                  className="w-14 shrink-0"
                                  tone="strong"
                                  share={bar.share}
                                />
                              ))}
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
                            <BarCell
                              className="w-59.5 shrink-0"
                              value={value15}
                              bar={bars15.map((bar) => (
                                <Bar
                                  key={bar.id}
                                  className="w-7 shrink-0"
                                  tone="main"
                                  share={bar.share}
                                />
                              ))}
                            />
                            <BarCell
                              className="w-59.5 shrink-0"
                              value={value16}
                              bar={bars16.map((bar) => (
                                <Bar
                                  key={bar.id}
                                  className="w-3.5 shrink-0"
                                  tone="main"
                                  share={bar.share}
                                />
                              ))}
                            />
                            <BarCell className="w-59.5 shrink-0" value="–" />
                            <BarCell
                              className="w-59.5 shrink-0"
                              value={value17}
                              bar={bars17.map((bar) => (
                                <Bar
                                  key={bar.id}
                                  className="w-10 shrink-0"
                                  tone="strong"
                                  share={bar.share}
                                />
                              ))}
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
                        cells={barCells3.map((barCell) => (
                          <BarCell
                            key={barCell.id}
                            className="w-59.5 shrink-0"
                            value={barCell.value}
                            bar={barCell.bars.map((bar) => (
                              <Bar
                                key={bar.id}
                                className="w-3.5 shrink-0"
                                tone={bar.tone}
                                share={bar.share}
                              />
                            ))}
                          />
                        ))}
                        hasTag={false}
                        label=""
                        title={t("gym.programs.stabilityAndBalance")}
                      />
                      <PlanRow
                        className="self-stretch"
                        level="item"
                        cells={
                          <>
                            <BarCell className="w-59.5 shrink-0" value="–" />
                            <BarCell className="w-59.5 shrink-0" value="–" />
                            <BarCell className="w-59.5 shrink-0" value="–" />
                            <BarCell
                              className="w-59.5 shrink-0"
                              value={value22}
                              bar={bars22.map((bar) => (
                                <Bar
                                  key={bar.id}
                                  className="w-5 shrink-0"
                                  tone="strong"
                                  share={bar.share}
                                />
                              ))}
                            />
                          </>
                        }
                        hasTag={false}
                        label=""
                        title={t("gym.programs.aerobicEndurance")}
                      />
                      <PlanRow
                        className="self-stretch"
                        level="item"
                        cells={
                          <>
                            <BarCell className="w-59.5 shrink-0" value="–" />
                            <BarCell className="w-59.5 shrink-0" value="–" />
                            <BarCell className="w-59.5 shrink-0" value="–" />
                            <BarCell
                              className="w-59.5 shrink-0"
                              value={value23}
                              bar={bars23.map((bar) => (
                                <Bar
                                  key={bar.id}
                                  className="w-2.75 shrink-0"
                                  tone="strong"
                                  share={bar.share}
                                />
                              ))}
                            />
                          </>
                        }
                        hasTag={false}
                        label=""
                        title={t("gym.programs.power")}
                      />
                    </>
                  }
                />
              }
            />
          </>
        }
      />
    </div>
  );
}
