// The minute cron and the kill switch (ADR 0164 amendment): while it is engaged, by an admin or
// by the self-updater for the length of an update, a tick runs no step: integration events are not consumed and notifications are not delivered. The work
// waits and the first tick after release does it.

import { AUTOMATION_SETTINGS, automationControlFor } from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { describe, expect, it } from "vitest";
import { minuteTick } from "../src/runner.ts";
import { rawSql } from "./database.ts";
import { db, unique } from "./helpers.ts";

async function setKillSwitch(on: boolean): Promise<void> {
  const value = JSON.stringify(on);
  const now = new Date().toISOString();
  await db.query
    .insertInto("core_settings")
    .values({ key: AUTOMATION_SETTINGS.killSwitch, value, updated_at: now, updated_by: null })
    .onConflict((oc) => oc.column("key").doUpdateSet({ value, updated_at: now }))
    .execute();
}

async function seedWork(at: Date): Promise<{ eventId: string }> {
  const past = new Date(at.getTime() - 5 * 60_000).toISOString();
  const eventId = unique("iev");
  await rawSql.run(
    "INSERT INTO core_integration_event (id, source, connection_id, type, payload, occurred_at, created_at) VALUES (?, 'webhook', NULL, 'invoice.paid', '{}', ?, ?)",
    eventId,
    past,
    past,
  );
  return { eventId };
}

async function state(ids: { eventId: string }) {
  const event = await rawSql.first<{ consumed_at: string | null }>(
    "SELECT consumed_at FROM core_integration_event WHERE id = ?",
    ids.eventId,
  );
  return { eventConsumed: event?.consumed_at != null };
}

describe("the minute cron and the kill switch", () => {
  it("does nothing while the switch is engaged and catches up after release", async () => {
    const at = new Date();
    const ids = await seedWork(at);
    await setKillSwitch(true);

    const paused = await minuteTick(env, at);
    expect(paused).toEqual({
      paused: true,
      schedules: null,
      integrationEvents: null,
      notifications: null,
      duplicates: null,
      lends: null,
      orders: null,
      payouts: null,
      publishing: null,
      reindex: null,
      recurring: null,
      keeps: null,
      waitlist: null,
      repeats: null,
      timedMoves: null,
      misses: null,
      acknowledgements: null,
      agreements: null,
      agreementCopies: null,
      agreementAsks: null,
      waiverMail: null,
      guests: null,
      guestMail: null,
      rewards: null,
      rewardMail: null,
      personStopMail: null,
      offerMail: null,
      owing: null,
      subscriptionMail: null,
      quotes: null,
      customerSignup: null,
      deferredRuns: null,
      doors: null,
      routineMessages: null,
      familyMail: null,
      warningMail: null,
      followUps: null,
      healthForms: null,
      healthMail: null,
      campaigns: null,
      accounting: null,
      notices: null,
    });
    expect(await state(ids)).toEqual({ eventConsumed: false });

    await setKillSwitch(false);
    const resumed = await minuteTick(env, at);
    expect(resumed.paused).toBe(false);
    expect(resumed.integrationEvents).toMatchObject({ consumed: 1 });
    expect(resumed.notifications).not.toBeNull();
    // The duplicate scan carries on its first job (the name-key backfill) one call per tick.
    expect(resumed.duplicates).toMatchObject({ mode: "continue" });
    // Agreements (ADR 0640): scheduled versions take effect; nothing is scheduled here.
    expect(resumed.agreements).toEqual({ documents: 0 });
    // Agreements' copies (ADR 0645): none waits here.
    expect(resumed.agreementCopies).toMatchObject({ sent: 0, failed: 0 });
    // Asks of a parent or guardian (ADR 1900): none waits here.
    expect(resumed.agreementAsks).toMatchObject({ sent: 0, failed: 0 });

    expect(await state(ids)).toEqual({ eventConsumed: true });
  });

  it("the self-updater's pause stops the tick too", async () => {
    const at = new Date();
    const ids = await seedWork(at);
    const control = automationControlFor(db.query);
    await control.pause();
    try {
      expect((await minuteTick(env, at)).paused).toBe(true);
      expect(await state(ids)).toEqual({ eventConsumed: false });
    } finally {
      await control.resume();
    }
    expect((await minuteTick(env, at)).paused).toBe(false);
    expect(await state(ids)).toEqual({ eventConsumed: true });
  });
});
