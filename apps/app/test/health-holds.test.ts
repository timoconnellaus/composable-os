// The words and the form of a health check (stage 177, ADRs 2371 and 2372): what its page, Today and
// the person's page say, and what "Can they train?" sends the host.
import { describe, expect, it } from "vitest";
import { heldWords, waitingWords } from "#/components/health/health-waiting";
import { checkWords } from "#/components/health/person-health";
import { decisionOf, titleOf, whereWords } from "#/routes/_app/health.$id";

const check = { id: "hck_1", rev: 3 };
const draft = { can: "yes", until: null, coachLine: "", ask: "", wants: "letter" } as const;

describe("can they train?", () => {
  it("says what is missing before it asks the host", () => {
    expect(decisionOf(check, { ...draft, can: "" })).toEqual({ problem: "can" });
    expect(decisionOf(check, { ...draft, until: "" })).toEqual({ problem: "until" });
    expect(decisionOf(check, { ...draft, can: "no", ask: "  " })).toEqual({ problem: "ask" });
  });

  it("is OK, OK with limits once there is a line for coaches, or ask for more", () => {
    expect(decisionOf(check, { ...draft, until: "2027-12-25" })).toEqual({
      input: { ...check, what: "ok", goodUntil: "2027-12-25" },
    });
    expect(decisionOf(check, { ...draft, coachLine: " No jumping " })).toEqual({
      input: { ...check, what: "limits", goodUntil: null, coachLine: "No jumping" },
    });
    expect(decisionOf(check, { ...draft, can: "no", ask: "Which knee?", wants: "words" })).toEqual({
      input: { ...check, what: "more", ask: "Which knee?", wants: "words" },
    });
  });
});

describe("what staff are told", () => {
  it("names what there is to read, and never what it says", () => {
    const item = { name: "Sam Okafor", held: true, everything: true };
    expect(waitingWords({ ...item, what: "letter" })).toBe("Sam Okafor sent a doctor's letter");
    expect(waitingWords({ ...item, what: "words" })).toBe("Sam Okafor told you how they are");
    expect(waitingWords({ ...item, what: "answers" })).toBe(
      "Sam Okafor said yes on a health question",
    );
    expect(heldWords(item)).toBe("Can't book until you've read it");
    expect(heldWords({ ...item, everything: false })).toBe(
      "Can't book some things until you've read it",
    );
    expect(heldWords({ ...item, held: false })).toBe("They can train meanwhile");
  });

  it("titles the page by the newest thing sent, else the form, else that they were hurt", () => {
    const sent = { id: "hst_1", sentAt: "2026-12-25T00:00:00.000Z" };
    const none = { sent: [], form: null, source: "hurt" as const };
    expect(
      titleOf(
        { ...none, sent: [{ ...sent, fileId: "mfl_1", type: "application/pdf", words: null }] },
        "Sam",
      ),
    ).toBe("Sam's letter");
    expect(
      titleOf({ ...none, sent: [{ ...sent, fileId: null, type: null, words: "Better" }] }, "Sam"),
    ).toBe("How Sam is now");
    expect(titleOf(none, "Sam")).toBe("Sam was hurt here");
  });

  it("says what it stops, and that a first payment waits", () => {
    const held = { held: true, everything: true, only: [], paymentWaits: true };
    expect(whereWords(held)).toBe(
      "They can't book or come in yet. Their first payment starts when they can train.",
    );
    expect(
      whereWords({
        ...held,
        everything: false,
        only: [{ object: "bookings.classtype", id: "a", title: "Boxing" }],
        paymentWaits: false,
      }),
    ).toBe("They can't book Boxing yet.");
  });

  it("says on the person's page where each one is up to", () => {
    const one = {
      id: "hck_1",
      what: "letter",
      since: null,
      held: true,
      until: null,
      wants: "letter",
      goodUntil: null,
      coachLine: null,
    } as unknown as Parameters<typeof checkWords>[0];
    expect(checkWords(one, "Australia/Sydney")).toBe("Waiting for their doctor's letter");
    expect(checkWords({ ...one, since: "2026-12-25T00:00:00.000Z" }, undefined)).toBe(
      "A doctor's letter to read",
    );
    expect(checkWords({ ...one, held: false, wants: null }, undefined)).toBe("OK to train");
  });
});
