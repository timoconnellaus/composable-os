// The members waiting for a yes to leave (stage 161, ADR 2212): those whose contract only staff may
// end, and those whose reason makes it free, with the photo they added. Opening one shows what they
// sent; staff say yes, or say no and why. Nobody waits unseen: the longest is first, above the rest
// of the queue. Not in a mock-up: drawn from the queue's own parts.
import { accountErrorWords, formatDay, formatMinor } from "@composable-os/client";
import type {
  AskedOfProvider,
  LeavingRequest,
  MembershipsHooks,
} from "@composable-os/pack-memberships/client";
import { t } from "@composable-os/pack-memberships/messages";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { QueueGroup, WorkRow } from "../ui-queue/queue.tsx";
import { DetailItem, DetailList } from "../ui-record/record.tsx";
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

const dayOf = (value: string) => formatDay(value, { weekday: "short", year: false });

type AnswerHooks = Pick<MembershipsHooks, "useLeavingAnswer" | "useProofs">;

export function LeaveRequests({
  memberships,
  requests,
  onAnswered,
}: {
  memberships: AnswerHooks;
  requests: readonly LeavingRequest[];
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
        label={t("gym.memberships.requests.title")}
        count={requests.length}
        rows={requests.map((request, at) => (
          <WorkRow
            key={request.id}
            className="self-stretch"
            divider={at > 0}
            title={request.personName ?? request.planTitle}
            line={[
              t("gym.memberships.requests.asked", { day: dayOf(request.askedAt) }),
              request.freeReason,
            ]
              .filter(Boolean)
              .join(" ")}
            fact1={request.planTitle}
            hasFact2
            fact2={
              request.fee > 0
                ? t("gym.memberships.requests.feeOf", {
                    amount: formatMinor(request.fee, request.currency),
                  })
                : t("gym.memberships.leaving.noFee")
            }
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
          onAnswered={(asked) => {
            const name = opened.personName ?? opened.planTitle;
            setSaid(
              asked === "pending"
                ? t("gym.memberships.requests.allowedPending", { name })
                : asked === "unknown" || asked === "refused"
                  ? t("gym.memberships.requests.allowedUnconfirmed", { name })
                  : null,
            );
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
  request: LeavingRequest;
  onClose: () => void;
  onAnswered: (asked: AskedOfProvider) => void;
}) {
  const answer = memberships.useLeavingAnswer();
  const proofs = memberships.useProofs(request.proof ? [request.proof] : []);
  const [file] = proofs.data?.items ?? [];
  const [words, setWords] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  async function say(allow: boolean) {
    const told = words.trim();
    if (!allow && !told) {
      setProblem(t("gym.memberships.requests.sayWhy"));
      return;
    }
    setProblem(null);
    try {
      const out = await answer.mutateAsync({
        id: request.id,
        allow,
        ...(told ? { answer: told } : {}),
      });
      onClose();
      onAnswered(out.asked);
    } catch (e) {
      setProblem(accountErrorWords(e));
    }
  }

  return (
    <Sheet open onOpenChange={(next) => !next && onClose()}>
      <SheetContent side="right" size="default" showCloseButton>
        <SheetHeader>
          <SheetTitle>
            {t("gym.memberships.requests.asksToLeave", {
              name: request.personName ?? request.planTitle,
            })}
          </SheetTitle>
          <SheetDescription>{request.planTitle}</SheetDescription>
        </SheetHeader>
        <SheetBody className="grid content-start gap-4">
          <DetailList className="grid gap-3">
            <DetailItem
              label={t("gym.memberships.requests.askedOn")}
              value={dayOf(request.askedAt)}
            />
            {request.freeReason ? (
              <DetailItem label={t("gym.memberships.requests.reason")} value={request.freeReason} />
            ) : null}
            {request.why ? (
              <DetailItem label={t("gym.memberships.requests.why")} value={request.why} />
            ) : null}
            {request.lastDay ? (
              <DetailItem
                label={t("gym.memberships.requests.lastDayIfYes")}
                value={dayOf(request.lastDay)}
              />
            ) : null}
            {request.fee > 0 ? (
              <DetailItem
                label={t("gym.memberships.requests.feeOtherwise")}
                value={formatMinor(request.fee, request.currency)}
              />
            ) : null}
          </DetailList>
          {request.proof ? (
            file ? (
              <a
                href={file.url}
                target="_blank"
                rel="noreferrer"
                className="block w-fit underline underline-offset-4"
              >
                {file.type === "application/pdf" ? (
                  <span className="inline-flex min-h-11 items-center">
                    {t("gym.memberships.requests.saveProof")}
                  </span>
                ) : (
                  <img
                    src={file.smallUrl ?? file.url}
                    alt={t("gym.memberships.requests.proofAlt")}
                    className="max-h-64 rounded-lg border border-border"
                  />
                )}
              </a>
            ) : proofs.isPending ? null : (
              <p className="text-sm">{t("gym.memberships.requests.noProof")}</p>
            )
          ) : null}
          <Field className="grid gap-2">
            <FieldLabel htmlFor={`answer-${request.id}`}>
              {t("gym.memberships.requests.tellThem")}
            </FieldLabel>
            <Textarea
              id={`answer-${request.id}`}
              value={words}
              maxLength={500}
              onChange={(e) => setWords(e.target.value)}
            />
          </Field>
          <p className="text-sm text-muted-foreground">{t("gym.memberships.requests.yesMeans")}</p>
          {problem ? <FieldError>{problem}</FieldError> : null}
        </SheetBody>
        <SheetFooter>
          <Button disabled={answer.isPending} onClick={() => void say(true)}>
            {t("gym.memberships.requests.yes")}
          </Button>
          <Button variant="outline" disabled={answer.isPending} onClick={() => void say(false)}>
            {t("gym.memberships.requests.no")}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
