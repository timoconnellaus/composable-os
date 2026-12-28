// The members waiting for a yes to pause (stage 162, ADR 2224): for a special reason, with the photo
// they added, or on a plan where staff agree to every pause. Opening one shows what they sent and
// what the days come to; staff say yes for those days or others, or say no and why. Nobody waits
// unseen: the longest is first, above the rest of the queue. Not in a mock-up: drawn as the members
// who asked to cancel are (leave-requests.tsx).
import { formatDay } from "@composable-os/client";
import {
  type MembershipsHooks,
  type PauseAsk,
  pauseErrorWords,
  pauseLines,
} from "@composable-os/pack-memberships/client";
import { t } from "@composable-os/pack-memberships/messages";
import { useState } from "react";
import { Alert, AlertTitle } from "../ui-alert/alert.tsx";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { QueueGroup, WorkRow } from "../ui-queue/queue.tsx";
import { DetailItem, DetailList } from "../ui-record/record.tsx";
import { SettingSentence } from "../ui-setting-sentence/setting-sentence.tsx";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "../ui-sheet/sheet.tsx";
import { Textarea } from "../ui-textarea/textarea.tsx";
import { RequestProof } from "./request-proof.tsx";

const dayOf = (value: string) => formatDay(value, { weekday: "short", year: false });

type AnswerHooks = Pick<MembershipsHooks, "usePauseAnswer" | "useProofs" | "usePausing">;

export function PauseRequests({
  memberships,
  requests,
  onAnswered,
}: {
  memberships: AnswerHooks;
  requests: readonly PauseAsk[];
  onAnswered: () => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  // After a yes the payment provider did not confirm: the request is gone from the list by then.
  const [said, setSaid] = useState<string | null>(null);
  const opened = requests.find((r) => r.id === open);
  const says = said ? (
    <p role="status" className="self-stretch text-sm">
      {said}
    </p>
  ) : null;
  if (!requests.length) return says;
  return (
    <>
      {says}
      <QueueGroup
        className="self-stretch"
        tone="attention"
        hasNote={false}
        label={t("gym.memberships.pauseRequests.title")}
        count={requests.length}
        rows={requests.map((request, at) => (
          <WorkRow
            key={request.id}
            className="self-stretch"
            divider={at > 0}
            title={request.personName ?? request.planTitle}
            line={[
              t("gym.memberships.requests.asked", { day: dayOf(request.askedAt) }),
              request.special,
            ]
              .filter(Boolean)
              .join(" ")}
            fact1={request.planTitle}
            hasFact2={false}
            hasFact3={false}
            hasAction
            action={
              <Button variant="outline" size="default" onClick={() => setOpen(request.id)}>
                {t("gym.memberships.requests.answer")}
              </Button>
            }
          />
        ))}
      />
      {opened ? (
        <Answer
          key={opened.id}
          memberships={memberships}
          request={opened}
          onClose={() => setOpen(null)}
          onAnswered={(waits) => {
            const name = opened.personName ?? opened.planTitle;
            setSaid(waits ? t("gym.memberships.pauseRequests.notConfirmed", { name }) : null);
            onAnswered();
          }}
        />
      ) : null}
    </>
  );
}

function Answer({
  memberships,
  request,
  onClose,
  onAnswered,
}: {
  memberships: AnswerHooks;
  request: PauseAsk;
  onClose: () => void;
  onAnswered: (waits: boolean) => void;
}) {
  const answer = memberships.usePauseAnswer();
  const first = memberships.usePausing([request.subscriptionId]).data?.items[0];
  const reason = first?.reasons.find((r) => r.name === request.special);
  const [from, setFrom] = useState<string | null>(null);
  const [back, setBack] = useState<string | null>(null);
  const [noEnd, setNoEnd] = useState(false);
  const [words, setWords] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const startsOn = request.longer ? null : (from ?? request.startsOn ?? first?.soonest ?? null);
  const backOn = noEnd ? null : (back ?? request.backOn ?? "");
  const item = memberships.usePausing(first ? [request.subscriptionId] : [], {
    startsOn,
    backOn,
    special: reason?.id ?? null,
  }).data?.items[0];
  const chosen = backOn ? item?.chosen : null;
  // That staff agree to every pause on this plan is what this answer is.
  const refusals = (chosen?.refusals ?? []).filter((r) => r.rule !== "pause_staff");
  const name = request.personName ?? request.planTitle;

  async function say(allow: boolean) {
    const told = words.trim();
    if (!allow && !told) return setProblem(t("gym.memberships.requests.sayWhy"));
    if (allow && !noEnd && !backOn && !reason?.longest) {
      return setProblem(t("gym.memberships.pauseRequests.chooseBack"));
    }
    setProblem(null);
    try {
      const out = await answer.mutateAsync({
        id: request.id,
        allow,
        ...(told ? { answer: told } : {}),
        ...(allow && startsOn ? { startsOn } : {}),
        ...(allow && backOn ? { backOn } : {}),
        ...(allow && noEnd ? { noEnd } : {}),
        ...(allow && refusals.length
          ? {
              anyway: {
                rules: refusals.map((r) => r.rule),
                reason: told || t("gym.memberships.pauseRequests.agreed"),
              },
            }
          : {}),
      });
      onClose();
      onAnswered(out.asked !== null && out.asked !== "sent");
    } catch (e) {
      setProblem(pauseErrorWords(e));
    }
  }

  const date = (id: string, label: string, value: string, onChange: (day: string) => void) => (
    <Field className="grid gap-2">
      <FieldLabel htmlFor={`${id}-${request.id}`}>{label}</FieldLabel>
      <Input
        id={`${id}-${request.id}`}
        type="date"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </Field>
  );

  return (
    <Sheet open onOpenChange={(next) => !next && onClose()}>
      <SheetContent side="right" size="default" showCloseButton>
        <SheetHeader>
          <SheetTitle>
            {t(
              request.longer
                ? "gym.memberships.pauseRequests.asksLonger"
                : "gym.memberships.pauseRequests.asksToPause",
              { name },
            )}
          </SheetTitle>
          <SheetDescription>{request.planTitle}</SheetDescription>
        </SheetHeader>
        <SheetBody className="grid content-start gap-4">
          <DetailList className="grid gap-3">
            <DetailItem
              label={t("gym.memberships.requests.askedOn")}
              value={dayOf(request.askedAt)}
            />
            {request.special ? (
              <DetailItem label={t("gym.memberships.requests.reason")} value={request.special} />
            ) : null}
            {request.why ? (
              <DetailItem label={t("gym.memberships.requests.why")} value={request.why} />
            ) : null}
          </DetailList>
          <RequestProof memberships={memberships} proof={request.proof} />
          {startsOn === null
            ? null
            : date("pause-from", t("gym.memberships.pausing.from"), startsOn, setFrom)}
          {backOn === null
            ? null
            : date("pause-back", t("gym.memberships.pausing.backOn"), backOn, setBack)}
          {reason && !reason.longest ? (
            <SettingSentence
              control="switch"
              before={t("gym.memberships.pauseRequests.noEnd")}
              hasAfter={false}
              switchProps={{ checked: noEnd, onCheckedChange: setNoEnd }}
            />
          ) : null}
          {item && chosen ? (
            <DetailList className="grid gap-3">
              {pauseLines(item, chosen, request.currency)
                .filter((line) => line.key !== "back")
                .map((line) => (
                  <DetailItem key={line.key} label={line.label} value={line.value} />
                ))}
            </DetailList>
          ) : null}
          {refusals.map((r) => (
            <Alert key={r.rule} variant="warning">
              <AlertTitle className="line-clamp-none">{r.message}</AlertTitle>
            </Alert>
          ))}
          <Field className="grid gap-2">
            <FieldLabel htmlFor={`pause-answer-${request.id}`}>
              {t("gym.memberships.requests.tellThem")}
            </FieldLabel>
            <Textarea
              id={`pause-answer-${request.id}`}
              value={words}
              maxLength={500}
              onChange={(e) => setWords(e.target.value)}
            />
          </Field>
          <p className="text-sm text-muted-foreground">
            {t("gym.memberships.pauseRequests.yesMeans")}
          </p>
          {problem ? <FieldError>{problem}</FieldError> : null}
        </SheetBody>
        <SheetFooter>
          <Button disabled={answer.isPending} onClick={() => void say(true)}>
            {t(
              refusals.length
                ? "gym.memberships.pauseRequests.yesAnyway"
                : "gym.memberships.pauseRequests.yes",
            )}
          </Button>
          <Button variant="outline" disabled={answer.isPending} onClick={() => void say(false)}>
            {t("gym.memberships.requests.no")}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
