import { t } from "@composable-os/pack-programs/messages";
import { EllipsisIcon, TriangleAlertIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { BodyDesktopGap16 } from "../programs-parts/body-desktop-gap-16.tsx";
import { Button } from "../ui-button/button.tsx";
import { StatusText } from "../ui-inline-edit/inline-edit.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";

export interface WeeksViewProps {
  cellOpen?: boolean;
  fill?: boolean;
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
  planGrid: ReactNode;
  dropdownMenu: ReactNode;
}

export function WeeksView({
  cellOpen = false,
  fill = false,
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
  planGrid,
  dropdownMenu,
}: WeeksViewProps) {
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
            defaultValue={"Weeks"}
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
      <BodyDesktopGap16 className="self-stretch" content={<div data-callers>{planGrid}</div>} />
      {((cellOpen && !fill) || (!cellOpen && fill)) && <div data-callers>{dropdownMenu}</div>}
    </div>
  );
}
