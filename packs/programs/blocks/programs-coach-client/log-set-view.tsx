import { t } from "@composable-os/pack-programs/messages";
import type { ComponentProps } from "react";
import { BodyPhoneGap16 } from "../programs-parts/body-phone-gap-16.tsx";
import { Button } from "../ui-button/button.tsx";
import { PageBack, PageBackMark, PageHeader } from "../ui-page-layout/page-layout.tsx";
import { DetailItem } from "../ui-record/record.tsx";
import { SetCell, SetLine } from "../ui-set-line/set-line.tsx";

export interface LogSetViewProps {
  sessionName: string;
  clientName: string;
  setTitle: string;
  reps: ComponentProps<typeof SetCell>["value"];
  repsSetCell?: Partial<ComponentProps<typeof SetCell>>;
  unit: string;
  load: ComponentProps<typeof SetCell>["value"];
  loadSetCell?: Partial<ComponentProps<typeof SetCell>>;
  rpe: ComponentProps<typeof SetCell>["value"];
  rpeSetCell?: Partial<ComponentProps<typeof SetCell>>;
  value: string;
  value2: string;
  firstName: string;
  value3: string;
  n: number;
  logSetPress?: Partial<ComponentProps<typeof Button>>;
  cancelPress?: Partial<ComponentProps<typeof Button>>;
  pageHeaderHref?: ComponentProps<typeof PageBack>["href"];
}

export function LogSetView({
  sessionName,
  clientName,
  setTitle,
  reps,
  repsSetCell,
  unit,
  load,
  loadSetCell,
  rpe,
  rpeSetCell,
  value,
  value2,
  firstName,
  value3,
  n,
  logSetPress,
  cancelPress,
  pageHeaderHref,
}: LogSetViewProps) {
  return (
    <div className="flex flex-col items-start">
      <PageHeader
        className="self-stretch"
        title={setTitle}
        description={t("gym.coach.forClient", { clientName })}
        count={false}
        back={
          <PageBack href={pageHeaderHref}>
            <PageBackMark />
            {sessionName}
          </PageBack>
        }
      />
      <BodyPhoneGap16
        className="self-stretch"
        content={
          <>
            <SetLine
              className="self-stretch"
              cells={
                <>
                  <SetCell
                    className="min-w-0 flex-1"
                    state="editing"
                    hasLabel
                    hasUnit={false}
                    label={t("gym.coach.log.reps")}
                    value={reps}
                    {...repsSetCell}
                  />
                  <SetCell
                    className="min-w-0 flex-1"
                    state="rest"
                    hasLabel
                    hasUnit
                    label={t("gym.coach.log.load")}
                    unit={unit}
                    value={load}
                    {...loadSetCell}
                  />
                  <SetCell
                    className="min-w-0 flex-1"
                    state="rest"
                    hasLabel
                    hasUnit={false}
                    label={t("gym.coach.log.rpe")}
                    value={rpe}
                    {...rpeSetCell}
                  />
                </>
              }
              hasSet={false}
            />
            <DetailItem className="self-stretch" label={t("gym.training.planned")} value={value} />
            <DetailItem
              className="self-stretch"
              label={t("gym.training.lastTime")}
              value={value2}
            />
            <DetailItem
              className="self-stretch"
              label={t("gym.coach.shownTo", { firstName })}
              value={value3}
            />
            <Button
              className="h-11 self-stretch min-w-11 w-auto"
              variant="default"
              size="touch"
              {...logSetPress}
            >
              {t("gym.coach.logSet", { n })}
            </Button>
            <Button
              className="h-11 self-stretch min-w-11 w-auto"
              variant="outline"
              size="touch"
              {...cancelPress}
            >
              {t("gym.training.cancel")}
            </Button>
          </>
        }
      />
    </div>
  );
}
