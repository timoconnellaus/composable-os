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
import { Input } from "@composable-os/ui/components/input";
import { OutlineBody, OutlineGroup, OutlineRow } from "@composable-os/ui/components/outline";
import { PageBack, PageBackMark, PageHeader } from "@composable-os/ui/components/page-layout";
import {
  Select,
  SelectContent,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { SetCell, SetLine } from "@composable-os/ui/components/set-line";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@composable-os/ui/components/sheet";
import { PanelGroup, PanelNote, PanelRow } from "@composable-os/ui/components/side-panel";
import { Step, StepTrack } from "@composable-os/ui/components/step-track";
import { PlusIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { BodyDesktopGap16 } from "../../../../packs/programs/blocks/programs-parts/body-desktop-gap-16";

export interface AddGoalViewStep {
  id: string;
  name: string;
  number: ComponentProps<typeof Step>["number"];
  state: NonNullable<ComponentProps<typeof Step>["state"]>;
}

export interface AddGoalViewBar extends Pick<ComponentProps<typeof Bar>, "share"> {
  id: string;
  tone: NonNullable<ComponentProps<typeof Bar>["tone"]>;
}

export interface AddGoalViewOutlineRow {
  id: string;
  facts: string;
  title: string;
}

export interface AddGoalViewProps {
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
  steps: AddGoalViewStep[];
  facts3: string;
  note3: string;
  title2: string;
  measure: string;
  name6: string;
  name7: string;
  note4: string;
  count: number;
  count2: number;
  name8: string;
  bars: AddGoalViewBar[];
  value: string;
  bars2: AddGoalViewBar[];
  value2: string;
  bars3: AddGoalViewBar[];
  value3: string;
  bars4: AddGoalViewBar[];
  value4: string;
  bars5: AddGoalViewBar[];
  value5: string;
  bars6: AddGoalViewBar[];
  value6: string;
  outlineRows: AddGoalViewOutlineRow[];
  label: string;
  note5: string;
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
  name9: string;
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
  goal: string;
  goalInput?: Partial<ComponentProps<typeof Input>>;
  measure2: string;
  measureSelect?: Partial<ComponentProps<typeof Select>>;
  value16: ComponentProps<typeof SetCell>["value"];
  setCellSetCell?: Partial<ComponentProps<typeof SetCell>>;
  value17: ComponentProps<typeof SetCell>["value"];
  setCellSetCell2?: Partial<ComponentProps<typeof SetCell>>;
  detail: string;
  personName2: string;
  addGoalPress?: Partial<ComponentProps<typeof Button>>;
  cancelPress?: Partial<ComponentProps<typeof Button>>;
  pageHeaderHref?: ComponentProps<typeof PageBack>["href"];
  barShare?: ComponentProps<typeof Bar>["share"];
  tickAt?: ComponentProps<typeof Tick>["at"];
  barShare2?: ComponentProps<typeof Bar>["share"];
  barShare3?: ComponentProps<typeof Bar>["share"];
  tickAt2?: ComponentProps<typeof Tick>["at"];
  tickAt3?: ComponentProps<typeof Tick>["at"];
  tickAt4?: ComponentProps<typeof Tick>["at"];
  tickAt5?: ComponentProps<typeof Tick>["at"];
  tickAt6?: ComponentProps<typeof Tick>["at"];
  tickAt7?: ComponentProps<typeof Tick>["at"];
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
  measureOptions?: ReactNode;
  sheetOnOpenChange?: ComponentProps<typeof Sheet>["onOpenChange"];
}

export function AddGoalView({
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
  name7,
  note4,
  count,
  count2,
  name8,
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
  label,
  note5,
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
  name9,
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
  goal,
  goalInput,
  measure2,
  measureSelect,
  value16,
  setCellSetCell,
  value17,
  setCellSetCell2,
  detail,
  personName2,
  addGoalPress,
  cancelPress,
  pageHeaderHref,
  barShare,
  tickAt,
  barShare2,
  barShare3,
  tickAt2,
  tickAt3,
  tickAt4,
  tickAt5,
  tickAt6,
  tickAt7,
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
  measureOptions,
  sheetOnOpenChange,
}: AddGoalViewProps) {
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
            <OutlineGroup
              className="self-stretch max-w-190"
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
              className="self-stretch max-w-190"
              hasNote
              label={t("gym.programs.whatSheTrainsAgainstWhatHer", { name: name7 })}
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
                              mark={<Bar className="w-4 shrink-0" tone="main" share={barShare2} />}
                              label={t("gym.programs.lastWeeks", { count })}
                            />
                            <LegendKey
                              mark={<Bar className="w-4 shrink-0" tone="quiet" share={barShare3} />}
                              label={t("gym.programs.weeksBefore", { count: count2 })}
                            />
                            <LegendKey
                              mark={<Tick at={tickAt2} />}
                              label={t("gym.programs.whatHerGoalsNeed", { name: name8 })}
                            />
                          </>
                        }
                      />
                      <MeasureRow
                        className="self-stretch"
                        label={t("gym.programs.strength")}
                        marks={
                          <>
                            {bars.map((bar) => (
                              <Bar key={bar.id} tone={bar.tone} share={bar.share} />
                            ))}
                            <Tick className="h-4 shrink-0 w-0.5" at={tickAt3} />
                          </>
                        }
                        value={value}
                      />
                      <MeasureRow
                        className="self-stretch"
                        label={t("gym.programs.skill")}
                        marks={
                          <>
                            {bars2.map((bar) => (
                              <Bar key={bar.id} tone={bar.tone} share={bar.share} />
                            ))}
                            <Tick className="h-4 shrink-0 w-0.5" at={tickAt4} />
                          </>
                        }
                        value={value2}
                      />
                      <MeasureRow
                        className="self-stretch"
                        label={t("gym.programs.muscle")}
                        marks={
                          <>
                            {bars3.map((bar) => (
                              <Bar key={bar.id} tone={bar.tone} share={bar.share} />
                            ))}
                            <Tick className="h-4 shrink-0 w-0.5" at={tickAt5} />
                          </>
                        }
                        value={value3}
                      />
                      <MeasureRow
                        className="self-stretch"
                        label={t("gym.programs.stabilityAndBalance")}
                        marks={
                          <>
                            {bars4.map((bar) => (
                              <Bar key={bar.id} tone={bar.tone} share={bar.share} />
                            ))}
                            <Tick className="h-4 shrink-0 w-0.5" at={tickAt6} />
                          </>
                        }
                        value={value4}
                      />
                      <MeasureRow
                        className="self-stretch"
                        label={t("gym.programs.mobility")}
                        marks={
                          <>
                            {bars5.map((bar) => (
                              <Bar key={bar.id} tone={bar.tone} share={bar.share} />
                            ))}
                            <Tick className="h-4 shrink-0 w-0.5" at={tickAt7} />
                          </>
                        }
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
            <OutlineGroup
              className="self-stretch max-w-190"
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
            <OutlineGroup
              className="self-stretch max-w-190"
              hasNote
              label={label}
              note={note5}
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
              className="self-stretch max-w-190"
              hasNote
              label={name9}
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
      />
      <Sheet open onOpenChange={sheetOnOpenChange}>
        <SheetContent side="right" size="wide" showCloseButton>
          <SheetHeader>
            <SheetTitle>{t("gym.programs.addAGoal")}</SheetTitle>
            <SheetDescription>{personName2}</SheetDescription>
          </SheetHeader>
          <SheetBody>
            {
              <>
                <PanelGroup
                  className="self-stretch"
                  content={
                    <Input className="h-9 self-stretch" defaultValue={goal} {...goalInput} />
                  }
                  label={t("gym.programs.goal")}
                />
                <PanelGroup
                  className="self-stretch"
                  content={
                    <Select defaultValue={measure2} {...measureSelect}>
                      <SelectTrigger className="h-8 self-stretch" size="sm">
                        <SelectValue>
                          {measureSelect?.value === undefined ? measure2 : undefined}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>{measureOptions}</SelectContent>
                    </Select>
                  }
                  label={t("gym.programs.measuredBy")}
                />
                <PanelGroup
                  className="self-stretch"
                  content={
                    <SetLine
                      className="self-stretch"
                      cells={
                        <>
                          <SetCell
                            className="min-w-0 flex-1"
                            state="editing"
                            hasLabel
                            hasUnit={false}
                            label={t("gym.programs.reps")}
                            value={value16}
                            {...setCellSetCell}
                          />
                          <SetCell
                            className="min-w-0 flex-1"
                            state="rest"
                            hasLabel
                            hasUnit={false}
                            label={t("gym.programs.now")}
                            value={value17}
                            {...setCellSetCell2}
                          />
                        </>
                      }
                      hasSet={false}
                    />
                  }
                  label={t("gym.programs.target")}
                />
                <PanelGroup
                  className="self-stretch"
                  content={<PanelNote className="self-stretch" text={detail} />}
                  label={t("gym.programs.set")}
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
                  {...addGoalPress}
                >
                  {t("gym.programs.addGoal")}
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
