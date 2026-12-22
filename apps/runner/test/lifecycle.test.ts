// Lifecycle through the real runtime: its one automation (events → consumer → Workflow → executor)
// dates a stage change by the organisation's day. The automation reads the zone with
// `settings.get`, so this also proves the pack's grant lets it.

import { type ActingUser, installShippedExtensions } from "@composable-os/core";
import { dateIn } from "@composable-os/sdk";
import { beforeAll, describe, expect, it } from "vitest";
import { dispatch, runRow, runWorkflows, withEvents } from "./automation-fixture.ts";
import { call, createAdmin, db, host, unique } from "./helpers.ts";

const STAGE = "lifecycle.lifecycleStage";
const CHANGED = "lifecycle.lifecycleStageChangedAt";

let admin: ActingUser;

beforeAll(async () => {
  admin = await createAdmin();
  await installShippedExtensions({ db, host });
  await call(admin, "extension.install", { id: "lifecycle", shipped: true });
});

describe("lifecycle: Stage changed on", () => {
  it("is the organisation's day, not UTC's", async () => {
    // A zone whose date differs from UTC's right now, whatever the hour the test runs at.
    const zone = new Date().getUTCHours() >= 10 ? "Pacific/Kiritimati" : "Pacific/Pago_Pago";
    await call(admin, "settings.update", { timezone: zone });
    const person = await call<{ id: string }>(admin, "person.create", {
      displayName: unique("Staged"),
    });
    const before = new Date();
    const changed = await withEvents(admin, "record.update", {
      object: "person",
      id: person.id,
      values: { [STAGE]: "lead" },
    });
    const started = await runWorkflows(() => dispatch(changed.messages));
    expect(started.runIds).toHaveLength(1);
    expect((await runRow(started.runIds[0] as string)).status).toBe("completed");

    const after = await call<{ values: Record<string, unknown> }>(admin, "record.get", {
      object: "person",
      id: person.id,
    });
    // (Either side of a midnight the run may have crossed.)
    expect([dateIn(before, zone), dateIn(new Date(), zone)]).toContain(after.values[CHANGED]);
    expect(dateIn(before, zone)).not.toBe(before.toISOString().slice(0, 10));
  });
});
