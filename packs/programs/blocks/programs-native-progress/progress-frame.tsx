// What each part of Progress sits in (stage 172): the way back, the title, and the switch between
// lifts, tests, body scans and goals. Written by hand from the shared phone parts and the drawing
// (.kim/mockups/gym/tests-scans-goals, "See your progress"; ADR 1770). It holds no state.
import { formatDay, outOfReach } from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import type { ReactNode } from "react";
import { BackHeader } from "../native-base/back-header.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";

export interface ProgressFrameProps {
  /** Where the way back goes: Training, or the client's name for a coach. */
  back: string;
  onBack: () => void;
  /** The switch between the parts (Segments). */
  tabs: ReactNode;
}

export function ProgressFrame({
  back,
  onBack,
  tabs,
  children,
}: ProgressFrameProps & { children: ReactNode }) {
  return (
    <Screen>
      <BackHeader back={back} onBack={onBack} title={t("gym.training.progress")} />
      {tabs}
      {children}
    </Screen>
  );
}

/** Still being read, or it could not be. */
export function NotYet({ error }: { error: unknown }) {
  return error ? (
    <Text tone="danger" accessibilityRole="alert">
      {t("gym.results.notLoaded")}
    </Text>
  ) : (
    <Text tone="muted" accessibilityRole="progressbar">
      {t("gym.results.loading")}
    </Text>
  );
}

/** A day near today, as a row says it: "Mon 1 Feb"; one of another year with its year. */
export const dayWords = (date: string, today: string) =>
  formatDay(date, { weekday: "short", year: date.slice(0, 4) !== today.slice(0, 4) });

/** Why a press did not save: the host's own words, or that it was not reached. */
export function whyNot(error: unknown): string {
  const words = (error as { message?: string } | null)?.message;
  return outOfReach(error) || !words ? t("gym.results.notSaved") : words;
}
