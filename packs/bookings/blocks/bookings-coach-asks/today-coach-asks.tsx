// What people asked about their coach (stage 174, ADR 2344), answered Yes or No on Today by whoever
// manages the coaches. No drawing has it: a row each, as those who asked for a place are. Whoever
// is asked not to have is told only that somebody else has more to answer, never who or what.
import { askLine, type BookingsHooks, type CoachAsk } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { QueueGroup, WorkRow } from "../ui-queue/queue.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";

export function TodayCoachAsks({
  bookings,
}: {
  bookings: Pick<BookingsHooks, "useCoachAsks" | "useAnswerCoachAsk" | "useOneToOneSetup">;
}) {
  const waiting = bookings.useCoachAsks();
  const answer = bookings.useAnswerCoachAsk();
  // Who could be theirs, for somebody who asked for another without naming one.
  const staffMembers = bookings.useOneToOneSetup().data?.staffMembers ?? [];
  const [picks, setPicks] = useState<Record<string, string>>({});
  const [said, setSaid] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  if (waiting.isPending) return null;
  if (waiting.error || !waiting.data) return <FieldError>{t("gym.coachAsks.notRead")}</FieldError>;
  const { asks, hidden } = waiting.data;
  if (!asks.length && !hidden && !said) return null;

  async function reply(ask: CoachAsk, yes: boolean) {
    setSaid(null);
    setFailed(false);
    try {
      const out = await answer.mutateAsync({
        askId: ask.id,
        yes,
        ...(yes && picks[ask.id] ? { staffMemberId: picks[ask.id] } : {}),
      });
      setSaid(out.message);
    } catch {
      setFailed(true);
    }
    await waiting.refetch?.();
  }

  return (
    <section aria-label={t("gym.coachAsks.title")} className="grid gap-2 px-6 pt-4">
      {asks.length ? (
        <QueueGroup
          tone="plain"
          hasNote={false}
          label={t("gym.coachAsks.title")}
          count={asks.length}
          rows={asks.map((ask, i) => {
            const name = ask.person?.name ?? t("gym.coachAsks.someone");
            return (
              <WorkRow
                key={ask.id}
                className="self-stretch"
                divider={i > 0}
                title={name}
                line={askLine(ask)}
                hasFact1={false}
                hasFact2={false}
                hasFact3={false}
                hasAction
                action={
                  <>
                    {ask.kind === "different" && !ask.staffMember && staffMembers.length ? (
                      <Select
                        value={picks[ask.id] ?? ""}
                        disabled={answer.isPending}
                        onValueChange={(id) => setPicks((all) => ({ ...all, [ask.id]: id }))}
                      >
                        <SelectTrigger
                          className="w-44 max-md:h-11 max-md:w-full"
                          aria-label={t("gym.coachAsks.pickFor", { name })}
                        >
                          <SelectValue placeholder={t("gym.coachAsks.pick")} />
                        </SelectTrigger>
                        <SelectContent>
                          {staffMembers
                            .filter((m) => m.id !== ask.now?.id)
                            .map((m) => (
                              <SelectItem key={m.id} value={m.id}>
                                {m.name}
                              </SelectItem>
                            ))}
                        </SelectContent>
                      </Select>
                    ) : null}
                    <Button
                      type="button"
                      variant="outline"
                      className="max-md:h-11 max-md:w-full"
                      disabled={answer.isPending}
                      aria-label={t("gym.coachAsks.noTo", { name })}
                      onClick={() => void reply(ask, false)}
                    >
                      {t("gym.coachAsks.no")}
                    </Button>
                    <Button
                      type="button"
                      className="max-md:h-11 max-md:w-full"
                      disabled={answer.isPending}
                      aria-label={t("gym.coachAsks.yesTo", { name })}
                      onClick={() => void reply(ask, true)}
                    >
                      {t("gym.coachAsks.yes")}
                    </Button>
                  </>
                }
              />
            );
          })}
        />
      ) : null}
      {hidden ? (
        <p className="text-muted-foreground text-sm">
          {t("gym.coachAsks.hidden", { count: hidden })}
        </p>
      ) : null}
      {said ? (
        <p role="status" className="text-sm">
          {said}
        </p>
      ) : null}
      {failed ? <FieldError>{t("gym.coachAsks.notSaved")}</FieldError> : null}
    </section>
  );
}
