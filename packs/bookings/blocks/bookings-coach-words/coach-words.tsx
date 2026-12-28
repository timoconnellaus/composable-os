// On a coach's profile (stage 186): what their page says now, and, when they have written something
// new and the business checks it first, the new words with somebody's yes or no. Drawn as
// .kim/mockups/gym/coach-pages/, `their-page-1`.
import type { BookingsHooks } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useState } from "react";
import { CouldNotLoad, Loading } from "../bookings-one-to-one-parts/parts.tsx";
import { Button } from "../ui-button/button.tsx";
import { FieldError } from "../ui-field/field.tsx";

export function CoachWords({
  bookings,
  staffMemberId,
}: {
  bookings: Pick<BookingsHooks, "useCoachWords" | "useCheckCoachWords">;
  staffMemberId: string;
}) {
  const read = bookings.useCoachWords(staffMemberId);
  const check = bookings.useCheckCoachWords();
  const [said, setSaid] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  if (read.error) return <CouldNotLoad onAgain={() => void read.refetch?.()} />;
  if (!read.data) return <Loading shape="form" />;
  const { name, words, waiting, certificates, shown } = read.data.page;

  async function answer(show: boolean) {
    if (!waiting) return;
    setSaid(null);
    setFailed(false);
    try {
      const { result } = await check.mutateAsync({ staffMemberId, show, seen: waiting });
      setSaid(
        t(
          result === "changed"
            ? "gym.coachPage.moved"
            : result === "shown"
              ? "gym.coachPage.shown"
              : "gym.coachPage.kept",
        ),
      );
      await read.refetch?.();
    } catch {
      setFailed(true);
    }
  }
  return (
    <section className="grid max-w-xl gap-4" aria-label={t("gym.coachPage.titleTheirs")}>
      {shown ? null : <p className="text-sm">{t("gym.coachPage.notShown")}</p>}
      {said ? (
        <p role="status" className="rounded-md border bg-muted px-4 py-3 text-sm">
          {said}
        </p>
      ) : null}
      <p className="whitespace-pre-line">{words ?? t("gym.coachPage.noWords")}</p>
      {certificates.length ? (
        <p className="text-muted-foreground text-sm">{certificates.join(", ")}</p>
      ) : null}
      {waiting ? (
        <div className="grid gap-3 rounded-md border p-4">
          <h3 className="font-semibold text-base">{t("gym.coachPage.checkTitle", { name })}</h3>
          <p className="whitespace-pre-line">{waiting}</p>
          <p className="text-muted-foreground text-sm">{t("gym.coachPage.checkLine")}</p>
          {failed ? <FieldError>{t("gym.coachPage.notSaved")}</FieldError> : null}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="touch"
              disabled={check.isPending}
              onClick={() => void answer(true)}
            >
              {t("gym.coachPage.show")}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="touch"
              disabled={check.isPending}
              onClick={() => void answer(false)}
            >
              {t("gym.coachPage.keep")}
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
