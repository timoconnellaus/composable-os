// Weekly updates on a coach's Today (stage 176): a short list, there only when something waits. In a
// file of its own, with no page header: Today draws the page's title, and this draws nothing when
// nothing waits.
import type { ScreenLinks } from "@composable-os/client";
import type { ProgramsHooks } from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { Button } from "../ui-button/button.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { TodaySection } from "../ui-today/today.tsx";
import { type UpdateRow, UpdateRows } from "./update-rows.tsx";
import { missedWords, nameOf, wordsOf } from "./update-words.ts";

/** The most Today lists of those who missed; the rest are on the page. */
const ON_TODAY = 3;

/** Who missed several in a row and has not been written to, and how many wait for a reply. */
export function UpdatesToday({
  programs,
  links,
}: {
  programs: Pick<ProgramsHooks, "useMissedUpdates">;
  links?: ScreenLinks;
}) {
  const read = programs.useMissedUpdates();
  if (read.isPending) return null;
  if (read.error || !read.data) return <FieldError>{wordsOf(read.error)}</FieldError>;
  const missed = read.data.missed.filter((one) => one.messagedOn === null);
  const { unanswered } = read.data;
  const go = (record?: string) => () => links?.go(links.screen("updates", record));
  const rows: UpdateRow[] = [
    ...missed.slice(0, ON_TODAY).map((one) => ({
      id: one.id,
      title: nameOf(one.person),
      line: missedWords(one.count),
      onPress: go(one.id),
    })),
    ...(unanswered
      ? [
          {
            id: "new",
            title:
              unanswered === 1
                ? t("gym.updates.newOnTodayOne")
                : t("gym.updates.newOnToday", { count: unanswered }),
            line: t("gym.updates.newOnTodayLine"),
            onPress: go(),
          },
        ]
      : []),
  ];
  if (!rows.length) return null;
  return (
    <TodaySection
      title={t("gym.updates.title")}
      countLabel={String(missed.length + unanswered)}
      hasAction={missed.length > ON_TODAY && links !== undefined}
      action={
        <Button variant="ghost" size="touch" onClick={go()}>
          {t("gym.updates.seeAll")}
        </Button>
      }
      content={<UpdateRows rows={rows} />}
    />
  );
}
