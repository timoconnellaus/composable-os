import { formatDay } from "@composable-os/client";
import { t } from "@composable-os/pack-jobs/messages";
import { PlusIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Button } from "../ui-button/button.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { RunHead } from "../ui-schedule/schedule.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";

export interface DayByPersonViewRunHead {
  id: string;
  crew: string;
  licence: string;
  start: string;
  van: string;
}

export interface DayByPersonViewToggleGroupItem {
  id: string;
  person: string;
  toggleGroupItemPress?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  pressed: boolean;
}

export interface DayByPersonViewProps {
  previousPress?: Partial<ComponentProps<typeof Button>>;
  nextPress?: Partial<ComponentProps<typeof Button>>;
  planRunsPress?: Partial<ComponentProps<typeof Button>>;
  bookVisitPress?: Partial<ComponentProps<typeof Button>>;
  title: string;
  runHeads: DayByPersonViewRunHead[];
  day: ReactNode;
  buttonPress?: Partial<ComponentProps<typeof Button>>;
  toggleGroupItems: DayByPersonViewToggleGroupItem[];
  run: ReactNode;
}

export function DayByPersonView({
  previousPress,
  nextPress,
  planRunsPress,
  bookVisitPress,
  title,
  runHeads,
  day,
  buttonPress,
  toggleGroupItems,
  run,
}: DayByPersonViewProps) {
  return (
    <div className="flex flex-col items-start">
      <>
        <PageHeader
          className="self-stretch max-md:hidden"
          dated
          title={formatDay(title, { weekday: "long", month: "long", year: false })}
          count={false}
          actions={
            <>
              <Button className="h-9" variant="outline" size="default" {...previousPress}>
                {t("trade.schedule.day.previous")}
              </Button>
              <Button className="h-9" variant="outline" size="default" {...nextPress}>
                {t("trade.schedule.day.next")}
              </Button>
              <Button className="h-9" variant="outline" size="default" {...planRunsPress}>
                {t("trade.schedule.action.planRuns")}
              </Button>
              <Button className="h-9 px-3" variant="default" size="default" {...bookVisitPress}>
                <PlusIcon />
                {t("trade.schedule.action.bookVisit")}
              </Button>
            </>
          }
        />
        <PageHeader
          className="self-stretch md:hidden"
          dated
          title={formatDay(title, { weekday: "short", year: false })}
          count={false}
          actions={
            <Button
              className="w-11 shrink-0 h-11"
              variant="default"
              size="icon-touch"
              {...buttonPress}
            >
              <PlusIcon />
            </Button>
          }
        />
      </>
      <div className="flex flex-col gap-3 md:px-6 md:pt-5 md:pb-8 items-start self-stretch max-md:px-4 max-md:pt-3 max-md:pb-6">
        <ToggleGroup
          className="-mx-4 -my-1 self-stretch overflow-x-auto px-4 py-1 *:shrink-0 *:self-stretch w-auto md:hidden"
          value={toggleGroupItems.find((item) => item.pressed)?.person ?? ""}
          type="single"
          variant="outline"
          size="default"
          spacing={1}
        >
          {toggleGroupItems.map((toggleGroupItem) => (
            <ToggleGroupItem
              key={toggleGroupItem.id}
              className="h-11 min-w-11"
              value={toggleGroupItem.person}
              {...toggleGroupItem.toggleGroupItemPress}
            >
              {toggleGroupItem.person}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <div className="flex flex-col items-start self-stretch md:hidden" data-callers>
          {run}
        </div>
        <Button
          className="h-11 self-stretch min-w-11 w-auto md:hidden"
          variant="default"
          size="touch"
          {...planRunsPress}
        >
          {t("trade.schedule.action.planRuns")}
        </Button>
        <div className="flex gap-2 pl-13 items-start self-stretch max-md:hidden">
          {runHeads.map((runHead) => (
            <RunHead
              key={runHead.id}
              className="min-w-0 flex-1"
              crew={runHead.crew}
              hasSum={false}
              licence={runHead.licence}
              start={runHead.start}
              van={runHead.van}
            />
          ))}
        </div>
        <div className="h-172 shrink-0 self-stretch max-md:hidden">{day}</div>
      </div>
    </div>
  );
}
