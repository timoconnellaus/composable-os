# ADR 2372: A doctor's letter is a private file of the check it was sent for

Status: accepted, 2026-12-25 (stage 177). Builds on
[ADR 2100](2100-members-files-are-their-own-store.md); builds step 6 of stage 56 for letters.

## Decision

1. **`me.health.send` attaches a private file** the person has just added, as a photo or a PDF, or keeps
   their own words. A file attached to nothing else, theirs, and of the person asked about.
2. **Three may open it:** the account that sent it while it still acts for that person, the person
   themselves once grown up, and staff with `agreements:health`. A child's account may not.
3. **Every opening is recorded, and so is a try.** `photo.open` leaves out a file its caller may not
   see and says nothing about it; for a letter it also writes the try to the audit log.
   "Who opened this" lists staff only: the person or their parent opening their own letter is not on it.
4. **Once sent it stays.** Staff may have decided by it.
5. **The page for the doctor** (`/api/v1/health/letter-form/<check>.pdf`) has the name, what the letter
   should say and boxes to fill in. It never says what was answered.
6. **At most ten** are sent between one thing staff say and the next.
