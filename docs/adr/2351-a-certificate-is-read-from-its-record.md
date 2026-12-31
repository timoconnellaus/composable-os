# ADR 2351: A certificate is read from its record

Status: accepted (owner, 2026-12-25, with the gym app plan; stage 175 step 1).

## Context

Somebody who passes a level wants a certificate with their name on it. A PDF saved on the day would keep a
misspelt name, and would still open for a parent whose link to the child had ended.

## Decision

1. **An object declares `certificate`** (`packages/sdk/src/certificate.ts`): which of its fields say what was
   reached, the day and who gave it, in which states there is one, the words for each way it was reached,
   and the business's own switch. A standing in the Levels pack is one, where its set gives certificates.
2. **Nothing is stored.** `record.certificate` reads the record and the Person each time it is opened, so
   it has the name they have today, first and last.
3. **Whoever may read the record may open it**, by the visibility seam: its customer, a guardian while the
   link is live and the business shows them the record, and staff. Anybody else is told there is none, in
   the same words as for a record that does not exist.
4. **The host draws the page** as a PDF at `/api/v1/certificates/<object>/<id>.pdf`, with the business's
   logo when it is a PNG or a JPEG. The answer is never kept by a browser or a shared cache.
5. **The audit log keeps no name or logo**, only that one was opened.

## Considered

- **A saved file.** Rejected for the two reasons above.
- **A template each business designs.** Later, if one asks. The mark and the words are the business's own.

## Consequences

- An undone pass has no certificate, straight away. A copy somebody saved is theirs.
- A level "Learned elsewhere" has none: the business did not teach it.
- Letters the page's fonts lack are written without their accents. A name with letters they can't write
  at all (Chinese, Arabic, Greek) has no PDF, because it would be a row of question marks:
  `record.certificate` says so (`pdf: false`), the route refuses, and the screen offers no Save and says to
  print it or take a screenshot. A font that holds every script is several megabytes.
- A mark over a million pixels is left off: it is unpacked each time the page is opened.
- Another pack (a course finished, a licence renewed) gets certificates by declaring them.
