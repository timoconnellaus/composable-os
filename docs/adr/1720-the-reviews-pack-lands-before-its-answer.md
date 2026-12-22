# ADR 1720: The Reviews pack lands before its answer, with consent as the review's state

Status: proposed, 2026-12-22 (stage 54, build step 4, first part). Builds on ADRs
[0810](0810-publishable-with-an-author.md), [0811](0811-restricted-fields.md),
[0812](0812-an-automation-that-runs-only-with-another-pack.md) and
[0720](0720-the-intake-door-one-public-write.md).

## Context

Stage 54's step 4 is the Reviews pack. Its spec says a review comes in through stage 29's door
(`intake.submit`) as a declared intake: a pack's object with a fixed set of fields and no form
record, reached by a personal link. Stage 29 built the door and personal links for a published
form and its submissions only (`intake` has the roles form, submission and destination; a
form-link slot names a form object). The stage status read step 4 as unblocked because stage 29's
steps 2 and 5 are built, but the part of them Reviews needs is not.

The spec also gives a review both a `consent` field and the states `private` and `consented`,
"chosen by the host from `consent`". Step 1 (ADR 0810) built consent as the state the author moves.

## Decision

1. **The pack lands now without its answer.** `packs/reviews` declares both objects, their rules,
   the settings, the staff and read tools, the automations and the lists. It does not declare
   `intake`, the tools `answer` and `page`, or any routine mail. No tool of the pack writes a
   review, and a signed-in customer's `my.create` is not used as a second way in: the spec's one
   door stays the only way a review is made.
2. **Nobody is offered it yet.** It is in `HOSTED_PACKS_LEFT_OUT` and in no product, until an ask
   can be answered.
3. **Consent is the review's state.** There is no `consent` field. `private` and `consented` are
   moved by the author only, as ADR 0810's own fixture does, so the field and the state can never
   disagree. `consentWording` and `consentAt` stay, read-only, for the door to set.
4. **Staff withdraw through a person's tool.** `withdrawFor` is `humanOnly` and keeps the reason
   on the review.
5. **An ask records when it was made** (`askedAt`), which the cool-down reads. `sentAt` stays for
   the email.

## Consequences

- The door needs a fourth kind of intake before step 4 can finish: a declared object with fixed
  fields, its abuse checks, a personal link about a record with no form, and the routine mail slot
  for it. That is a change to the public's one write and needs its own review (ADR 0402).
- `reviews.ask` asks `agreement.person` whether a Person is a child. It answers more than that
  (their documents and acceptances). A narrower host read would be better.
- Notices go to the admins, not to everyone holding a permission.
- The SDK's field type now names `restricted`, which the manifest already took (ADR 0811).

## Rejected

- **Answering through `my.create` for signed-in members now.** It would be a second door with its
  own rules (the ask marked answered, the consent words) kept in a tool.
- **Building the declared intake in this step.** It changes the public's write and was not this
  step's to design in an evening.
