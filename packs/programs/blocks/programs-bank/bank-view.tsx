import { t } from "@composable-os/pack-programs/messages";
import { PlusIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { BodyDesktopGap16 } from "../programs-parts/body-desktop-gap-16.tsx";
import { ProgramLine } from "../programs-parts/program-line.tsx";
import { Button } from "../ui-button/button.tsx";
import { Input } from "../ui-input/input.tsx";
import { OutlineGroup } from "../ui-outline/outline.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { Select, SelectContent, SelectTrigger, SelectValue } from "../ui-select/select.tsx";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "../ui-sheet/sheet.tsx";
import { PanelGroup, PanelNote, PanelRow, PanelText } from "../ui-side-panel/side-panel.tsx";
import { Step, StepTrack } from "../ui-step-track/step-track.tsx";

export interface BankViewProgramLine {
  id: string;
  summary: string;
  state: string;
  title: string;
  types: string;
  who: string;
  programLinePress?: Partial<ComponentProps<typeof ProgramLine>>;
}

export interface BankViewPanelNote {
  id: string;
  note: string;
}

export interface BankViewStep {
  id: string;
  name: string;
  number: ComponentProps<typeof Step>["number"];
  state: NonNullable<ComponentProps<typeof Step>["state"]>;
}

export interface BankViewProps {
  empty?: boolean;
  open?: boolean;
  addExercisePress?: Partial<ComponentProps<typeof Button>>;
  inputInput?: Partial<ComponentProps<typeof Input>>;
  allEquipmentSelect?: Partial<ComponentProps<typeof Select>>;
  allBodyAreasSelect?: Partial<ComponentProps<typeof Select>>;
  allLevelsSelect?: Partial<ComponentProps<typeof Select>>;
  count: string;
  programLines: BankViewProgramLine[];
  watchVideoPress?: Partial<ComponentProps<typeof Button>>;
  panelNotes: BankViewPanelNote[];
  measure: string;
  equipment: string;
  bodyAreas: string;
  theme2: string;
  steps: BankViewStep[];
  summary13: string;
  editPress?: Partial<ComponentProps<typeof Button>>;
  cancelPress?: Partial<ComponentProps<typeof Button>>;
  exerciseName: string;
  allEquipmentOptions?: ReactNode;
  allBodyAreasOptions?: ReactNode;
  allLevelsOptions?: ReactNode;
  sheetOnOpenChange?: ComponentProps<typeof Sheet>["onOpenChange"];
}

export function BankView({
  empty = false,
  open = false,
  addExercisePress,
  inputInput,
  allEquipmentSelect,
  allBodyAreasSelect,
  allLevelsSelect,
  count,
  programLines,
  watchVideoPress,
  panelNotes,
  measure,
  equipment,
  bodyAreas,
  theme2,
  steps,
  summary13,
  editPress,
  cancelPress,
  exerciseName,
  allEquipmentOptions,
  allBodyAreasOptions,
  allLevelsOptions,
  sheetOnOpenChange,
}: BankViewProps) {
  return (
    <div className="flex flex-col items-start">
      <PageHeader
        className="self-stretch"
        title={t("gym.programs.exerciseBank")}
        count={false}
        actions={
          <Button className="h-9" variant="default" size="default" {...addExercisePress}>
            <PlusIcon />
            {t("gym.programs.addExercise")}
          </Button>
        }
      />
      <>
        {!empty && (
          <BodyDesktopGap16
            className="self-stretch"
            content={
              <>
                <PanelRow
                  className="w-76 max-md:w-full max-md:*:flex-wrap"
                  content={
                    <>
                      <Input
                        className="w-80 shrink-0 max-md:w-full h-9"
                        placeholder={t("gym.programs.searchTheBank")}
                        {...inputInput}
                      />
                      <Select
                        defaultValue={t("gym.programs.bank.allEquipment")}
                        {...allEquipmentSelect}
                      >
                        <SelectTrigger className="w-45 shrink-0 max-md:w-full h-9" size="default">
                          <SelectValue>
                            {allEquipmentSelect?.value === undefined
                              ? t("gym.programs.bank.allEquipment")
                              : undefined}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>{allEquipmentOptions}</SelectContent>
                      </Select>
                      <Select
                        defaultValue={t("gym.programs.bank.allBodyAreas")}
                        {...allBodyAreasSelect}
                      >
                        <SelectTrigger className="w-45 shrink-0 max-md:w-full h-9" size="default">
                          <SelectValue>
                            {allBodyAreasSelect?.value === undefined
                              ? t("gym.programs.bank.allBodyAreas")
                              : undefined}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>{allBodyAreasOptions}</SelectContent>
                      </Select>
                      <Select defaultValue={t("gym.programs.bank.allLevels")} {...allLevelsSelect}>
                        <SelectTrigger className="w-45 shrink-0 max-md:w-full h-9" size="default">
                          <SelectValue>
                            {allLevelsSelect?.value === undefined
                              ? t("gym.programs.bank.allLevels")
                              : undefined}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>{allLevelsOptions}</SelectContent>
                      </Select>
                    </>
                  }
                />
                <OutlineGroup
                  className="self-stretch"
                  hasNote={false}
                  label={count}
                  rows={programLines.map((programLine) => (
                    <ProgramLine
                      key={programLine.id}
                      className="self-stretch"
                      tone="plain"
                      length={programLine.summary}
                      state={programLine.state}
                      title={programLine.title}
                      types={programLine.types}
                      who={programLine.who}
                      {...programLine.programLinePress}
                    />
                  ))}
                />
              </>
            }
          />
        )}
        {empty && (
          <BodyDesktopGap16
            className="self-stretch"
            content={<PanelNote className="self-stretch" text={t("gym.programs.noExercisesYet")} />}
          />
        )}
      </>
      {open && (
        <Sheet open onOpenChange={sheetOnOpenChange}>
          <SheetContent side="right" size="wide" showCloseButton>
            <SheetHeader>
              <SheetTitle>{exerciseName}</SheetTitle>
              <SheetDescription>{summary13}</SheetDescription>
            </SheetHeader>
            <SheetBody>
              {
                <>
                  <PanelGroup
                    className="self-stretch"
                    content={
                      <PanelRow
                        className="self-stretch"
                        content={
                          <Button variant="link" size="inline" {...watchVideoPress}>
                            {t("gym.programs.watchVideo")}
                          </Button>
                        }
                      />
                    }
                    label={t("gym.programs.video")}
                  />
                  <PanelGroup
                    className="self-stretch"
                    content={panelNotes.map((panelNote) => (
                      <PanelNote
                        key={panelNote.id}
                        className="self-stretch"
                        text={panelNote.note}
                      />
                    ))}
                    label={t("gym.programs.cues")}
                  />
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
                                text={t("gym.programs.measure")}
                              />
                              <PanelText className="w-76 shrink-0" text={measure} />
                            </>
                          }
                        />
                        <PanelRow
                          className="self-stretch"
                          content={
                            <>
                              <PanelNote
                                className="min-w-0 flex-1"
                                text={t("gym.programs.equipment")}
                              />
                              <PanelText className="w-76 shrink-0" text={equipment} />
                            </>
                          }
                        />
                        <PanelRow
                          className="self-stretch"
                          content={
                            <>
                              <PanelNote
                                className="min-w-0 flex-1"
                                text={t("gym.programs.bodyArea")}
                              />
                              <PanelText className="w-76 shrink-0" text={bodyAreas} />
                            </>
                          }
                        />
                        <PanelRow
                          className="self-stretch"
                          content={
                            <>
                              <PanelNote
                                className="min-w-0 flex-1"
                                text={t("gym.programs.trainingType")}
                              />
                              <PanelText className="w-76 shrink-0" text={theme2} />
                            </>
                          }
                        />
                      </>
                    }
                    label={t("gym.programs.details")}
                  />
                  <PanelGroup
                    className="self-stretch"
                    content={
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
                    label={t("gym.programs.easierAndHarderVersions")}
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
                    {...editPress}
                  >
                    {t("gym.programs.edit")}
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
      )}
    </div>
  );
}
