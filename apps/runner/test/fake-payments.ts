// The fake payment provider's books, as a test reaches them (stage 73 step 4): what the payments
// Worker's `FakePaymentsControl` binding gave, now the ledger of the fake resource bound in the
// test file's own schema (the payments module's `fakePaymentsLedger`). Each call finds the bound
// resource then, so a test may take it before it binds one.

import { env } from "@composable-os/db/testing/env";
import type { FakeLedger } from "../../../packages/gatekeeper-payments/src/fake.ts";
import { fakePaymentsLedger } from "../src/connections/modules/payments.ts";

export function fakePayments(db = (env as unknown as Env).DB): FakeLedger {
  return new Proxy({} as FakeLedger, {
    get(_target, method) {
      if (typeof method !== "string" || method === "then") return undefined;
      return async (...args: unknown[]) => {
        const ledger = (await fakePaymentsLedger(db)) as unknown as Record<
          string,
          (...a: unknown[]) => Promise<unknown>
        >;
        return ledger[method]?.(...args);
      };
    },
  });
}
