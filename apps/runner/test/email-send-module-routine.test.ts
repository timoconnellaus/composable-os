// Routine mail (ADR 0590): a send gets the routine kind only when the host's own queue says it is
// routine mail decided routine, and only when the message has routine shape. Anything else is an
// ordinary send, which the host holds for a person.

import { beforeEach, describe, expect, it } from "vitest";
import { isRoutineShaped } from "../../../packages/gatekeeper-email-send/src/routine.ts";
import type { EmailSendReceipt } from "../../../packages/gatekeeper-email-send/src/types.ts";
import { env, resetFakes, sentEmails, submissions } from "./email-send-module.ts";

const SENDER_URL = "email-send://sender/crm%40example.com";
const SITE = "https://gym.example";

let seq = 0;
async function host(
  options: { hostRoutine?: { siteOrigin: string | null; replyTo?: string | null } } = {},
) {
  seq += 1;
  const stub = env.TEST_HOST.getByName(`routine-${seq}-${crypto.randomUUID()}`);
  await stub.open(SENDER_URL, options);
  return stub;
}
type Host = Awaited<ReturnType<typeof host>>;
const send = async (h: Host, message: unknown) =>
  (await h.call("send", [message])) as EmailSendReceipt;
const kindOf = () => submissions[0]?.[1].actionKind?.tag;

const routine = {
  to: ["member@members.test"],
  subject: "Booked: Strength",
  text: `You are booked into Strength on Monday 7 December at 06:00.\n\nYou can see your bookings when you sign in: ${SITE}/bookings.`,
  relatedRecords: ["rec_1"],
  calendar: {
    uid: "rec_1",
    start: "2026-12-07T06:00:00.000Z",
    end: "2026-12-07T07:00:00.000Z",
    title: "Strength",
    url: `${SITE}/bookings`,
  },
};

beforeEach(resetFakes);

describe("the routine kind", () => {
  it("is given only by the host's routine queue, and is not auto-approvable", async () => {
    const h = await host({ hostRoutine: { siteOrigin: SITE } });
    await send(h, routine);
    expect(kindOf()).toBe("email.routine");
    expect(submissions[0]?.[1].autoApprovable).toBe(false);
    expect(sentEmails).toEqual([]);
  });

  it("every other queue sending the same message gets the ordinary kind", async () => {
    const h = await host();
    await send(h, routine);
    expect(kindOf()).toBe("email.send");
  });

  it("a message not of routine shape from the routine queue is ordinary", async () => {
    const variants = [
      { ...routine, to: ["a@members.test", "b@members.test"] },
      { ...routine, cc: ["c@members.test"] },
      { ...routine, bcc: ["c@members.test"] },
      { ...routine, replyTo: "phish@evil.test" },
      { ...routine, html: "<p>Click</p>" },
      { ...routine, text: `${routine.text}\nhttps://evil.test/login` },
      { ...routine, text: `${routine.text}\nhttp://gym.example/bookings` },
      { ...routine, text: `${routine.text}\nwww.evil.test` },
      { ...routine, text: `${routine.text}\nhttps://gym.example.evil.test/` },
      { ...routine, subject: "Click https://evil.test" },
      { ...routine, calendar: { ...routine.calendar, url: "https://evil.test/" } },
      { ...routine, calendar: { ...routine.calendar, description: "Anything at all" } },
    ];
    for (const message of variants) {
      await resetFakes();
      const h = await host({ hostRoutine: { siteOrigin: SITE } });
      await send(h, message);
      expect(kindOf(), JSON.stringify(message)).not.toBe("email.routine");
    }
  });

  it("with no site configured, a message with any link is ordinary; without links it is routine", async () => {
    expect(isRoutineShaped(routine, null)).toBe(false);
    expect(
      isRoutineShaped(
        { to: ["m@members.test"], subject: "Reminder: Strength", text: "A reminder." },
        null,
      ),
    ).toBe(true);
  });

  it("applies like any send: the host decides, the gatekeeper delivers once", async () => {
    const h = await host({ hostRoutine: { siteOrigin: SITE } });
    const receipt = await send(h, { ...routine, idempotencyKey: "routine:rml_1" });
    await h.apply(receipt.id);
    expect(sentEmails.map((e) => e.to)).toEqual([["member@members.test"]]);
    // The same key again (a retried step): the first send's receipt, nothing queued.
    expect(await send(h, { ...routine, idempotencyKey: "routine:rml_1" })).toEqual({
      status: "sent",
      id: receipt.id,
    });
    expect(submissions).toHaveLength(1);
  });
});

// Stage 66 step 9: the business's own reply address, a human admin's setting the host's routine
// queue names, is the one Reply-To a routine email keeps its kind with. A Reply-To from anywhere
// else (the message's author, a queue that names none) makes it an ordinary send, held for a
// person, exactly as before.
describe("a Reply-To on routine mail", () => {
  const REPLY = "hello@gym.example";

  it("the business's own reply address, as the host's queue names it, keeps the routine kind", async () => {
    for (const replyTo of [REPLY, "Hello@Gym.Example"]) {
      await resetFakes();
      const h = await host({ hostRoutine: { siteOrigin: SITE, replyTo: REPLY } });
      const receipt = await send(h, { ...routine, replyTo });
      expect(kindOf(), replyTo).toBe("email.routine");
      await h.apply(receipt.id);
      expect(sentEmails[0]?.replyTo, replyTo).toBe(replyTo);
    }
  });

  it("any other Reply-To, or one the queue does not name, is an ordinary send", async () => {
    const cases: [{ siteOrigin: string | null; replyTo?: string | null }, string][] = [
      [{ siteOrigin: SITE, replyTo: REPLY }, "phish@evil.test"],
      [{ siteOrigin: SITE, replyTo: REPLY }, `${REPLY}.evil.test`],
      [{ siteOrigin: SITE, replyTo: null }, REPLY],
      [{ siteOrigin: SITE }, REPLY],
    ];
    for (const [hostRoutine, replyTo] of cases) {
      await resetFakes();
      const h = await host({ hostRoutine });
      await send(h, { ...routine, replyTo });
      expect(kindOf(), `${JSON.stringify(hostRoutine)} ${replyTo}`).toBe("email.send");
    }
  });

  it("a sign-in code with a Reply-To is never the sign-in kind", async () => {
    const h = await host({ hostSignIn: true } as never);
    await send(h, {
      to: ["owner@gym.example"],
      subject: "Your Gym sign-in code",
      text: "Your sign-in code for Gym is 123456.\n\nIt works once and expires in five minutes. If you did not ask for it, ignore this email.",
      replyTo: REPLY,
    });
    expect(kindOf()).not.toBe("email.signin");
  });
});

describe("the one-tap stop (ADR 0675)", () => {
  const link = `${SITE}/stop?t=AbCdEfGhIjKlMnOpQrStUvWxYz0123456789-_AbCd`;
  const stoppable = {
    ...routine,
    text: `${routine.text}\n\nTo stop getting these emails: ${link}`,
  };

  it("the host's routine mail sets List-Unsubscribe and List-Unsubscribe-Post to its stop link", async () => {
    const h = await host({ hostRoutine: { siteOrigin: SITE } });
    const receipt = await send(h, { ...stoppable, listUnsubscribe: link });
    expect(kindOf()).toBe("email.routine");
    await h.apply(receipt.id);
    expect(sentEmails[0]?.headers).toEqual({
      "List-Unsubscribe": `<${link}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    });
  });

  it("any other queue, or a link off the site's stop route, is refused", async () => {
    const cases: [
      { hostRoutine?: { siteOrigin: string | null; replyTo?: string | null } },
      string,
    ][] = [
      [{}, link],
      [{ hostRoutine: { siteOrigin: SITE } }, "https://evil.test/stop?t=x"],
      [{ hostRoutine: { siteOrigin: SITE } }, `${SITE}/login?t=x`],
      [{ hostRoutine: { siteOrigin: SITE } }, `${link}>, <mailto:x@evil.test`],
      [{ hostRoutine: { siteOrigin: null } }, link],
    ];
    for (const [options, value] of cases) {
      await resetFakes();
      const h = await host(options);
      await expect(send(h, { ...stoppable, listUnsubscribe: value })).rejects.toThrow(
        /listUnsubscribe is set only by the host's routine mail/,
      );
      expect(submissions).toEqual([]);
    }
  });

  it("from the routine queue, a message not of routine shape (an ordinary send) may not carry one", async () => {
    const h = await host({ hostRoutine: { siteOrigin: SITE } });
    await expect(
      send(h, {
        ...stoppable,
        text: `${stoppable.text}\nhttps://evil.test/`,
        listUnsubscribe: link,
      }),
    ).rejects.toThrow(/listUnsubscribe is set only by the host's routine mail/);
    expect(submissions).toEqual([]);
  });

  it("an email without one has no such header", async () => {
    const h = await host({ hostRoutine: { siteOrigin: SITE } });
    const receipt = await send(h, routine);
    await h.apply(receipt.id);
    expect(sentEmails[0]?.headers).toBeUndefined();
  });
});
