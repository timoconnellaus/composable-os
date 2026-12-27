// The fake push provider, for development and tests (ADR 2080): it sends nothing anywhere. Its
// ledger keeps what each phone "showed" in the process's memory, which tests read as a member's
// lock screen. It is refused off localhost without PUSH_FAKE_SECRET and by `cos deploy` in a live
// environment, and is never on a host of many clients.
import type { PhoneAlert, PushProvider, Sent } from "./provider.js";
import type { PushOutcome } from "./types.js";

/** The ledger keeps this many alerts. */
const SHOWN_LIMIT = 500;

export class FakePushLedger {
  readonly #shown: (PhoneAlert & { at: string })[] = [];
  readonly #answers = new Map<string, Exclude<PushOutcome, "sent">>();

  take(alert: PhoneAlert): Sent {
    const answer = this.#answers.get(alert.token);
    if (answer) return { outcome: answer, why: `the fake provider answered ${answer}` };
    this.#shown.push({ ...alert, at: new Date().toISOString() });
    if (this.#shown.length > SHOWN_LIMIT) this.#shown.shift();
    return { outcome: "sent" };
  }

  /** What the phones showed, oldest first. */
  shown(): (PhoneAlert & { at: string })[] {
    return this.#shown.map((s) => ({ ...s }));
  }

  /** Makes a phone answer something other than `sent` (null: back to normal). */
  answer(token: string, outcome: Exclude<PushOutcome, "sent"> | null): void {
    if (outcome) this.#answers.set(token, outcome);
    else this.#answers.delete(token);
  }

  clear(): void {
    this.#shown.length = 0;
    this.#answers.clear();
  }
}

/** The fake's phones in this process: development and tests only. */
const ledger = new FakePushLedger();

export function fakePushLedger(): FakePushLedger {
  return ledger;
}

export function fakePushProvider(): PushProvider {
  return { name: "fake", send: async (alert) => ledger.take(alert) };
}
