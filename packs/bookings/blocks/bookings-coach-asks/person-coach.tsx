// On a person's page: who their coach is, set by staff, and the one to ones kept for them every week
// (stage 174, ADRs 2341 and 2344). No drawing has it; the picker is the shared select.
import type { BookingsHooks } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useState } from "react";
import { WeeklyTimes } from "../bookings-one-to-one-parts/weekly-times.tsx";
import { Field, FieldDescription, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";

const NOBODY = "nobody";

export function PersonCoach({
  bookings,
  personId,
}: {
  bookings: Pick<
    BookingsHooks,
    "usePersonCoach" | "usePersonCoachSave" | "useWeeklyTimesFor" | "useWeeklyTimeStop"
  >;
  personId: string;
}) {
  const read = bookings.usePersonCoach({ personId });
  const save = bookings.usePersonCoachSave();
  const weekly = bookings.useWeeklyTimesFor({ personId });
  const stop = bookings.useWeeklyTimeStop();
  const [said, setSaid] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  if (read.error) return <FieldError>{t("gym.coachAsks.notRead")}</FieldError>;
  if (!read.data) {
    return <PageSkeleton inPage shape="form" label={t("gym.personCoach.title")} />;
  }
  const { coach, choices } = read.data;
  // Somebody no longer shown to members can still be who it is now.
  const all = coach && !choices.some((c) => c.id === coach.id) ? [coach, ...choices] : choices;

  async function pick(id: string) {
    setSaid(null);
    setFailed(false);
    try {
      await save.mutateAsync({ personId, staffMemberId: id === NOBODY ? null : id });
      setSaid(t("gym.personCoach.saved"));
    } catch {
      setFailed(true);
    }
    void read.refetch?.();
  }

  return (
    <section className="grid gap-4" aria-label={t("gym.personCoach.title")}>
      <Field className="max-w-xs gap-1">
        <FieldLabel>{t("gym.personCoach.title")}</FieldLabel>
        <Select
          value={coach?.id ?? NOBODY}
          disabled={save.isPending}
          onValueChange={(id) => void pick(id)}
        >
          <SelectTrigger className="w-full max-md:h-11">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NOBODY}>{t("gym.personCoach.nobody")}</SelectItem>
            {all.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name ?? t("gym.bookings.coach")}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <FieldDescription>{t("gym.personCoach.says")}</FieldDescription>
      </Field>
      {said ? (
        <p role="status" className="text-sm">
          {said}
        </p>
      ) : null}
      {failed ? <FieldError>{t("gym.coachAsks.notSaved")}</FieldError> : null}
      <WeeklyTimes
        times={weekly.data?.times ?? []}
        lineOf={(w) =>
          t("gym.weeklyTime.with", {
            service: w.service ?? t("gym.oneToOne.one"),
            name: w.staffMember.name ?? "",
          })
        }
        busy={stop.isPending}
        onStop={async (weeklyId) => {
          setSaid(null);
          setFailed(false);
          try {
            const answer = await stop.mutateAsync({ weeklyId });
            setSaid(answer.result === "refused" ? answer.message : t("gym.weeklyTime.stopped"));
          } catch {
            setFailed(true);
          }
          void weekly.refetch?.();
        }}
      />
    </section>
  );
}
