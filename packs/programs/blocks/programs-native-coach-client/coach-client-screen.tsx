// The coach's view of one client, for the staff app (stage 41): their sessions, newest first;
// pressing one opens it to log on their behalf (`onOpen`, to the session screen with `personId`).
// Logging for a client is the host's; the row records the coach. Above them, the client's progress
// (stage 172): their lifts, tests, body scans and goals (`onProgress`, to the progress screen with
// `personId`).

import { formatDay, type ProgramsHooks } from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { List } from "../native-base/list.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { Row } from "../native-base/row.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";

export function CoachClientScreen({
  programs,
  personId,
  name,
  onOpen,
  onProgress,
}: {
  programs: Pick<ProgramsHooks, "useClientSessions">;
  personId: string;
  name: string;
  /** Opens a session to log on it; one of the client's own (`own`) opens in their history, to read. */
  onOpen: (sessionId: string, own: boolean) => void;
  /** Opens their progress (`ProgressScreen`); no row without it. */
  onProgress?: (() => void) | undefined;
}) {
  const sessions = programs.useClientSessions(personId);
  return (
    <Screen title={name}>
      {onProgress ? (
        <List>
          <Row title={t("gym.training.progress")} onPress={onProgress} />
        </List>
      ) : null}
      {sessions.isPending ? <PageSkeleton shape="list" label="sessions" /> : null}
      {sessions.error ? (
        <Text tone="danger" accessibilityRole="alert">
          We could not load their sessions. Check the connection and try again.
        </Text>
      ) : null}
      {sessions.data ? (
        <List empty="No sessions yet.">
          {sessions.data.items.map((s) => {
            // A client's own workout: theirs to change, their coach's to read.
            const own = s.values.source === "own";
            const name = String(s.values.name ?? "");
            return (
              <Row
                key={s.id}
                title={`${formatDay(String(s.values.date ?? ""))} · ${own ? t("gym.own.ownWorkoutOf", { name }) : name}`}
                detail={String(s.values.state ?? "")}
                onPress={() => onOpen(s.id, own)}
              />
            );
          })}
        </List>
      ) : null}
    </Screen>
  );
}
