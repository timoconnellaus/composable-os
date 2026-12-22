// Notification delivery end to end (stage 6 AC6, ADR 0172) through the connections process and the
// approval gate: email through our own email-send gatekeeper (with a fake SES), sends waiting in
// the approvals inbox until approved or until an admin enables auto-approval of the internal kind,
// and the minute cron's tick.

import { type ActingUser, invokeByName, notifyStatements } from "@composable-os/core";
import { jsonColumn } from "@composable-os/db";
import { env } from "@composable-os/db/testing/env";
import { host as activeHost } from "@composable-os/hosts/active";
import { beforeAll, describe, expect, it } from "vitest";
import { blobStore, integrationRuntime } from "../src/integrations/runtime.ts";
import { NOTIFICATION_ORIGIN, runNotificationCron } from "../src/notifications/deliver.ts";
import { setPreset } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import { createAdmin, createMember, db, host, unique } from "./helpers.ts";

const integrations = integrationRuntime(env);

function op<T>(user: ActingUser, name: string, input: unknown) {
  return invokeByName(name, input, {
    actor: "human",
    user,
    origin: { surface: "ui" },
    db,
    integrations,
    blobs: blobStore(env),
    extensionHost: host,
  }) as Promise<T>;
}

async function notify(userId: string, title: string, link: unknown = null) {
  const plan = await notifyStatements(
    db.query,
    {
      to: [{ userId }],
      type: "system.message",
      title,
      body: "From the delivery test",
      link: link as never,
      source: { actor: "human", userId },
    },
    new Date().toISOString(),
  );
  await db.batch(plan.statements);
  const row = await rawSql.first<{ id: string }>(
    "SELECT id FROM core_notifications WHERE title = ?",
    title,
  );
  return row?.id as string;
}

async function ledger(key: string) {
  return rawSql.first<{ status: string; detail: string | null }>(
    "SELECT status, detail FROM core_notification_delivery WHERE key = ?",
    key,
  );
}

/** One cron tick, past the 30 s lag. */
const tick = () => runNotificationCron(env, new Date(Date.now() + 31_000));

let admin: ActingUser;
let member: ActingUser;

beforeAll(async () => {
  admin = await createAdmin();
  member = await createMember();
  await setPreset("balanced");
  await op(admin, "integration.setVendor", { vendor: "email-send", enabled: true });
  await op(admin, "integration.setVendor", { vendor: "fake", enabled: true });
});

describe("email through the email-send gatekeeper", () => {
  it("waits for approval until the internal kind is auto-approved, then sends at once", async () => {
    const created = await op<{ connection: { id: string; status: string } }>(
      admin,
      "connection.create",
      { vendor: "email-send", scope: "org" },
    );
    expect(created.connection.status).toBe("active");
    await op(admin, "connection.bindResource", {
      id: created.connection.id,
      url: `email-send://sender/${encodeURIComponent("crm@example.com")}`,
    });
    await op(admin, "notification.updateDeliverySettings", { email: created.connection.id });
    await op(member, "notification.setPreferences", {
      channels: { "system.message": ["email"] },
    });

    // First send: email.internal is auto-approvable but not enabled, so it waits for review.
    const first = await notify(member.id, unique("First notice"));
    const report = await tick();
    expect(report.notifications).toEqual([{ key: `n:${first}:email`, status: "pending" }]);
    expect(await env.TEST_EMAIL_OUTBOX.list()).toEqual([]);
    const pending = await rawSql.first<{
      change_set_id: string;
      action_kind: string;
      actor: string;
      origin: string;
    }>(
      "SELECT change_set_id, action_kind, actor, origin FROM core_pending_action WHERE action_kind = 'email.internal'",
    );
    expect(pending).toMatchObject({ action_kind: "email.internal", actor: "automation" });
    expect(jsonColumn(pending?.origin ?? "{}")).toMatchObject(NOTIFICATION_ORIGIN);
    // No "Approvals waiting" notice for it: notification sends never notify (no loops).
    const notices = await rawSql.first<{ n: number }>(
      "SELECT count(*) AS n FROM core_notifications WHERE dedupe_key = ?",
      `approval:${pending?.change_set_id}`,
    );
    expect(notices?.n).toBe(0);

    // Approving it sends it.
    await op(admin, "approval.approve", { changeSetId: pending?.change_set_id });
    const afterApproval = await env.TEST_EMAIL_OUTBOX.list();
    expect(afterApproval).toHaveLength(1);
    expect(afterApproval[0]).toMatchObject({ from: "crm@example.com", to: [member.email] });

    // Admin enables auto-approval of the internal kind: the next notice goes out at once.
    await op(admin, "outbound.setAutoApprove", { tag: "email.internal", enabled: true });
    const personId = (await op<{ id: string }>(admin, "person.create", { givenName: "Ada" })).id;
    const second = await notify(member.id, unique("Second notice"), {
      kind: "record",
      object: "person",
      id: personId,
    });
    const next = await tick();
    expect(next.notifications).toEqual([{ key: `n:${second}:email`, status: "sent" }]);
    const sent = await env.TEST_EMAIL_OUTBOX.list();
    expect(sent).toHaveLength(2);
    expect(sent[1]?.subject).toMatch(new RegExp(`^\\[${activeHost.strings.name}\\] Second notice`));
    expect(sent[1]?.text).toContain(
      `Open in ${activeHost.strings.name}: http://crm.test/people/${personId}`,
    );
    // Exactly once across repeated ticks.
    await tick();
    await tick();
    expect(await env.TEST_EMAIL_OUTBOX.list()).toHaveLength(2);
    expect(await ledger(`n:${second}:email`)).toMatchObject({ status: "sent" });
  });
});

// Slack is not ported to the connections process (stage 73 decision 29): its tests went with the old
// host at step 9. Core's Slack channel and routes stay, dormant, with nothing to post through.
