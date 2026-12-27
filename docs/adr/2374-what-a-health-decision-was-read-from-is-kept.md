# ADR 2374: What a health decision was read from is kept after an erase, until its date

Status: accepted, 2026-12-25 (stage 177). Amends
[ADR 0646](0646-erase-merge-and-retention-for-agreements.md), under which every health answer went at
once.

## Context

A business that let somebody train on a letter, and is asked about it later, needs the letter. A
person who asks to be erased needs to know what stays.

## Decision

1. **A check is kept without its person:** the answers it was read from, the letters, the decisions.
   Every other health answer goes at once, as before.
2. **Until a date worked out when they are erased:** 7 years, and for a child until they are 25 when
   that is later. With no date of birth, a child's is counted from the erase. Both are settings, and a
   setting changed later does not move a date already given.
3. **The database refuses to delete one before its date.** The daily purge deletes all of it together,
   the stored bytes included.
4. **The erase says it first:** what is kept and until when, before it is confirmed.

## Consequences

- How long is a lawyer's to say (issue #1155). The numbers here are starting points.
- What is kept has no name and is on no screen: it is found by the file's or the acceptance's own id.
