import { t } from "@composable-os/pack-programs/messages";
import { Button } from "@composable-os/ui/components/button";
import { ContentsGroup, ContentsRow } from "@composable-os/ui/components/contents";
import { InsertPoint, StatusText } from "@composable-os/ui/components/inline-edit";
import {
  OutlineGroup,
  OutlineRow,
  OutlineSubRow,
  OutlineText,
} from "@composable-os/ui/components/outline";
import { PageHeader } from "@composable-os/ui/components/page-layout";
import {
  Select,
  SelectContent,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { SetCell, SetLine } from "@composable-os/ui/components/set-line";
import { PanelGroup, PanelText, SidePanel } from "@composable-os/ui/components/side-panel";
import { Step, StepTrack } from "@composable-os/ui/components/step-track";
import { ToCheck, ToCheckItem } from "@composable-os/ui/components/to-check";
import { ToggleGroup, ToggleGroupItem } from "@composable-os/ui/components/toggle-group";
import { EllipsisIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { ProgramPage } from "../../../../packs/programs/blocks/programs-parts/program-page";
import { ProgramSession } from "../../../../packs/programs/blocks/programs-parts/program-session";
import { SessionTitle } from "../../../../packs/programs/blocks/programs-parts/session-title";

export interface ProgressionItemViewContentsRow {
  id: string;
  title: string;
  detail?: string;
  level: NonNullable<ComponentProps<typeof ContentsRow>["level"]>;
  state: NonNullable<ComponentProps<typeof ContentsRow>["state"]>;
  hasDetail: boolean;
}

export interface ProgressionItemViewContentsRow2 {
  id: string;
  title: string;
}

export interface ProgressionItemViewContentsGroup {
  id: string;
  label: string;
  contentsRows: ProgressionItemViewContentsRow[];
}

export interface ProgressionItemViewToCheckItem {
  id: string;
  action: string;
  problem: string;
  where: string;
}

export interface ProgressionItemViewStep {
  id: string;
  name: string;
  number: ComponentProps<typeof Step>["number"];
  state: NonNullable<ComponentProps<typeof Step>["state"]>;
}

export interface ProgressionItemViewOutlineSubRow {
  id: string;
  facts: string;
  label: string;
  name: string;
}

export interface ProgressionItemViewProps {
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
  week: string;
  contentsGroups: ProgressionItemViewContentsGroup[];
  toCheckItems: ProgressionItemViewToCheckItem[];
  value: number;
  label6: string;
  facts: string;
  label7: string;
  note: string;
  noteFor: string;
  name: string;
  label8: string;
  facts2: string;
  label9: string;
  tagLabel: string;
  name2: string;
  steps: ProgressionItemViewStep[];
  label10: string;
  note2: string;
  noteFor2: string;
  tagLabel2: string;
  name7: string;
  outlineSubRows: ProgressionItemViewOutlineSubRow[];
  label14: string;
  note3: string;
  facts6: string;
  label15: string;
  name11: string;
  facts7: string;
  label16: string;
  name12: string;
  facts8: string;
  label17: string;
  tagLabel3: string;
  name13: string;
  focus: string;
  sessionName: string;
  summary3: string;
  note4: string;
  label18: string;
  facts9: string;
  label19: string;
  name14: string;
  label20: string;
  facts10: string;
  label21: string;
  tagLabel4: string;
  name15: string;
  steps2: ProgressionItemViewStep[];
  label22: string;
  tagLabel5: string;
  name20: string;
  outlineSubRows2: ProgressionItemViewOutlineSubRow[];
  facts14: string;
  label26: string;
  name24: string;
  focus2: string;
  sessionName2: string;
  summary4: string;
  note5: string;
  itemKind: string;
  itemKindSelect?: Partial<ComponentProps<typeof Select>>;
  progression: string;
  progressionSelect?: Partial<ComponentProps<typeof Select>>;
  value2: string;
  valueSetCell?: Partial<ComponentProps<typeof SetCell>>;
  label27: string;
  value3: string;
  labelSetCell?: Partial<ComponentProps<typeof SetCell>>;
  value4: ComponentProps<typeof SetCell>["value"];
  setCellSetCell?: Partial<ComponentProps<typeof SetCell>>;
  unit: string;
  value5: ComponentProps<typeof SetCell>["value"];
  unitSetCell?: Partial<ComponentProps<typeof SetCell>>;
  value6: string;
  valueSetCell2?: Partial<ComponentProps<typeof SetCell>>;
  summary5: string;
  first: number;
  last: number;
  copyToWeeksPress?: Partial<ComponentProps<typeof Button>>;
  title12: string;
  itemKindOptions?: ReactNode;
  progressionOptions?: ReactNode;
}

export function ProgressionItemView({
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
  week,
  contentsGroups,
  toCheckItems,
  value,
  label6,
  facts,
  label7,
  note,
  noteFor,
  name,
  label8,
  facts2,
  label9,
  tagLabel,
  name2,
  steps,
  label10,
  note2,
  noteFor2,
  tagLabel2,
  name7,
  outlineSubRows,
  label14,
  note3,
  facts6,
  label15,
  name11,
  facts7,
  label16,
  name12,
  facts8,
  label17,
  tagLabel3,
  name13,
  focus,
  sessionName,
  summary3,
  note4,
  label18,
  facts9,
  label19,
  name14,
  label20,
  facts10,
  label21,
  tagLabel4,
  name15,
  steps2,
  label22,
  tagLabel5,
  name20,
  outlineSubRows2,
  facts14,
  label26,
  name24,
  focus2,
  sessionName2,
  summary4,
  note5,
  itemKind,
  itemKindSelect,
  progression,
  progressionSelect,
  value2,
  valueSetCell,
  label27,
  value3,
  labelSetCell,
  value4,
  setCellSetCell,
  unit,
  value5,
  unitSetCell,
  value6,
  valueSetCell2,
  summary5,
  first,
  last,
  copyToWeeksPress,
  title12,
  itemKindOptions,
  progressionOptions,
}: ProgressionItemViewProps) {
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
            defaultValue={"Sessions"}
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
      <ProgramPage
        className="min-h-0 flex-1 self-stretch"
        contents={
          <>
            {contentsGroups.map((contentsGroup) => (
              <ContentsGroup
                key={contentsGroup.id}
                className="self-stretch"
                label={contentsGroup.label}
                rows={contentsGroup.contentsRows.map((contentsRow) => (
                  <ContentsRow
                    key={contentsRow.id}
                    className="self-stretch"
                    level={contentsRow.level}
                    state={contentsRow.state}
                    detail={contentsRow.detail}
                    hasDetail={contentsRow.hasDetail}
                    title={contentsRow.title}
                  />
                ))}
              />
            ))}
            <InsertPoint label={week} />
          </>
        }
        document={
          <>
            <ToCheck
              className="self-stretch max-w-190"
              items={toCheckItems.map((toCheckItem) => (
                <ToCheckItem
                  key={toCheckItem.id}
                  className="self-stretch"
                  action={toCheckItem.action}
                  hasAction
                  what={toCheckItem.problem}
                  where={toCheckItem.where}
                />
              ))}
              title={t("gym.programs.toCheck")}
              value={value}
            />
            <ProgramSession
              className="self-stretch"
              addBlock
              blocks={
                <>
                  <OutlineGroup
                    className="self-stretch max-w-190"
                    hasNote={false}
                    label={label6}
                    rows={
                      <OutlineRow
                        className="self-stretch"
                        state="rest"
                        tone="plain"
                        facts={facts}
                        hasFacts
                        hasMore={false}
                        hasNote
                        hasNoteFor
                        hasTag={false}
                        hasUnder={false}
                        label={label7}
                        note={note}
                        noteFor={noteFor}
                        title={name}
                      />
                    }
                  />
                  <OutlineGroup
                    className="self-stretch max-w-190"
                    hasNote={false}
                    label={label8}
                    rows={
                      <>
                        <OutlineRow
                          className="self-stretch"
                          state="selected"
                          tone="plain"
                          facts={facts2}
                          hasFacts
                          hasMore
                          hasNote={false}
                          hasNoteFor={false}
                          hasTag
                          hasUnder
                          label={label9}
                          tag={tagLabel}
                          title={name2}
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
                          hasFacts={false}
                          hasMore={false}
                          hasNote
                          hasNoteFor
                          hasTag
                          hasUnder
                          label={label10}
                          note={note2}
                          noteFor={noteFor2}
                          tag={tagLabel2}
                          title={name7}
                          under={outlineSubRows.map((outlineSubRow) => (
                            <OutlineSubRow
                              key={outlineSubRow.id}
                              className="self-stretch"
                              facts={outlineSubRow.facts}
                              label={outlineSubRow.label}
                              title={outlineSubRow.name}
                            />
                          ))}
                        />
                      </>
                    }
                  />
                  <OutlineGroup
                    className="self-stretch max-w-190"
                    hasNote
                    label={label14}
                    note={note3}
                    rows={
                      <>
                        <OutlineRow
                          className="self-stretch"
                          state="rest"
                          tone="plain"
                          facts={facts6}
                          hasFacts
                          hasMore={false}
                          hasNote={false}
                          hasNoteFor={false}
                          hasTag={false}
                          hasUnder={false}
                          label={label15}
                          title={name11}
                        />
                        <OutlineRow
                          className="self-stretch text-destructive"
                          state="rest"
                          tone="check"
                          facts={facts7}
                          hasFacts
                          hasMore={false}
                          hasNote={false}
                          hasNoteFor={false}
                          hasTag={false}
                          hasUnder={false}
                          label={label16}
                          title={name12}
                        />
                        <OutlineRow
                          className="self-stretch"
                          state="rest"
                          tone="plain"
                          facts={facts8}
                          hasFacts
                          hasMore={false}
                          hasNote={false}
                          hasNoteFor={false}
                          hasTag
                          hasUnder={false}
                          label={label17}
                          tag={tagLabel3}
                          title={name13}
                        />
                      </>
                    }
                  />
                </>
              }
              title={
                <SessionTitle
                  className="self-stretch max-w-190"
                  focus={focus}
                  hasFocus
                  hasMore={false}
                  title={sessionName}
                  when={summary3}
                />
              }
              warmUp={
                <OutlineGroup
                  className="self-stretch max-w-190"
                  hasNote={false}
                  label={t("gym.programs.warmUp")}
                  rows={<OutlineText className="self-stretch" text={note4} />}
                />
              }
            />
            <ProgramSession
              className="self-stretch"
              addBlock={false}
              blocks={
                <>
                  <OutlineGroup
                    className="self-stretch max-w-190"
                    hasNote={false}
                    label={label18}
                    rows={
                      <OutlineRow
                        className="self-stretch"
                        state="rest"
                        tone="plain"
                        facts={facts9}
                        hasFacts
                        hasMore={false}
                        hasNote={false}
                        hasNoteFor={false}
                        hasTag={false}
                        hasUnder={false}
                        label={label19}
                        title={name14}
                      />
                    }
                  />
                  <OutlineGroup
                    className="self-stretch max-w-190"
                    hasNote={false}
                    label={label20}
                    rows={
                      <>
                        <OutlineRow
                          className="self-stretch"
                          state="rest"
                          tone="plain"
                          facts={facts10}
                          hasFacts
                          hasMore={false}
                          hasNote={false}
                          hasNoteFor={false}
                          hasTag
                          hasUnder
                          label={label21}
                          tag={tagLabel4}
                          title={name15}
                          under={
                            <StepTrack
                              className="self-stretch"
                              steps={steps2.map((step) => (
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
                          hasFacts={false}
                          hasMore={false}
                          hasNote={false}
                          hasNoteFor={false}
                          hasTag
                          hasUnder
                          label={label22}
                          tag={tagLabel5}
                          title={name20}
                          under={outlineSubRows2.map((outlineSubRow) => (
                            <OutlineSubRow
                              key={outlineSubRow.id}
                              className="self-stretch"
                              facts={outlineSubRow.facts}
                              label={outlineSubRow.label}
                              title={outlineSubRow.name}
                            />
                          ))}
                        />
                        <OutlineRow
                          className="self-stretch text-destructive"
                          state="rest"
                          tone="check"
                          facts={facts14}
                          hasFacts
                          hasMore={false}
                          hasNote={false}
                          hasNoteFor={false}
                          hasTag={false}
                          hasUnder={false}
                          label={label26}
                          title={name24}
                        />
                      </>
                    }
                  />
                </>
              }
              title={
                <SessionTitle
                  className="self-stretch max-w-190"
                  focus={focus2}
                  hasFocus
                  hasMore={false}
                  title={sessionName2}
                  when={summary4}
                />
              }
              warmUp={
                <OutlineGroup
                  className="self-stretch max-w-190"
                  hasNote={false}
                  label={t("gym.programs.warmUp")}
                  rows={<OutlineText className="self-stretch" text={note5} />}
                />
              }
            />
          </>
        }
        hasContents
        panel={
          <SidePanel
            className="w-86 shrink-0 self-stretch"
            content={
              <>
                <Select defaultValue={itemKind} {...itemKindSelect}>
                  <SelectTrigger className="h-8 self-stretch" size="sm">
                    <SelectValue>
                      {itemKindSelect?.value === undefined ? itemKind : undefined}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>{itemKindOptions}</SelectContent>
                </Select>
                <PanelGroup
                  className="self-stretch"
                  content={
                    <Select defaultValue={progression} {...progressionSelect}>
                      <SelectTrigger className="h-8 self-stretch" size="sm">
                        <SelectValue>
                          {progressionSelect?.value === undefined ? progression : undefined}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>{progressionOptions}</SelectContent>
                    </Select>
                  }
                  label={t("gym.programs.progression")}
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
                            state="rest"
                            hasLabel
                            hasUnit={false}
                            label={t("gym.programs.from")}
                            value={value2}
                            {...valueSetCell}
                          />
                          <SetCell
                            className="min-w-0 flex-1"
                            state="rest"
                            hasLabel
                            hasUnit={false}
                            label={label27}
                            value={value3}
                            {...labelSetCell}
                          />
                        </>
                      }
                      hasSet={false}
                    />
                  }
                  label={t("gym.programs.stepsThisWeek")}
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
                            state="rest"
                            hasLabel
                            hasUnit={false}
                            label={t("gym.programs.sets")}
                            value={value4}
                            {...setCellSetCell}
                          />
                          <SetCell
                            className="min-w-0 flex-1"
                            state="rest"
                            hasLabel
                            hasUnit
                            label={t("gym.programs.hold")}
                            unit={unit}
                            value={value5}
                            {...unitSetCell}
                          />
                          <SetCell
                            className="min-w-0 flex-1"
                            state="rest"
                            hasLabel
                            hasUnit={false}
                            label={t("gym.programs.rest")}
                            value={value6}
                            {...valueSetCell2}
                          />
                        </>
                      }
                      hasSet={false}
                    />
                  }
                  label={t("gym.programs.sets")}
                />
                <PanelGroup
                  className="self-stretch"
                  content={
                    <>
                      <PanelText className="self-stretch" text={summary5} />
                      <Button className="h-8" variant="outline" size="sm" {...copyToWeeksPress}>
                        {t("gym.programs.copyToWeeks", { first, last })}
                      </Button>
                    </>
                  }
                  label={t("gym.programs.otherWeeks")}
                />
              </>
            }
            hasClose
            hasMore
            title={title12}
          />
        }
      />
    </div>
  );
}
