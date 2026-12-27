// What each part of Progress sits in (stage 172): the way back, the title, and the switch between
// lifts, tests, body scans and goals. Written by hand from the shared phone parts and the drawing
// (.kim/mockups/gym/tests-scans-goals, "See your progress"; ADR 1770). It holds no state.
import { t } from "@composable-os/pack-programs/messages";
import type { ReactNode } from "react";
import { BackHeader } from "../native-base/back-header.tsx";
import { PageSkeleton, type SkeletonShape } from "../native-base/page-skeleton.tsx";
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

/** Still being read (`label` says what, for a screen reader), or it could not be. */
export function NotYet({
  error,
  label,
  shape = "cards",
}: {
  error: unknown;
  label: string;
  shape?: SkeletonShape;
}) {
  return error ? (
    <Text tone="danger" accessibilityRole="alert">
      {t("gym.results.notLoaded")}
    </Text>
  ) : (
    <PageSkeleton shape={shape} label={label} />
  );
}
