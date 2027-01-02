# ADR 2490: A friend is tied to the first link they use

Status: accepted (owner, 2026-12-25, with the gym app plan; stage 189). Replaces the referral part of
[stage 34](../stages/34-offers.md) (step 9), which was not built. Builds on ADRs
[2303](2303-once-each-is-by-person.md) and [2411](2411-a-guest-is-known-again-by-what-they-give.md).

## Context

A gym gives money when a member's friend joins. The common ways it goes wrong: two members claim one friend;
somebody who left last month comes back "as a friend"; the link is used after joining; a reward is paid and the
friend leaves the next day.

## Decision

1. **One link for each member**, `/friend/<code>`. The code names nobody and says nothing by itself. The page
   shows the member's first name and what both get.
2. **A friend is tied to a member when they use the link**: they leave a first name and an email address (a
   mobile if they like), or press it signed in. The first link used wins while its time to join lasts.
3. **The page answers everyone the same**: "Check your email." It never says that an address is on file. The
   email says what is true, and only whoever reads that address gets it.
4. **They count once they hold a membership that counts**, first held after the link was used and within the
   days. They are matched by the email address, or by the mobile together with the first name.
5. **They are new** when nobody who could be them (`customers/same-person.ts`) held a membership in the two
   years before. A pass, a class or a guest's visit does not make them old.
6. **The reward waits** for the days or the payments, and always until cooling off is over. Then both are given
   in one batch. Leaving, or being paid back, before that ends it. One given stays, unless staff take it back.
7. **What was promised is kept with the referral**: a change to the settings is for the links used after it.
8. **The database allows one live or given referral for a person**, so joining again gives nothing.

## Consequences

- A friend who joins with another email and no matching mobile is not tied. Staff can merge the two records.
- The member reads a first name and a stage, never why a friend did not count beyond "wasn't new" or "used
  another link first".
