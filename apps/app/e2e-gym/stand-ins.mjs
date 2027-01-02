// Loaded into the gym's host before it starts (server.mjs): answers for the two services on the
// internet the days would need, so they run with no account and no network. The mail service
// (Amazon SES) takes each email and keeps it in COS_GYM_MAIL, a line each, for a test to read; the
// "are you a person" check (Turnstile) says yes, as its own public test keys do.
import { appendFileSync } from "node:fs";

const mail = process.env.COS_GYM_MAIL;
if (!mail) throw new Error("COS_GYM_MAIL says where the gym's email is kept");

const real = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const request = input instanceof Request ? input : null;
  const url = new URL(request?.url ?? String(input));
  if (url.hostname === "challenges.cloudflare.com") {
    return Response.json({
      success: true,
      "error-codes": [],
      challenge_ts: new Date().toISOString(),
      hostname: "example.com",
      metadata: { interactive: false },
    });
  }
  if (/^email\.[a-z0-9-]+\.amazonaws\.com$/.test(url.hostname)) {
    const body = new Response(init?.body ?? request?.body);
    const { Destination, Content } = JSON.parse(await body.text());
    const MessageId = crypto.randomUUID();
    appendFileSync(
      mail,
      `${JSON.stringify({
        id: MessageId,
        to: Destination.ToAddresses,
        subject: Content.Simple.Subject.Data,
        text: Content.Simple.Body.Text?.Data ?? "",
      })}\n`,
    );
    return Response.json({ MessageId });
  }
  return real(input, init);
};
