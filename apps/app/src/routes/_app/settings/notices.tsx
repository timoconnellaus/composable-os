// Settings, Telling people (stage 188, ADR 2481): how a new price is told to people who have
// already joined, and whether it can be at all. Off until an admin turns it on, with the warning to
// ask a lawyer first always on the page. Kind: a set-up page, narrow; each line saves as it is
// changed.
import type { CoreInput } from "@composable-os/core";
import { Alert, AlertDescription, AlertTitle } from "@composable-os/ui/components/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@composable-os/ui/components/card";
import { SelectItem } from "@composable-os/ui/components/select";
import { SettingSentence } from "@composable-os/ui/components/setting-sentence";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { createFileRoute } from "@tanstack/react-router";
import { ScaleIcon } from "lucide-react";
import { toast } from "sonner";
import { ErrorState } from "#/components/empty-state";
import { PageLayout } from "#/components/layout/page-layout";
import { opensWith, read } from "#/lib/page-reads";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

export const Route = createFileRoute("/_app/settings/notices")({
  staticData: { pageWidth: "narrow", skeleton: "form" },
  loader: (page) => opensWith(page, [read("notice.settings.get", {})]),
  component: NoticeSettingsPage,
});

const NOTICE = [14, 21, 28, 30, 35, 42, 60, 90];
const LEAVE = [0, 7, 14, 21, 28, 30];
const days = (n: number) => (n === 1 ? "1 day" : `${n} days`);
const withNow = (choices: number[], now: number) =>
  [...new Set([...choices, now])].sort((a, b) => a - b);

function NoticeSettingsPage() {
  const settings = useOp("notice.settings.get", {});
  const save = useOpMutation("notice.settings.update", { invalidates: ["notice."] });
  const change = (input: CoreInput<"notice.settings.update">) =>
    save.mutate(input, {
      onSuccess: () => {
        toast.success("Saved");
      },
      onError: (error) => {
        toast.error(errorMessage(error));
      },
    });
  const s = settings.data;
  return (
    <PageLayout title="Telling people" back={{ to: "/settings", label: "Settings" }}>
      {s ? (
        <Card>
          <CardHeader>
            <CardTitle>A new price for people who've already joined</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3" data-cos="part:notice-settings">
            <Alert>
              <ScaleIcon aria-hidden="true" />
              <AlertTitle>Ask a lawyer before you turn this on</AlertTitle>
              <AlertDescription>
                <p>
                  How much notice people need, and whether they can leave with no fee, depends on
                  the law where you are and on the terms they agreed to.
                </p>
              </AlertDescription>
            </Alert>
            <SettingSentence
              control="switch"
              before="Let staff raise the price of people who've already joined"
              switchProps={{
                checked: s.riseOn,
                disabled: save.isPending,
                onCheckedChange: (riseOn) => change({ riseOn }),
              }}
              hasSays
              says="While this is off, staff can write the message and see who it would reach, but can't send it."
            />
            <SettingSentence
              before="Tell them"
              after="before the new price starts"
              value={days(s.noticeDays)}
              selectTriggerProps={{
                value: String(s.noticeDays),
                disabled: save.isPending,
                onValueChange: (v) => change({ noticeDays: Number(v) }),
              }}
              selectTriggerChildren={withNow(NOTICE, s.noticeDays).map((n) => (
                <SelectItem key={n} value={String(n)}>
                  {days(n)}
                </SelectItem>
              ))}
            />
            <SettingSentence
              before="They can leave with no fee for"
              after="after being told"
              value={days(s.leaveDays)}
              selectTriggerProps={{
                value: String(s.leaveDays),
                disabled: save.isPending,
                onValueChange: (v) => change({ leaveDays: Number(v) }),
              }}
              selectTriggerChildren={withNow(LEAVE, s.leaveDays).map((n) => (
                <SelectItem key={n} value={String(n)}>
                  {days(n)}
                </SelectItem>
              ))}
            />
            <SettingSentence
              control="switch"
              before="Leave out people in a contract until it ends"
              switchProps={{
                checked: s.skipContracts,
                disabled: save.isPending,
                onCheckedChange: (skipContracts) => change({ skipContracts }),
              }}
              hasSays
              says="They're told when their contract ends, with the same notice from then."
            />
          </CardContent>
        </Card>
      ) : settings.isError ? (
        <ErrorState
          title="Could not load these settings"
          error={settings.error}
          onRetry={() => void settings.refetch()}
        />
      ) : (
        <Skeleton className="h-72" />
      )}
    </PageLayout>
  );
}
