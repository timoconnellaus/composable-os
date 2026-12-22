# ADR 1721: A declared intake goes through the door by a personal link

Status: proposed, 2026-12-22 (stage 54, build step 4). **Not for merging before a security review
and the owner's agreement: it opens a second write to the public (ADR 0402).** Builds on ADRs
[0720](0720-the-intake-door-one-public-write.md), 0723 (personal links),
[0810](0810-publishable-with-an-author.md) and
[1720](1720-the-reviews-pack-lands-before-its-answer.md).

## Context

Stage 29 built the door for a published form and its submissions. Stage 54 needs it for a review:
a record with a fixed set of fields, sent by one invited Person, with no form record. Stage 29's
spec names this a declared intake and left it unbuilt. The personal link table already allows it:
`core_intake_link.form_id` may be empty, and its unique index and triggers read it with
`coalesce(form_id, '')`. No migration is needed.

## Decision

1. **A fourth intake role, `declared`.** `intake: { role: "declared", person, fields, about,
   answered, open }` on a shipped pack's object that declares a `customer` on `person`. `fields`
   is what the person may send. `about` is a read-only relation to another of the pack's objects
   (the ask). `answered` is a state of that object which only the host moves it to, from each
   state in `open`. The contract refuses anything else.
2. **Its own operation, `intake.answer`.** Tool-only, host-internal, open to customers and the
   public, never staff, limited per link in the group `intake.submit` shares. It takes the object,
   the values, a link (`link` token or a signed-in customer's `linkId`) and the honeypot.
3. **Only a personal link opens it.** The link is to the object with no form, about one record of
   the asked object. There is no open page and no Turnstile: the host sent the link to one Person.
   A guessed, used, expired or wrong link, a link to a form, a link about another object's record
   and a link whose asked record can no longer be answered all get the one refusal a form's link
   gets.
4. **One batch.** The asked record moves to `answered` (its states decide whether it still may),
   the record is created as the host's own change for the link's Person, and the link is used up.
   Of two answers at once the database keeps one (migration 1010's trigger).
5. **Only the declared fields.** A key that is not in `fields` is refused by its name. The Person,
   the asked record and the state are never the caller's to send. Each value is checked as any
   write is.
6. **A cap.** At most 200 answers an hour for one declared object across a deployment
   (`DECLARED_HOURLY_CAP`), counted in the write.

## Consequences

Built on `cloud/reviews-answer`: the contract role and its checks (`packages/sdk/src/intake.ts`),
`packages/core/src/intake/answer.ts`, `intake.answer`, `ensureLink` taking no form, and
`packages/core/test/intake-answer.test.ts` (11 tests in real Postgres).

Not built, and each needs a decision before Reviews can use the door:

- **Consent at the answer.** By a link there is no signed-in author to move the review to
  `consented`. The door needs a declared way to start the record in a state from one sent value
  (a tick), with the consent wording and time set by the host.
- **Restricted fields.** Private feedback is written through the customer's seam today (ADR 0811).
  Whether the door may write a restricted value, and how, is not decided or tested.
- **Making the link.** Routine mail's form-link slot names a form object. It needs a form of the
  slot for a declared object, so the ask's email can carry the link. Nothing makes such a link yet
  but the tests.
- **Reading before answering.** `reviews.page` (what the page shows for a live link, naming no
  Person) and the `form_to_fill` attention item for a signed-in member.
- **Withdrawing by link**, which is a second public write of its own.
- **The cap is per object and tells nobody.** Forms' hourly cap counts submissions only and tells
  the admins once. The two should be one count, with one notice. It is also one number for a
  whole deployment, counted over every record made in the object in the last hour: a busy
  business reaches it for everybody at once. A known limit.
- **Limits on text** (length, links) that forms get from the question schema.
- **A child's link.** A form's link for a child goes to the guardian. Reviews never asks a child,
  but the door does not check it.
- **Erase and merge** of a record made this way are untested.

## Rejected

- **A hidden form record per pack.** The answers would be checked against a document a person
  could publish again as something else.
- **`my.create` behind a link.** The link's holder has no account, and the seam's rule that the
  public change nothing would gain a second exception with no abuse checks.
