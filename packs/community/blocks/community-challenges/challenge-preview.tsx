// What members see of a challenge, beside the editor and live as it is typed (stage 184). A picture
// from the pack's own words (`previewOf`): who may join and what counts is the host's.
// Drawn from the mock-up .kim/mockups/gym/challenges/gym-screens.html, "New challenge".
import type { previewOf } from "@composable-os/pack-community/client";
import { t } from "@composable-os/pack-community/messages";
import { TrophyIcon } from "lucide-react";
import { cn } from "../ui-utils/utils.ts";

export function ChallengePreview({
  shown,
  picture,
}: {
  shown: ReturnType<typeof previewOf>;
  /** The address of its picture. */
  picture: string | null;
}) {
  return (
    <section
      className="flex flex-col gap-2"
      aria-label={t("community.staffChallenges.preview")}
      data-cos="part:community.challenge.preview"
    >
      <span className="text-xs text-muted-foreground">
        {t("community.staffChallenges.preview")}
      </span>
      <div className="dark flex min-h-72 flex-col gap-3 rounded-2xl border border-border bg-background p-4 text-foreground">
        <span className="text-sm font-medium">{t("community.challenges.home")}</span>
        <div className="flex flex-col gap-3 overflow-hidden rounded-xl border border-border bg-card p-3">
          {picture ? (
            <img
              src={picture}
              alt=""
              className="-m-3 mb-0 aspect-video w-[calc(100%+1.5rem)] max-w-none object-cover"
            />
          ) : null}
          <div className="flex items-center gap-3">
            <TrophyIcon aria-hidden className="size-6 shrink-0 text-primary-ink" />
            <div className="flex min-w-0 flex-col gap-0.5">
              <span
                className={cn("font-medium break-words", !shown.name && "text-muted-foreground")}
              >
                {shown.name || t("community.staffChallenges.yours")}
              </span>
              <span className="text-sm text-muted-foreground">{shown.goal}</span>
            </div>
          </div>
          <dl className="grid gap-1 text-sm">
            {(
              [
                ["community.staffChallenges.dates", shown.days],
                ["community.challenges.finishIt", shown.prize],
                ["community.challenges.price", shown.price],
                ["community.staffChallenges.whoCan", shown.who],
              ] as const
            ).map(([label, value]) =>
              value ? (
                <div key={label} className="flex justify-between gap-3">
                  <dt className="shrink-0 text-muted-foreground">{t(label)}</dt>
                  <dd className="text-right">{value}</dd>
                </div>
              ) : null,
            )}
          </dl>
          <span
            aria-hidden="true"
            className="rounded-full bg-primary py-2.5 text-center text-sm font-medium text-primary-foreground"
          >
            {t("community.challenges.join")}
          </span>
        </div>
      </div>
    </section>
  );
}
