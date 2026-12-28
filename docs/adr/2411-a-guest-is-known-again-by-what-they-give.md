# ADR 2411: A guest is known again by what they give

Status: accepted (owner, 2026-12-25, with the gym app plan; stage 181). Builds on ADR
[2303](2303-once-each-is-by-person.md).

## Context

"Three times a year" means nothing if a new email address makes a new person. And a member typing a friend's
details must not learn who the gym has on file.

## Decision

1. **The same person** is the same email address, the same mobile, or the same name and date of birth. It is
   the rule a free trial and a free first class (ADR [2470](2470-a-free-first-one-booked-by-the-host.md)) have, in one place: `customers/same-person.ts`. Two people with one mobile and
   different birthdays are two people.
2. **What was typed is kept on the visit, hashed.** An address a stranger typed is not written on anyone's
   record as a fact, and the same details still count next time.
3. **It is asked twice**: when they are booked, and again when they fill in their own page, which is often the
   first time that the gym has their email or birthday.
4. **A member is never told whose record they matched.** Where the friend is on hold or too young by the gym's
   records, a member who has not brought them before reads "can't be booked as a guest. Ask us." Staff read why.
5. **An address on file sends the link there and nowhere else.** A mobile alone makes a new person, because
   the link goes to the member, who has not shown that they are that friend.
6. **They keep their history.** Whoever joins later is the same person, with their visits and what they
   signed. News and offers are sent only to those who said yes on their page.

## Consequences

- A friend who gives a new address, a new mobile and a wrong birthday is a new person. Staff can merge the two,
  and the visits are then counted together.
- Two friends with the same name and birthday are counted as one. Staff can let the second in with a reason.
