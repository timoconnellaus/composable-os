// How follow-ups and campaigns go out (stage 103 step 5, ADR 1370): whether a follow-up text goes
// by itself when it is due or waits for a person to press Send, how many texts a week one person
// gets, and whether accepted terms count as a yes to offers by text.
//
// The host holds each setting and applies it when a text is due (`followUp.settings.*`); only an
// admin, and only a person, changes one.
import {
  capital,
  type PipelinesHooks,
  type PipelinesWords,
  refusalOf,
} from "@composable-os/pack-pipelines/client";
import { type ReactNode, useId, useState } from "react";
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
import { Button } from "../ui-button/button.tsx";
import { Field, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { SelectItem } from "../ui-select/select.tsx";
import { SettingSentence } from "../ui-setting-sentence/setting-sentence.tsx";
import { Textarea } from "../ui-textarea/textarea.tsx";

type Hooks = Pick<PipelinesHooks, "useFollowUpSettings" | "useUpdateFollowUpSettings">;

export function MessageSettings({
  pipelines,
  words,
  back,
  tabs,
}: {
  pipelines: Hooks;
  words: PipelinesWords;
  back?: ReactNode;
  tabs?: ReactNode;
}) {
  const settings = pipelines.useFollowUpSettings();
  const update = pipelines.useUpdateFollowUpSettings();
  const [asking, setAsking] = useState<"sendOnOwn" | "termsCount" | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  // The line in the terms, as typed; null until it is touched, when the saved one shows.
  const [typed, setTyped] = useState<string | null>(null);
  const [lineMissing, setLineMissing] = useState(false);
  const lineId = useId();

  async function change(input: {
    sendOnOwn?: boolean;
    weekLimit?: number;
    termsCount?: boolean;
    termsLine?: string;
  }) {
    setRefused(null);
    try {
      await update.mutateAsync(input);
      await settings.refetch?.();
      if (input.termsLine !== undefined) setTyped(null);
    } catch (error) {
      setRefused(
        refusalOf(error)?.code === "forbidden"
          ? "Only an admin can change these."
          : "That could not be saved. Try again soon.",
      );
    }
  }

  const data = settings.data;
  const line = (typed ?? data?.termsLine ?? "").trim();
  return (
    <div className="flex flex-col">
      <PageHeader title="Messages" back={back} tabs={tabs} />
      <div className="grid max-w-3xl gap-6 p-4 sm:p-6">
        {settings.isPending && <PageSkeleton shape="form" label="the settings" />}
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
            <section className="grid gap-1" data-cos="part:pipelines.offersByText">
              <h2 className="text-sm font-medium">{capital(words.offers)}</h2>
              <p className="text-sm">Forms and staff ask: “{words.offersQuestion}”</p>
              <SettingSentence
                control="switch"
                before={
                  data.termsCount
                    ? words.termsCount
                    : "Accepting the terms does not count as a yes."
                }
                hasSays
                says={`“${words.no}” or a STOP always beats the terms.`}
                switchProps={{
                  checked: data.termsCount,
                  disabled: update.isPending,
                  "aria-label": "Accepting the terms counts as a yes",
                  onCheckedChange: (on: boolean) => {
                    if (!on) return void change({ termsCount: false });
                    setLineMissing(!line);
                    if (line) setAsking("termsCount");
                  },
                }}
              />
              <Field>
                <FieldLabel htmlFor={lineId}>The line in your terms that says so</FieldLabel>
                <Textarea
                  id={lineId}
                  rows={2}
                  maxLength={500}
                  value={typed ?? data.termsLine}
                  aria-invalid={lineMissing}
                  onChange={(e) => {
                    setTyped(e.target.value);
                    setLineMissing(false);
                  }}
                />
                {lineMissing && <FieldError>Add the line from your terms</FieldError>}
              </Field>
              {data.termsCount && typed !== null && line !== data.termsLine && (
                <div>
                  <Button
                    size="sm"
                    disabled={update.isPending}
                    onClick={() => (line ? void change({ termsLine: line }) : setLineMissing(true))}
                  >
                    Save
                  </Button>
                </div>
              )}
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
                if (what === "termsCount") void change({ termsCount: true, termsLine: line });
                else if (what) void change({ sendOnOwn: true });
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
