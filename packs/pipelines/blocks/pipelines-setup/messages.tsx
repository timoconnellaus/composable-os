// How follow-ups and campaigns go out (stage 103 step 5, ADR 1370): whether a follow-up text goes
// by itself when it is due or waits for a person to press Send, how many texts a week one person
// gets, and whether accepted terms count as a yes to offers by text.
//
// The host holds each setting and applies it when a text is due (`followUp.settings.*`); only an
// admin, and only a person, changes one.
import { type PipelinesHooks, refusalOf } from "@composable-os/pack-pipelines/client";
import { type ReactNode, useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../ui-alert-dialog/alert-dialog.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { SelectItem } from "../ui-select/select.tsx";
import { SettingSentence } from "../ui-setting-sentence/setting-sentence.tsx";

type Hooks = Pick<PipelinesHooks, "useFollowUpSettings" | "useUpdateFollowUpSettings">;

/** The offers question every form and every staff member asks, in the same words. */
export const OFFERS_QUESTION = "Want free trials and offers by text?";

export function MessageSettings({
  pipelines,
  back,
  tabs,
}: {
  pipelines: Hooks;
  back?: ReactNode;
  tabs?: ReactNode;
}) {
  const settings = pipelines.useFollowUpSettings();
  const update = pipelines.useUpdateFollowUpSettings();
  const [asking, setAsking] = useState<"sendOnOwn" | "termsCount" | null>(null);
  const [refused, setRefused] = useState<string | null>(null);

  async function change(input: { sendOnOwn?: boolean; weekLimit?: number; termsCount?: boolean }) {
    setRefused(null);
    try {
      await update.mutateAsync(input);
      await settings.refetch?.();
    } catch (error) {
      setRefused(
        refusalOf(error)?.code === "forbidden"
          ? "Only an admin can change these."
          : "That could not be saved. Try again soon.",
      );
    }
  }

  const data = settings.data;
  return (
    <div className="flex flex-col">
      <PageHeader title="Messages" back={back} tabs={tabs} />
      <div className="grid max-w-3xl gap-6 p-4 sm:p-6">
        {settings.isPending && <p aria-busy="true">Loading…</p>}
        {!settings.isPending && !data && (
          <FieldError>These settings could not be loaded. Try again soon.</FieldError>
        )}
        {refused && <FieldError>{refused}</FieldError>}
        {data && (
          <>
            <section className="grid gap-1">
              <h2 className="text-sm font-medium">Follow-ups</h2>
              <SettingSentence
                control="switch"
                before={
                  data.sendOnOwn
                    ? "Follow-ups send by themselves."
                    : "Each follow-up text waits for someone to press Send."
                }
                switchProps={{
                  checked: data.sendOnOwn,
                  disabled: update.isPending,
                  "aria-label": "Follow-ups send by themselves",
                  onCheckedChange: (on: boolean) =>
                    on ? setAsking("sendOnOwn") : void change({ sendOnOwn: false }),
                }}
              />
            </section>
            <section className="grid gap-1">
              <h2 className="text-sm font-medium">How often</h2>
              <SettingSentence
                before="One person gets at most"
                value={String(data.weekLimit)}
                after={`${data.weekLimit === 1 ? "text" : "texts"} a week, and 1 a day`}
                hasSays
                says="Follow-ups and campaigns both count. One over the limit waits for the next free day."
                selectTriggerProps={{
                  value: String(data.weekLimit),
                  onValueChange: (n: string) => void change({ weekLimit: Number(n) }),
                }}
                selectTriggerChildren={["1", "2", "3"].map((n) => (
                  <SelectItem key={n} value={n}>
                    {n}
                  </SelectItem>
                ))}
              />
            </section>
            <section className="grid gap-1" data-testid="offers-by-text">
              <h2 className="text-sm font-medium">Offers by text</h2>
              <p className="text-sm">Forms and staff ask: “{OFFERS_QUESTION}”</p>
              <SettingSentence
                control="switch"
                before={
                  data.termsCount
                    ? "Accepting the terms for a free trial or a membership counts as a yes."
                    : "Accepting the terms does not count as a yes."
                }
                hasSays
                says="A No thanks or a STOP always beats the terms."
                switchProps={{
                  checked: data.termsCount,
                  disabled: update.isPending,
                  "aria-label": "Accepting the terms counts as a yes",
                  onCheckedChange: (on: boolean) =>
                    on ? setAsking("termsCount") : void change({ termsCount: false }),
                }}
              />
            </section>
          </>
        )}
      </div>
      <AlertDialog open={asking !== null} onOpenChange={(open) => !open && setAsking(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {asking === "termsCount"
                ? "Count accepted terms as a yes?"
                : "Send follow-ups by themselves?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {asking === "termsCount"
                ? "Whether accepting terms is enough for marketing texts under Australian spam rules is not settled. Check with your adviser before you switch this on."
                : "Every text on a step's follow-ups will go out when it is due, without anyone pressing Send."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>
              {asking === "termsCount" ? "Leave it off" : "Keep pressing Send"}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const what = asking;
                setAsking(null);
                if (what) void change({ [what]: true });
              }}
            >
              {asking === "termsCount" ? "Switch on" : "Send by themselves"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
