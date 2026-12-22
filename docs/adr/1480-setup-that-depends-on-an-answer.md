# ADR 1480: Setup that depends on an answer

Status: proposed, 2026-12-22 (stage 128, [spec](../stages/128-setup-that-depends-on-an-answer.md)).
Not agreed: the decisions below are the spec's proposals from the owner's request of that day
(piece 9, design only) and wait for his answers to the spec's questions. Would amend ADRs
[1160](1160-a-product-holds-its-whole-composition.md) (what setup holds) and
[1161](1161-product-setup-as-built.md) (the ledger and when an entry runs), and add a step to the
wizard of [0167](0167-first-run-setup-wizard.md).

## Context

A product's setup (ADR 1160) is one list, run once per business by the host with no person
present. Every business on a product starts the same. A trades business's starting records
depend on which trades it does, whether it works for agencies and where it keeps stock. A product
can today give every business all of it, or none.

The run already has an entry that waits for a fact: one whose pack the client lacks is `skipped`
with a reason and runs when the pack arrives (ADR 1161, note of 2026-12-03).

## Decision

1. **A product may ask setup questions.** They are data in `products/<id>/setup.ts`, named on
   `Product` as `questions`: a key kept for ever, a kind (`yesNo`, `one`, `many`), option keys and
   an optional default. A question holds no words; its wording is the product's messages.
2. **A question picks from options.** No typed text, number or date. A value a business types
   belongs on a record it can edit, and an entry that differs per business cannot be compared
   with what the product shipped (ADR 1161 decision 3).
3. **An entry or a question may carry one `when`:** `{ question, is }`. No `and`, `or` or `not`.
   Finer branching is a follow-up question, so every branch is one a person saw and answered.
4. **A conditional entry waits as a pack-missing one does:** `skipped`, with the reason
   `unanswered: <question>` or `answer: <question>`. No new ledger state.
5. **Answers are rows of the product's ledger** (`core_product_setup`, kind `answer`, key
   `$answer:<question>`), each made at the product's first run on the client with the business's
   state then (`new` or `running`), later holding the value, who gave it and when.
6. **An answer runs the existing run.** `productSetup.answer` saves answers and calls
   `runProductSetup`: the same operations, as the system user, audited as `product-setup` with
   the entry's key and the admin who answered. A question that reached the business new starts
   every matching entry; one that reached it running starts only `upgrade` entries.
7. **An entry runs once, and an answer never removes.** A changed answer runs entries that now
   match and were skipped. What an earlier answer made is `kept`.
8. **A human admin answers,** in a product step of the wizard or in Settings. Not the assistant
   and not MCP. The answer grants nothing: every entry it can start passed the release's check.
9. **The check holds it together:** a `when` names an earlier question and one of its options; a
   `$ref` to a conditional entry carries the same `when`; question keys and released options are
   kept in `released.json`; a released entry's `when` does not change (a new key instead); the
   dry run covers no answers and each option once.

## Considered and rejected

- **Answers in `core_setup`.** That row is the wizard's own progress, one per client and not per
  product. The run reads the ledger, which is exported and imported with the client.
- **An expression language for conditions.** It would be a second place for rules that a reviewer
  must read and a test must cover in combination. Follow-up questions give the same reach with
  every branch visible to the person answering.
- **Values from answers** (`{ $answer: key }` inside an entry). The untouched rule compares a
  business's copy with the product's; a per-business value breaks it.
- **Removing what a changed answer no longer asks for.** Setup only makes and sets things
  (`setupRefusal`), and a set-up record may be in use an hour after it was made.
- **Questions that switch packs or parts.** Which packs and parts a business has is its product's
  and a release's, checked and installed before anyone signs in (ADR 1160 decision 5).
- **One product per answer** (a plumbing product, an electrical product). It multiplies products
  for differences that are a handful of records.
- **Asking nothing and letting the business delete.** A new business sees other trades' words on
  its first day.

## Consequences

- A product's setup has branches, so its check and its scenarios grow with each question. The
  check warns past five.
- The wizard gains a step that only some products have.
- `core_product_setup.kind` allows one more value (a migration).
- New words: **setup question** and **setup answer**, added to `CONTEXT.md` when this is agreed.
