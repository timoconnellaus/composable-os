# ADR 1900: A child asks a parent to agree, and the parent's words name the child

Status: accepted, 2026-12-24 (built with stage 44's follow-ups, from the recordings the owner agreed
on 2026-12-22). Adds to [ADR 0642](0642-acceptances-a-record-nobody-changes-and-who-may-agree-for-whom.md) (who
agrees for whom) and [ADR 0645](0645-the-copy-and-the-signed-pdf-host-mail-and-a-second-attachment.md)
(the host's own mail), and amends [ADR 0643](0643-health-answers-read-by-a-person-with-the-permission-every-read-audited.md)
(who reads a child's answers).

## Context

A member under 18 who books a class is stopped by the waiver and the health questions, and cannot
agree to them. Until now the app told them a parent must, and left the rest to them. The agreed
recordings have a button that asks the parent, the parent agreeing on their own phone, and the
member told once they can book. They also found that a parent answering for a child was still asked
"Do you have an injury that is still healing?".

## Decision

1. **A child may ask; the host decides whom.** `me.agreements.ask` emails every parent or guardian
   linked to the child now with an address the host holds, and not under 18 themselves. No input names a person or an address,
   and the child is given names only. The operations are a customer's, about themselves, and are
   not on MCP or the assistant.
2. **Asking agrees to nothing and holds nothing.** The parent agrees through
   `me.agreements.accept` as before, which checks the family link in the commit that records it.
   The child books for themselves afterwards; the app says no place is held until they do.
3. **One open ask for each person** (`core_agreement_ask`), with the documents that stopped them
   and what they were on. It is done when none of those documents is due any more, however that
   came about: in the app, at the desk or on paper. The host looks right after each acceptance and
   every minute, and tells the child once: that they can book, or, when something else is due by
   then, what is still to be agreed to.
4. **Asked again after two hours, then once a day.** Something newly due, or somebody newly
   linked, is asked at once. A repeat before then sends nothing, also when it is not known whether
   the first email arrived; only one that certainly never went is sent again. An email staff still
   hold for approval is not joined by a second.
5. **Nobody linked: the business is asked** (`me.agreements.askGym`, once a day), as a notice to
   the staff who may link a parent or guardian.
6. **The emails are the host's own mail**, sent as an agreement's copy is: one key for each email,
   never tried again when it is not known whether it went. The one to a parent goes only while
   they are linked and the ask is open, checked in the statement that claims it. It names the
   documents, the child's first name and the class, never a question or an answer.
7. **A second wording for a parent.** A document's tick label and each health question may have
   words for a parent, with `{name}` where the child's first name goes ("Does {name} have an
   injury that is still healing?"). They are part of the published version and of its hash. Where
   a business has written none, whose question it is comes first: "About Mia: Do you have an
   injury that is still healing?". The host never rewrites a business's sentence. The PDF prints
   the words the parent was shown.
8. **What a parent answers for a child is that parent's**, and the staff's who read health forms.
   The child, and another parent, see that the questions were answered. This changes ADR 0643.

## Considered

- **A routine message ([ADR 0670](0670-routine-messages-text-and-push-on-the-routine-mail-path.md)).** Each is off until an
  admin turns it on, and has caps and quiet hours. A button that says "We asked Hannah" cannot
  depend on them.
- **Changing "you" to the child's name in the business's own question.** It breaks on ordinary
  sentences, and what a person agreed to must be words somebody wrote.
- **Letting the child type a parent's address.** Anyone could then agree for them.
- **Holding a place while the parent decides.** Not in what the owner agreed: one unanswered ask
  would keep a place from somebody who can come.

## Consequences

- The recordings show a notice on the parent's phone. The app has no push yet
  ([ADR 0670](0670-routine-messages-text-and-push-on-the-routine-mail-path.md), step 4), so the
  email carries it, and what is due is in the parent's Agreements.
- An email the provider already holds may keep the child's first name after an erase, as any sent
  email does.
- A question with no words for a parent reads a little stiffly until the business writes them.

## Amended 2026-12-25: the business is asked

Decision 5's `me.agreements.askGym` is `me.agreements.askBusiness`, and the ask is stored as made to the
`business` ([ADR 1940](1940-the-platforms-stored-words-name-no-industry.md)).
