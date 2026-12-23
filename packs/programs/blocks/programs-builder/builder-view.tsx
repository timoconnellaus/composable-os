import { formatDay } from "@composable-os/client";
import { t } from "@composable-os/pack-programs/messages";
import { EllipsisIcon, TriangleAlertIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { AtWidth } from "../ui-at-width/at-width.tsx";
import { Button } from "../ui-button/button.tsx";
import { ContentsGroup, ContentsRow } from "../ui-contents/contents.tsx";
import { InsertPoint, StatusText } from "../ui-inline-edit/inline-edit.tsx";
import { OutlineSubRow } from "../ui-outline/outline.tsx";
import { PageBack, PageBackMark, PageHeader } from "../ui-page-layout/page-layout.tsx";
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
import { PanelGroup, PanelNote } from "../ui-side-panel/side-panel.tsx";
import { ToCheck, ToCheckItem } from "../ui-to-check/to-check.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";

export interface BuilderViewContentsRow {
  id: string;
  title: string;
  contentsRowPress?: Partial<ComponentProps<typeof ContentsRow>>;
  state: NonNullable<ComponentProps<typeof ContentsRow>["state"]>;
}

export interface BuilderViewContentsRow2 {
  id: string;
  title: string;
  contentsRowPress?: Partial<ComponentProps<typeof ContentsRow>>;
}

export interface BuilderViewContentsGroup {
  id: string;
  label: string;
  contentsRows: BuilderViewContentsRow[];
}

export interface BuilderViewToCheckItem {
  id: string;
  action: string;
  where: string;
  toCheckItemPress?: Partial<ComponentProps<typeof ToCheckItem>>;
}

export interface BuilderViewOutlineSubRow {
  id: string;
  facts: string;
  label: string;
  name: string;
}

export interface BuilderViewProps {
  toCheck?: boolean;
  nothingToCheck?: boolean;
  publishCheck?: boolean;
  published?: boolean;
  assign?: boolean;
  notSaved?: boolean;
  newProgram?: boolean;
  summary: string;
  count: number;
  countToCheckPress?: Partial<ComponentProps<typeof Button>>;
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
  insertPointPress?: Partial<ComponentProps<typeof InsertPoint>>;
  contentsGroups: BuilderViewContentsGroup[];
  document: ReactNode;
  panel: ReactNode;
  summary3: string;
  week2: string;
  weekSelect?: Partial<ComponentProps<typeof Select>>;
  programSession: ReactNode;
  dropdownMenu: ReactNode;
  toCheckItems: BuilderViewToCheckItem[];
  value: number;
  classType: string;
  publishPress2?: Partial<ComponentProps<typeof Button>>;
  cancelPress?: Partial<ComponentProps<typeof Button>>;
  program: string;
  assignPress?: Partial<ComponentProps<typeof Button>>;
  panelGroup: ReactNode;
  value2: string;
  selectTriggerSelect?: Partial<ComponentProps<typeof Select>>;
  label6: string;
  outlineSubRows: BuilderViewOutlineSubRow[];
  summary4: string;
  assignPress2?: Partial<ComponentProps<typeof Button>>;
  pageHeaderHref?: ComponentProps<typeof PageBack>["href"];
  weekOptions?: ReactNode;
  sheetOnOpenChange?: ComponentProps<typeof Sheet>["onOpenChange"];
  selectTriggerOptions?: ReactNode;
}

export function BuilderView({
  toCheck = false,
  nothingToCheck = false,
  publishCheck = false,
  published = false,
  assign = false,
  notSaved = false,
  newProgram = false,
  summary,
  count,
  countToCheckPress,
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
  insertPointPress,
  contentsGroups,
  document,
  panel,
  summary3,
  week2,
  weekSelect,
  programSession,
  dropdownMenu,
  toCheckItems,
  value,
  classType,
  publishPress2,
  cancelPress,
  program,
  assignPress,
  panelGroup,
  value2,
  selectTriggerSelect,
  label6,
  outlineSubRows,
  summary4,
  assignPress2,
  pageHeaderHref,
  weekOptions,
  sheetOnOpenChange,
  selectTriggerOptions,
}: BuilderViewProps) {
  return (
    <div className="flex flex-col items-start">
      <>
        {((!toCheck &&
          !nothingToCheck &&
          !publishCheck &&
          !published &&
          !assign &&
          !notSaved &&
          !newProgram) ||
          (toCheck &&
            !nothingToCheck &&
            !publishCheck &&
            !published &&
            !assign &&
            !notSaved &&
            !newProgram) ||
          (!toCheck &&
            !nothingToCheck &&
            publishCheck &&
            !published &&
            !assign &&
            !notSaved &&
            !newProgram) ||
          (!toCheck &&
            !nothingToCheck &&
            !publishCheck &&
            !published &&
            !assign &&
            notSaved &&
            !newProgram)) && (
          <PageHeader
            className="self-stretch max-md:hidden"
            title={programName}
            description={summary2}
            count={false}
            actions={
              <>
                <StatusText text={summary} />
                <Button className="h-8" variant="outline" size="sm" {...countToCheckPress}>
                  <TriangleAlertIcon />
                  {t("gym.programs.countToCheck", { count })}
                </Button>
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
                    <ToggleGroupItem
                      className="h-9 min-w-9"
                      value={weeks}
                      {...toggleGroupItemPress}
                    >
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
        )}
        <PageHeader
          className="self-stretch md:hidden"
          title={programName}
          description={summary3}
          count={false}
          back={
            <PageBack href={pageHeaderHref}>
              <PageBackMark />
              {t("gym.programs.programs")}
            </PageBack>
          }
          actions={
            <div className="flex gap-1 self-stretch">
              <Button className="h-11 min-w-11" variant="default" size="touch" {...publishPress}>
                {t("gym.programs.publish")}
              </Button>
            </div>
          }
          toolbar={
            <Button className="h-11 min-w-11" variant="outline" size="touch" {...countToCheckPress}>
              <TriangleAlertIcon />
              {t("gym.programs.countToCheck", { count })}
            </Button>
          }
        />
        {nothingToCheck && (
          <PageHeader
            className="self-stretch max-md:hidden"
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
                    <ToggleGroupItem
                      className="h-9 min-w-9"
                      value={weeks}
                      {...toggleGroupItemPress}
                    >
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
        )}
        {((!toCheck &&
          !nothingToCheck &&
          !publishCheck &&
          published &&
          !assign &&
          !notSaved &&
          !newProgram) ||
          (!toCheck &&
            !nothingToCheck &&
            !publishCheck &&
            !published &&
            assign &&
            !notSaved &&
            !newProgram)) && (
          <PageHeader
            className="self-stretch max-md:hidden"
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
                <Button className="h-9" variant="default" size="default" {...assignPress}>
                  {t("gym.programs.assign")}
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
                    <ToggleGroupItem
                      className="h-9 min-w-9"
                      value={weeks}
                      {...toggleGroupItemPress}
                    >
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
        )}
        {newProgram && (
          <PageHeader
            className="self-stretch max-md:hidden"
            title={t("gym.programs.untitledProgram")}
            description={summary}
            count={false}
            actions={
              <>
                <StatusText text={t("gym.programs.draftNoWeeksYet")} />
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
                    <ToggleGroupItem
                      className="h-9 min-w-9"
                      value={weeks}
                      {...toggleGroupItemPress}
                    >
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
        )}
      </>
      <div className="flex flex-col items-start self-stretch overflow-hidden md:hidden">
        <div className="flex flex-col gap-4 px-4 pt-3 pb-6 items-start self-stretch">
          <Select defaultValue={week2} {...weekSelect}>
            <SelectTrigger className="h-11 self-stretch" size="touch">
              <SelectValue>{weekSelect?.value === undefined ? week2 : undefined}</SelectValue>
            </SelectTrigger>
            <SelectContent>{weekOptions}</SelectContent>
          </Select>
          <div className="self-stretch" data-callers>
            {programSession}
          </div>
        </div>
      </div>
      <div className="flex items-start min-h-0 flex-1 self-stretch max-md:hidden">
        <div className="flex flex-col gap-1 px-3 pt-3 pb-4 items-start w-60 shrink-0 self-stretch border-r border-border">
          {!newProgram && (
            <div className="contents max-md:hidden">
              {contentsGroups.map((contentsGroup) => (
                <ContentsGroup
                  key={contentsGroup.id}
                  className="self-stretch"
                  label={contentsGroup.label}
                  rows={contentsGroup.contentsRows.map((contentsRow) => (
                    <ContentsRow
                      key={contentsRow.id}
                      className="self-stretch"
                      level="top"
                      state={contentsRow.state}
                      hasDetail={false}
                      title={contentsRow.title}
                      {...contentsRow.contentsRowPress}
                    />
                  ))}
                />
              ))}
            </div>
          )}
          <InsertPoint label={week} {...insertPointPress} />
        </div>
        <div
          className="flex flex-col gap-2 px-7 pt-5 pb-6 items-start min-w-0 flex-1 self-stretch overflow-hidden"
          data-callers
        >
          {document}
        </div>
        <div className="flex items-start shrink-0 self-stretch" data-callers>
          {panel}
        </div>
      </div>
      {((!toCheck &&
        !nothingToCheck &&
        publishCheck &&
        !published &&
        !assign &&
        !notSaved &&
        !newProgram) ||
        (!toCheck &&
          !nothingToCheck &&
          !publishCheck &&
          !published &&
          assign &&
          !notSaved &&
          !newProgram)) && (
        <>
          {publishCheck && (
            <AtWidth phone={false}>
              <Sheet open onOpenChange={sheetOnOpenChange}>
                <SheetContent side="right" size="wide" showCloseButton>
                  <SheetHeader>
                    <SheetTitle>{t("gym.programs.publishProgram", { program })}</SheetTitle>
                    <SheetDescription>{summary3}</SheetDescription>
                  </SheetHeader>
                  <SheetBody>
                    {
                      <>
                        <ToCheck
                          className="self-stretch"
                          items={toCheckItems.map((toCheckItem) => (
                            <ToCheckItem
                              key={toCheckItem.id}
                              className="self-stretch"
                              hasAction={false}
                              what={toCheckItem.action}
                              where={toCheckItem.where}
                              {...toCheckItem.toCheckItemPress}
                            />
                          ))}
                          title={t("gym.programs.stillToCheck")}
                          value={value}
                        />
                        <PanelGroup
                          className="self-stretch"
                          content={
                            <PanelNote
                              className="self-stretch"
                              text={t("gym.programs.noClassHasThisProgramYet", { classType })}
                            />
                          }
                          label={t("gym.programs.afterPublishing")}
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
                          {...publishPress2}
                        >
                          {t("gym.programs.publish")}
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
            </AtWidth>
          )}
          {!publishCheck && (
            <AtWidth phone={false}>
              <Sheet open onOpenChange={sheetOnOpenChange}>
                <SheetContent side="right" size="wide" showCloseButton>
                  <SheetHeader>
                    <SheetTitle>{t("gym.programs.assignProgram", { program })}</SheetTitle>
                    <SheetDescription>{summary4}</SheetDescription>
                  </SheetHeader>
                  <SheetBody>
                    {
                      <>
                        <div className="self-stretch" data-callers>
                          {panelGroup}
                        </div>
                        <PanelGroup
                          className="self-stretch"
                          content={
                            <Select
                              defaultValue={formatDay(value2, { weekday: "short", year: false })}
                              {...selectTriggerSelect}
                            >
                              <SelectTrigger className="h-8 self-stretch" size="sm">
                                <SelectValue>
                                  {selectTriggerSelect?.value === undefined
                                    ? formatDay(value2, { weekday: "short", year: false })
                                    : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{selectTriggerOptions}</SelectContent>
                            </Select>
                          }
                          label={label6}
                        />
                        <PanelGroup
                          className="self-stretch"
                          content={outlineSubRows.map((outlineSubRow) => (
                            <OutlineSubRow
                              key={outlineSubRow.id}
                              className="self-stretch"
                              facts={outlineSubRow.facts}
                              label={outlineSubRow.label}
                              title={outlineSubRow.name}
                            />
                          ))}
                          label={t("gym.programs.sessions")}
                        />
                        <PanelGroup
                          className="self-stretch"
                          content={<PanelNote className="self-stretch" text={summary3} />}
                          label={t("gym.programs.ends")}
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
                          {...assignPress2}
                        >
                          {t("gym.programs.assign")}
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
            </AtWidth>
          )}
        </>
      )}
      {toCheck && (
        <div className="max-md:hidden" data-callers>
          {dropdownMenu}
        </div>
      )}
    </div>
  );
}
