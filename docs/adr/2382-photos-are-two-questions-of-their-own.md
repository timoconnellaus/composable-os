# ADR 2382: Photos are two questions of their own

Status: accepted, 2026-12-26 (stage 178).

## Context

Gyms put a line about photos in the waiver. Then nobody can say no to it and still train, and a change of
mind has nowhere to go.

## Decision

1. **Two questions, never part of a document**: photos in the gym's app, and photos in ads and social
   media. Each is yes or no. Nothing is chosen for anyone, and no answer is treated as a no by staff.
2. **`core_photo_consent` only grows.** Each answer is a row with who gave it and when; the newest
   counts. The database refuses a change to one.
3. **The person answers for themselves, a parent for a child**, and a child with a sign-in of their own only
   reads it. Staff may write down an answer given to them; the row says so. A parent's yes stops
   counting when the child grows up, who is then asked for themselves; a parent's no stays until they answer.
4. **A no after a yes tells staff** to look for what shows them and take it down. The host cannot see who is in a
   picture, so it names the person and which of the two it is, and does not claim that anything was removed.
5. **The class list shows a crossed-out camera for a no**, read live for each request and never kept with a
   booking. The host gives a pack yes, no or not asked for the people on a list it declares, as it
   does for the health mark (ADR 0643).
6. **Using a photo for coaching, and recording a show, are other questions.** Neither answer here
   covers them, and the screen says so.

## Consequences

Turning the questions off hides them and keeps the answers. A person's answers go with them on
erase and follow them on a merge, where the newest answer still counts.
