// The host's minute step for linked doors as the runner calls it (stage 190, ADR 2501). Apart from the
// operations it runs: they are what `invoke` is made of, and can't import it.
import { invoke } from "../invoke.ts";
import { SYSTEM_USER } from "../users.ts";
import { type DoorsDueDeps, doorsStep } from "./step.ts";

/** The minute cron's step for linked doors (door/step.ts), with its calls as the host. */
export function runDoorsDue(deps: DoorsDueDeps) {
  const ctx = {
    actor: "automation" as const,
    user: SYSTEM_USER,
    origin: { surface: "system" as const, automationId: "system.doors" },
    db: deps.db,
    ...(deps.floor ? { floor: deps.floor } : {}),
    ...(deps.clock ? { clock: deps.clock } : {}),
    ...(deps.events ? { events: deps.events } : {}),
  };
  return doorsStep(deps, {
    changes: (input) => invoke("door.list.changes", input, ctx),
    work: (input) => invoke("door.list.work", input, ctx),
    happened: (input) => invoke("door.events.take", input, ctx),
  });
}
