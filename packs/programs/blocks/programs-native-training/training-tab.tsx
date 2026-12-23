// The Training tab of a gym's phone app (agreed mock-up:
// .kim/mockups/gym/members-app-two-themes/the-members-app.html): today's session first, and the
// session, the member's history and their progress opened from it, each over the whole phone.
// Android's back goes one screen back: from an exercise to its session, and from the session, the
// history or the progress to today's. A rest under way is kept with the session and is still there
// when it is opened again; a timed set is stopped, as its button does.
//
// The app gives what only a phone has: `DemoVideo` plays an exercise's video in place (for
// example expo-video), `onRestDone` and `onHoldDone` buzz (for example expo-haptics).
import { type ComponentProps, useState } from "react";
import { useBack } from "../native-base/use-back.ts";
import { useWholeScreen } from "../native-base/whole-screen.ts";
import { HistoryScreen } from "../programs-native-history/history-screen.tsx";
import { ProgressScreen } from "../programs-native-progress/progress-screen.tsx";
import { SessionScreen } from "../programs-native-session/session-screen.tsx";
import { TodayScreen } from "../programs-native-today/today-screen.tsx";

type SessionProps = ComponentProps<typeof SessionScreen>;

/** The hooks the member's training screens use (`createProgramsHooks` has them all). */
export type TrainingHooks = ComponentProps<typeof TodayScreen>["programs"] &
  SessionProps["programs"] &
  ComponentProps<typeof HistoryScreen>["programs"] &
  ComponentProps<typeof ProgressScreen>["programs"];

type At =
  | { on: "today" }
  | { on: "session"; sessionId: string }
  | { on: "history" }
  | { on: "progress" };

export function TrainingTab({
  programs,
  ...device
}: { programs: TrainingHooks } & Pick<
  SessionProps,
  "DemoVideo" | "onRestDone" | "onHoldDone" | "defaultRest"
>) {
  const [at, setAt] = useState<At>({ on: "today" });
  const toToday = () => setAt({ on: "today" });
  useBack(at.on === "today" ? null : toToday);
  useWholeScreen(at.on !== "today");
  switch (at.on) {
    case "session":
      return (
        <SessionScreen programs={programs} sessionId={at.sessionId} onBack={toToday} {...device} />
      );
    case "history":
      return <HistoryScreen programs={programs} onBack={toToday} />;
    case "progress":
      return <ProgressScreen programs={programs} onBack={toToday} />;
    default:
      return (
        <TodayScreen
          programs={programs}
          onOpen={(session) => setAt({ on: "session", sessionId: session.id })}
          onHistory={() => setAt({ on: "history" })}
          onProgress={() => setAt({ on: "progress" })}
        />
      );
  }
}
