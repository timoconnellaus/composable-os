# ADR 2301: Proof is checked by a person and has a last day

Status: accepted, 2026-12-25 (stage 170).

## Context

A student price needs someone to look at a card. Left to a tag, nobody knows who looked, or when it
ran out.

## Decision

1. **The kinds are the business's own list** (`core_proof_kind`): a name, what to show, and how long a yes
   lasts: so many months (12 to start), or until a day of the year. A kind is stopped, never deleted.
2. **A person asks, a person on the staff answers.** `me.proof.send` puts it in "Cards to check". Yes sets a
   last day; no has words the person reads. Staff can also say "They showed me a card" at the desk
   (`proof.give`). One waiting and one good for each kind; a new yes replaces the old one.
3. **`proof:check` is a new permission.** Admins hold it and grant it. It is for a person only: no AI, MCP
   client or automation reads or answers a proof.
4. **The price is theirs from the yes, not before.** Nothing is bought while a card waits.
5. **They are told four weeks before the last day** with what their price becomes, and again when the
   price changes (ADR 2302). A child's parents are told.
6. **Ending one early** (they left the company) has the same effect as its day passing.
7. **A picture of a card is private and deleted with the answer.** It is a private file of the person's
   (ADR 2100), sent with `me.proof.send` from the phone app. Who sent it, a parent for their child, and
   staff who hold `proof:check` can open it, and nobody else. A yes, a no, a card shown at the desk
   instead, a merge that drops the asking and an erase each delete it.

## Consequences

- A photo is never needed: the person can ask and show the card at the desk. The website offers only
  that, since members' files are sent from the phone app (stage 150).
- Merging two people keeps the good proof with the later day. Erasing someone removes theirs.
