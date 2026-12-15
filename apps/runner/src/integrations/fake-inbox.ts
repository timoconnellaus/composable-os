// The fake provider's shared-inbox seed (stage 36), a development and e2e route of the runner's
// (`/gatekeeper/fake/inbox`). The fake provider itself is a module of the connections process
// (`connections/modules/fake.ts`, stage 73); the Workers fake went with the integration host in
// stage 73 step 9.
import { messageStatements, newConversationStatement } from "@composable-os/core";

/**
 * Development and e2e only (cos-runner routes it only while the fake provider is on): an email to
 * the shared inbox, written by the host's own writers as the inbound email hook (stage 36 step 2)
 * will write one. POST { personId } or { sender } (an unknown address), with subject and text
 * (the snippet), and optionally full (the whole body, kept in blob storage as synced mail is, for
 * "Show full email"). A new open conversation each time; returns its id. No authentication: it
 * runs only while INTEGRATIONS_FAKE_PROVIDER is "true" (ADR 0749).
 */
export async function seedInboxMessage(env: Env, request: Request): Promise<Response> {
  const body = (await request.json()) as {
    personId?: string;
    sender?: string;
    subject?: string;
    text?: string;
    full?: string;
  };
  if (!body.personId && !body.sender) {
    return Response.json({ error: "personId or sender" }, { status: 400 });
  }
  const db = env.DB;
  const now = new Date().toISOString();
  const subject = body.subject ?? "A question";
  const created = await newConversationStatement(db.query, {
    channel: "email",
    personId: body.personId ?? null,
    senderAddress: body.personId ? null : (body.sender ?? null),
    inboxAddress: "inbox@example.invalid",
    subject,
    now,
  });
  await db.batch([created.statement]);
  const externalKey = `email:<${crypto.randomUUID()}@fake.invalid>`;
  // Where synced mail keeps a full body (sync/ingest.ts, bodyKeyFor).
  const bodyRef = body.full ? `email-bodies/${encodeURIComponent(externalKey)}` : null;
  if (bodyRef) await env.BLOBS.put(bodyRef, body.full as string);
  const message = await messageStatements(db.query, {
    conversation: {
      id: created.id,
      version: 0,
      person_id: body.personId ?? null,
      assignee_id: null,
      status: "open",
    },
    type: "email",
    direction: "inbound",
    subject,
    body: body.text ?? "",
    externalKey,
    bodyRef,
    now,
  });
  await db.batch(message.statements);
  return Response.json({ conversationId: created.id });
}
