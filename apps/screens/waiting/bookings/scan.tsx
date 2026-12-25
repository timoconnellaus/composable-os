import { formatClock } from "@composable-os/client";
import { t } from "@composable-os/pack-bookings/messages";
import { Alert, AlertDescription, AlertTitle } from "@composable-os/ui/components/alert";
import { Button } from "@composable-os/ui/components/button";
import { EmptyState } from "@composable-os/ui/components/empty-state";
import { Input } from "@composable-os/ui/components/input";
import { PageHeader } from "@composable-os/ui/components/page-layout";
import { QueueGroup, WorkRow } from "@composable-os/ui/components/queue";
import { CircleAlertIcon, CircleCheckIcon, PlusIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

export interface ScanCodeViewWorkRow {
  id: string;
  fact1: string;
  fact2: string;
  line: string;
  title: string;
  divider: boolean;
}

export interface ScanCodeViewProps {
  scanning?: boolean;
  notIn?: boolean;
  notFound?: boolean;
  cameraOff?: boolean;
  noSignal?: boolean;
  code: string;
  codeInput?: Partial<ComponentProps<typeof Input>>;
  summary: string;
  name: string;
  timeZone: string | null;
  workRows: ScanCodeViewWorkRow[];
  count: number;
  buttonPress?: Partial<ComponentProps<typeof Button>>;
  scanCamera: ReactNode;
  openMembershipPress?: Partial<ComponentProps<typeof Button>>;
  checkSomeoneInByNamePress?: Partial<ComponentProps<typeof Button>>;
}

export function ScanCodeView({
  scanning = false,
  notIn = false,
  notFound = false,
  cameraOff = false,
  noSignal = false,
  code,
  codeInput,
  summary,
  name,
  timeZone,
  workRows,
  count,
  buttonPress,
  scanCamera,
  openMembershipPress,
  checkSomeoneInByNamePress,
}: ScanCodeViewProps) {
  return (
    <div className="flex flex-col items-start">
      <>
        <PageHeader
          className="self-stretch max-md:hidden"
          title={t("gym.door.scanTitle")}
          count={false}
        />
        <PageHeader
          className="self-stretch md:hidden"
          title={t("gym.door.scanTitle")}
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
      <div className="flex flex-col items-start self-stretch overflow-hidden">
        <div className="flex flex-col md:gap-4 md:px-6 md:pt-4 md:pb-8 items-start self-stretch max-md:gap-3 max-md:px-4 max-md:pt-3 max-md:pb-6">
          {cameraOff && (
            <EmptyState
              className="self-stretch md:hidden"
              title={t("gym.door.theCameraIsOff")}
              description={t("gym.door.turnOnCamera")}
            />
          )}
          {((!scanning && !notIn && !notFound && !cameraOff && !noSignal) ||
            (scanning && !notIn && !notFound && !cameraOff && !noSignal) ||
            (!scanning && notIn && !notFound && !cameraOff && !noSignal) ||
            (!scanning && !notIn && notFound && !cameraOff && !noSignal)) && (
            <div className="h-65 shrink-0 self-stretch bg-sidebar border border-border rounded-[12px] md:hidden">
              {scanCamera}
            </div>
          )}
          <Input className="h-9 shrink-0 w-70 max-md:hidden" defaultValue={code} {...codeInput} />
          {((!scanning && !notIn && !notFound && !cameraOff && !noSignal) ||
            (!scanning && notIn && !notFound && !cameraOff && !noSignal) ||
            (!scanning && !notIn && notFound && !cameraOff && !noSignal) ||
            (!scanning && !notIn && !notFound && !cameraOff && noSignal)) && (
            <>
              {!scanning && !notIn && !notFound && !cameraOff && !noSignal && (
                <Alert className="self-stretch" variant="default">
                  <CircleCheckIcon />
                  <AlertTitle>{t("gym.door.isIn", { name })}</AlertTitle>
                  <AlertDescription>{summary}</AlertDescription>
                </Alert>
              )}
              {notIn && (
                <Alert className="self-stretch md:hidden" variant="destructive">
                  <CircleAlertIcon />
                  <AlertTitle>{t("gym.door.isNotIn", { name })}</AlertTitle>
                  <AlertDescription>{summary}</AlertDescription>
                </Alert>
              )}
              {notFound && (
                <Alert className="self-stretch md:hidden" variant="warning">
                  <CircleAlertIcon />
                  <AlertTitle>{t("gym.door.notFound")}</AlertTitle>
                  <AlertDescription>{t("gym.door.codeChanged")}</AlertDescription>
                </Alert>
              )}
              {noSignal && (
                <Alert className="self-stretch md:hidden" variant="warning">
                  <CircleAlertIcon />
                  <AlertTitle>{t("gym.door.noSignal")}</AlertTitle>
                  <AlertDescription>{t("gym.door.noSignalDetail")}</AlertDescription>
                </Alert>
              )}
            </>
          )}
          {((!scanning && notIn && !notFound && !cameraOff && !noSignal) ||
            (!scanning && !notIn && !notFound && cameraOff && !noSignal)) && (
            <>
              {notIn && (
                <Button
                  className="h-11 self-stretch min-w-11 w-auto md:hidden md:hidden"
                  variant="outline"
                  size="touch"
                  {...openMembershipPress}
                >
                  {t("gym.door.openMembership")}
                </Button>
              )}
              {!notIn && (
                <Button
                  className="h-11 self-stretch min-w-11 w-auto md:hidden md:hidden"
                  variant="outline"
                  size="touch"
                  {...checkSomeoneInByNamePress}
                >
                  {t("gym.door.checkSomeoneInByName")}
                </Button>
              )}
            </>
          )}
          <QueueGroup
            className="self-stretch"
            tone="plain"
            hasNote={false}
            label={t("gym.door.in")}
            rows={workRows.map((workRow) => (
              <WorkRow
                key={workRow.id}
                className="self-stretch"
                state="default"
                divider={workRow.divider}
                fact1={workRow.fact1}
                fact2={formatClock(workRow.fact2, timeZone)}
                hasAction={false}
                hasAttention={false}
                hasFact1
                hasFact2
                hasFact3={false}
                hasLine
                hasName={false}
                line={workRow.line}
                strongFact2={false}
                title={workRow.title}
              />
            ))}
            count={count}
          />
        </div>
      </div>
    </div>
  );
}
