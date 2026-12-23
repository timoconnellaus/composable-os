import { t } from "@composable-os/pack-programs/messages";
import { EllipsisIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { BodyDesktopGap16 } from "../programs-parts/body-desktop-gap-16.tsx";
import { Button } from "../ui-button/button.tsx";
import { StatusText } from "../ui-inline-edit/inline-edit.tsx";
import { OutlineSubRow } from "../ui-outline/outline.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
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
import { TimelineEntry } from "../ui-timeline/timeline.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";

export interface HistoryViewTimelineEntry {
  id: string;
  body?: string;
  meta: string;
  what: string;
  kind: NonNullable<ComponentProps<typeof TimelineEntry>["kind"]>;
  hasBody: boolean;
}

export interface HistoryViewOutlineSubRow {
  id: string;
  facts: string;
  label: string;
  name: string;
}

export interface HistoryViewProps {
  publishChanges?: boolean;
  text: string;
  morePress?: Partial<ComponentProps<typeof Button>>;
  publishChangesPress?: Partial<ComponentProps<typeof Button>>;
  summary: string;
  programName: string;
  sessionsPress?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  weeks: string;
  toggleGroupItemPress?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  picturePress?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  historyPress?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  timelineEntries: HistoryViewTimelineEntry[];
  outlineSubRows: HistoryViewOutlineSubRow[];
  summary2: string;
  label3: string;
  summary3: string;
  publishChangesPress2?: Partial<ComponentProps<typeof Button>>;
  cancelPress?: Partial<ComponentProps<typeof Button>>;
  count: number;
  sheetOnOpenChange?: ComponentProps<typeof Sheet>["onOpenChange"];
}

export function HistoryView({
  publishChanges = false,
  text,
  morePress,
  publishChangesPress,
  summary,
  programName,
  sessionsPress,
  weeks,
  toggleGroupItemPress,
  picturePress,
  historyPress,
  timelineEntries,
  outlineSubRows,
  summary2,
  label3,
  summary3,
  publishChangesPress2,
  cancelPress,
  count,
  sheetOnOpenChange,
}: HistoryViewProps) {
  return (
    <div className="flex flex-col items-start">
      <PageHeader
        className="self-stretch"
        title={programName}
        description={summary}
        count={false}
        actions={
          <>
            <StatusText text={text} />
            <Button
              className="w-9 shrink-0 h-9"
              aria-label={t("gym.programs.more")}
              variant="ghost"
              size="icon"
              {...morePress}
            >
              <EllipsisIcon />
            </Button>
            <Button className="h-9" variant="default" size="default" {...publishChangesPress}>
              {t("gym.programs.publishChanges")}
            </Button>
          </>
        }
        toolbar={
          <ToggleGroup
            defaultValue={"History"}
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
        content={timelineEntries.map((timelineEntry) => (
          <TimelineEntry
            key={timelineEntry.id}
            className="self-stretch max-w-190"
            kind={timelineEntry.kind}
            body={timelineEntry.body}
            hasBody={timelineEntry.hasBody}
            meta={timelineEntry.meta}
            what={timelineEntry.what}
          />
        ))}
      />
      {publishChanges && (
        <Sheet open onOpenChange={sheetOnOpenChange}>
          <SheetContent side="right" size="wide" showCloseButton>
            <SheetHeader>
              <SheetTitle>{t("gym.programs.publishCount", { count })}</SheetTitle>
              <SheetDescription>{summary3}</SheetDescription>
            </SheetHeader>
            <SheetBody>
              {
                <>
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
                    label={t("gym.programs.changes")}
                  />
                  <PanelGroup
                    className="self-stretch"
                    content={<PanelNote className="self-stretch" text={summary2} />}
                    label={label3}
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
                    {...publishChangesPress2}
                  >
                    {t("gym.programs.publishChanges")}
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
