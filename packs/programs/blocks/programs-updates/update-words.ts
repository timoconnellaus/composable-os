// Words a coach's weekly updates say in more than one place (stage 176).
import { t } from "@composable-os/pack-programs/messages";

export const nameOf = (name: string | null) => name ?? t("gym.updates.someone");
export const wordsOf = (error: unknown): string =>
  (error as { message?: string } | null)?.message || t("gym.updates.failed");

/** "Missed 2 in a row". */
export const missedWords = (count: number) =>
  count === 1 ? t("gym.updates.missedOne") : t("gym.updates.missed", { count });
