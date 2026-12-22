# @composable-os/gatekeeper-accounting

The accounting contract (stage 61, [ADR 0880](../../docs/adr/0880-the-accounting-contract.md)):
what every accounting gatekeeper serves, whatever system keeps the books. A library, not a
gatekeeper of its own: the connections process serves it
(`apps/runner/src/connections/modules/accounting.ts`,
[ADR 1660](../../docs/adr/1660-the-accounting-contract-on-the-connections-process.md)).

| File | What |
| --- | --- |
| `src/types.d.ts` | `AccountingSession` and its inputs, served to agents as the resource's types |
| `src/validate.ts` | The hand-written input checks (ADR 0114) and the contract's limits |
| `src/refusal.ts` | `refuse(code, …)` and `refusalCode(message)`: why a write was refused, nothing written |
| `src/apply.ts` | `applyWrite`: the books' currency and lock date first, a reference never written twice, a void only of the host's own document |
| `src/describe.ts` | What a person reads before a write goes |
| `src/kinds.ts` | The session's methods and its action kinds (`accounting.contact`, `accounting.post` auto-approvable; `accounting.void` never) |
| `src/system.ts` | `AccountingSystem`, what a gatekeeper implements to talk to its books |
| `src/fake.ts` | `FakeBooks`: invented books in one plain state, with failures a test can ask for |
| `src/conformance.ts` | The suite every implementation passes |
| `src/direct.ts` | The session's rules with no host around them, to run the suite against a system object |

## A new accounting system

1. Implement `AccountingSystem` against the system's API: store the host's `reference` where
   `findByReference` finds it again; throw `refuse(code, …)` when nothing was written and
   `ActionOutcomeUnknownError` when it may have been.
2. Make its gatekeeper with `accountingGatekeeper({ vendor, title, system, resources, … })` in the
   connections process, add it to `GATEKEEPERS`, and give it a catalogue entry with
   `implements: "accounting"`. Its credentials are sealed by the process, set by a person.
3. Pass the conformance suite: in tests against a stand-in of the system's API, and by hand against
   a test organisation with a person's account (`runConformance(target, { run })`; it writes real
   entries there, so never against a business's books). Record the run in the system's README.

## The fake books

Vendor `accounting-fake`, offered only where the fake provider is (`INTEGRATIONS_FAKE_PROVIDER`,
development and tests, never a host of many clients). Enable **Fake books (development)** in
Settings → Integrations, connect it for the organisation and bind `accounting-fake://books/<name>`:
each name is its own set of invented books, kept in the client's own schema. Nothing leaves the
machine and no account with an accounting system is involved.

In tests, run the suite in memory (`directSession(new FakeBooks())`), or reach the bound books'
controls with `fakeBooksControl(db, name)`: reset them, lock them, make the next write fail, take
them down (`setUnavailable`), make their reference search lag (`setLookupLag`), make the next write
hang (`hangNext`), count how many times a reference was written, add the bookkeeper's own payments
and invoices.

The contract promises read after write: once a write is applied, `findByReference` finds it on the
next call (ADR 0880, as amended 2026-11-26; checked by the conformance suite). The gatekeeper keeps
each applied write's books ref for the host (`appliedRef`). A gatekeeper's refusal words never
carry a request's or response's headers, body or credentials.
