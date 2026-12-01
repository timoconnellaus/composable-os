// Live topics from cos-runner (stage 83 step 1, ADRs 1030 and 1031). The live room is cos-app's
// and cos-runner cannot bind back to cos-app (a binding cycle the deploy refuses), so a commit
// here reaches it one of two ways:
// - a tool's run collects its calls' topics and returns them with its answer (executor/host.ts),
//   and the Worker that called the tool announces them with its own call: the coach's change,
//   at once;
// - any other commit made here (an automation's step, a Code Mode script) sends one message on
//   cos-routine-delivery, the queue cos-app already consumes from cos-runner, after the answer
//   and never failing the write.
import { waitUntil } from "cloudflare:workers";
import type { CommitEvent, RoutineDeliveryMessage } from "@composable-os/core";

interface LiveQueueEnv {
  ROUTINE_DELIVERY?: Queue<RoutineDeliveryMessage>;
}

/** `{ onCommitted }` sending a commit's live topics to cos-app, or nothing without the queue. */
export function liveQueueHook(env: LiveQueueEnv): {
  onCommitted?: (event: CommitEvent) => void;
} {
  const queue = env.ROUTINE_DELIVERY;
  if (!queue) return {};
  return {
    onCommitted: (event) => {
      if (!event.topics.length) return;
      const sent = queue
        .send({ v: 1, kind: "live", topics: event.topics })
        .catch((error: unknown) => console.error("live topics could not be queued", error));
      try {
        waitUntil(sent);
      } catch {
        // Outside a request: the promise still runs.
      }
    },
  };
}
