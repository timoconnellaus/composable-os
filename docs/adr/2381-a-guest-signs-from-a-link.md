# ADR 2381: A guest signs from a link

Status: accepted, 2026-12-26 (stage 178). Builds on ADRs
[0402](0402-staff-and-customers.md) and
[2232](2232-a-parent-or-guardian-signs-before-a-child-joins.md).

## Context

A guest, or somebody who comes to watch, has no account. Today they sign at the desk or on paper.

## Decision

1. **Staff send a link to one person** (`agreement.link.send`): 256 random bits, kept as a SHA-256,
   good for two weeks, one open at a time, three a day for each person. It opens one page, which shows the
   person's first name, the business and what is due for them, and nothing else about them.
2. **What is signed from it is theirs** (`by: self`, `channel: link`), and names the link
   (`link_id`). The database refuses such an acceptance unless that link was signed in the same
   batch for the same person.
3. **Never for a child.** A child's parent signs, from the family link of ADR 2232, which stays off
   until a lawyer has read it. A person who becomes a child after the link was sent is refused.
4. **A wrong id, a wrong token and an old link are one answer.**
5. **It says whether they are a guest or only watching**, which is what `core_agreement_rule` asks by.

## Consequences

A link proves only that whoever signed could read that address. The person's page and the PDF say
"from an emailed link", as they do for a parent's.

**Amended 2026-12-27** (stage 183): a guest a friend booked a place for has a link of their own (ADR 2433).
It opens this page too, and `operations/link-signing.ts` asks for and saves what is signed from either.

**Amended 2026-12-28** (stage 181): a friend a member brings signs on the page for their visit
([ADR 2412](2412-a-guest-has-a-page-of-their-own-for-one-visit.md)), through the same code.
