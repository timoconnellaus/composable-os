# ADR 0834: Record files: the private store, typing, metadata removal, limits and the serve check

Status: accepted, 2026-11-26 (stage 56, build step 3). Builds on
[ADR 0830](0830-note-levels-kept-out-of-every-bulk-path.md) (levels and the note scope),
[ADR 0832](0832-the-notes-permissions.md) (who changes a note, no AI with any grant),
[ADR 0833](0833-note-kinds-and-templates.md) (a kind's `files_allowed`),
[ADR 0444](0444-media-the-editor-and-the-content-pack.md) and
[ADR 0475](0475-video-and-file-media-in-stream.md) (media typing, R2) and
[ADR 0320](0320-erase-reaches-every-store.md) (the blob deletion queue). Stage 56's spec, decision 5.
Shared with Forms (stage 29) and Jobs (stage 39), which keep their files here.

## Context
Staff keep photos and documents about clients: a progress photo, an injury photo, a doctor's
clearance, before and after photos of a customer's home. Some sit on notes only a client's coaches
or the people named one by one may read. A phone's photo carries where it was taken. Every file
must be treated as hostile (it may be an HTML page called `photo.jpg`, or an SVG with a script) and
every read as sensitive. The media library is the wrong place: every staff account lists it, its
hash lookup tells anyone whether a file is held, and it serves outsiders whatever published content
shows.

## Decision
- **`core_record_file`** (migration 1233): a note's id (null while the upload waits for its note),
  its R2 key `files/<id>` (its own prefix in the deployment's bucket, `BLOBS`, never the library's
  `media/`), the uploaded name, the type, the stored size, width and height, a SHA-256 for
  integrity only (nothing looks a file up by it; nothing is deduplicated), who uploaded it, when,
  and when it was attached. No view, no search entry, no embedding, nothing in `query.sql`. No new
  binding and no new R2 bucket: the prefix is in the bucket the host already binds.
- **A file's readers are exactly its note's, at every moment.** `file.serve` reads the note through
  the seam (`loadActivity`: its level and the caller's rights now, a private activity's owner, the
  Trash) on every request, and answers the one not-found for anything else: no file, a file waiting
  for its note (its uploader included), a note the caller may not read, a note in the Trash, a
  customer, the public, no session. Nothing is cached between calls. A serve of a file on a
  `coaches` or `sensitive` note is an audit row naming the file and the note, never its name.
- **Staff only, a person only, not on MCP.** Every `file.*` operation has the default `staff`
  audience, `actors: ["human"]` and `mcp: { expose: false }`. No pack role reaches one (step 4
  opens exactly the coach's). An AI actor reads the names, types and sizes of files on `staff`
  notes it reads (the activity's `files`), never a file's bytes, and never anything of a level 2
  or 3 note; it does not upload, attach, delete or change a kind's `filesAllowed`.
- **Types from the bytes, then the whole file.** `sniffRecordFile` (`packages/sdk/src/media.ts`,
  beside the library's rule, so a client tool checks the same one): JPEG, PNG, WebP or PDF, by the
  first bytes, whatever the name or the declared type. No GIF, AVIF, SVG, HTML, HEIC, office
  document, video or empty file. The host then reads the whole file as what it starts as: a JPEG's
  segments, a PNG's chunks, a WebP's RIFF chunks, a PDF's header and `%%EOF`; a file that is not
  well formed is refused.
- **Metadata removed before the original is stored**, a byte-level rewrite with no re-encoding
  (`records/files.ts`): a JPEG keeps JFIF, its frame, tables and scans, an ICC profile and Adobe's
  colour flag, and its EXIF orientation alone in an EXIF segment of one tag (so a phone's photo
  still stands up); everything else goes (EXIF with location, camera and times, XMP, comments,
  other APPn segments, anything after the image ends). A PNG keeps its image, palette,
  transparency, colour and animation chunks and loses `tEXt`, `zTXt`, `iTXt`, `eXIf`, `tIME` and
  every other. A WebP keeps its image, alpha, animation and ICC chunks and loses `EXIF` and `XMP`
  (their flags cleared). **PDFs are stored as sent**, as the spec says: rewriting a PDF safely
  needs a full parser, and a PDF is only ever served as a download.
- **Limits, held by the host before and after the bytes arrive.** A picture at most 10 MB, a PDF at
  most 20 MB (the route reads no more than 20 MB whatever the header says), at most 20 files a
  note, at most 20 uploads waiting for their note per account, and a storage cap (a setting,
  10 GB by default, changed by a human admin with `file.storage.setCap`; `file.storage.get` gives
  the total to human admins, in Settings → Notes). Before the body is read the route asks
  `file.checkUpload` with the size it was told (the note, the room, the cap); `file.upload` checks
  everything again on the stored bytes, and the batch holds the note's room, the waiting count and
  the cap at commit (`core_record_file_guard`), so two uploads at once cannot pass a limit. When an
  upload takes the files past nine tenths of the cap, admins get a notice once a day naming no file
  and no client.
- **A file is not readable until its row commits, and no object is left that no row names.** The
  bytes go to R2 after the commit (`afterCommit`); a batch that fails stores nothing. A store that
  fails after the commit deletes the row it named. An upload waits, unattached and unserved, until
  its uploader saves the note it goes with (`activity.log`'s `files`, within the day, onto a kind
  that takes files); the daily purge deletes one no note took (`purgeRecordFiles`, 100 a round,
  five rounds a day). A note with files needs no body.
- **Attached, a file stays with its note** (a trigger refuses moving it). Its note's author, or
  someone allowed to manage notes (with `notes:sensitive` for a sensitive one), adds one
  (`file.upload` with `note`) or deletes one at once (`file.delete`, not to the Trash).
- **Deleting.** Every delete of a row queues its R2 object (`core_blob_deletion`, by trigger),
  drained after the commit and by the 10-minute cron. Nothing in migration 1233 names
  `core_activity`: migration 1430 remakes that table on a fresh database, where a foreign key would
  cascade its drop into this one and a trigger or view naming it would break the remake. So the
  paths that hard-delete notes delete their files in the same batch: the Trash purge (a purged
  note's files, only if the note was in fact deleted) and erase (below). A test holds every path
  that hard-deletes activities to it.
- **Erase, until stage 56 step 7.** `person.erase` deletes the files of every note it deletes and,
  for a Person, of every note linked to them that it keeps (scrubbed, linked to others): a photo
  cannot be scrubbed of whom it shows. Rows go in the erase's batch, R2 objects through the blob
  deletion path. Nothing of an erased Person's files is left readable. Step 7 keeps an evidence
  kind's notes and files detached instead, and adds the erase preview's counts.
- **Merge** needs nothing: files hang on notes, and a merge moves the notes' links.
- **Serving so nothing runs.** `Content-Type` from the stored type; `X-Content-Type-Options:
  nosniff`; `Content-Security-Policy: default-src 'none'; sandbox`; `Cache-Control: private,
  no-store`; `Cross-Origin-Resource-Policy: same-origin`; `Referrer-Policy: no-referrer`; pictures
  `inline` and PDFs only `attachment`, under a name cleaned of paths and quotes and ending in the
  real type's extension (`x.html` saves as `x.html.pdf`). `/api/files/<id>` for the admin and
  `/api/v1/files/<id>` for a staff phone; neither works without a session, and the client-app
  binding mounts neither.
- **The audit log holds a file's id, type and size**, never its name or bytes (`auditRedact:
  ["name"]`; the changes are `restricted`, so no automation event and no AI's audit list has them).

## Consequences
- Staff can attach photos and PDFs once an admin allows files on a kind (only From the client does
  by default). The composer's file picker, the timeline's thumbnails, the staff app's upload queue
  and a customer's upload (step 6) are later work; until they are built, files are reached through
  the operations and the route.
- A crafted PDF can still be opened on a staff computer once downloaded; malware scanning is
  deferred (the spec's risks).
- The 10 GB cap is checked against the sum of the stored sizes (one index read per upload).
- A file name is text an uploader typed: shown to the note's readers, and to an AI on `staff`
  notes, never in the audit log, a notice or an error.

## Amended 2026-12-16 (stage 105): a record file may belong to a record

A review comment keeps the picture taken when it was made (Feedback, ADR 1332). The picture is a
record file, so a record file may now belong to an extension's record, not only to a note. The
owner's decision: the file belongs to its record (the comment), and on a test environment only an
agent may read a review picture.

- **A field of type `file`** on a pack's own object holds the file's id (`packages/sdk`, ADR 0023).
  Migration 1910 adds `object_type`, `record_id` and `field` to `core_record_file`: a file belongs
  to a note, to a record, or (waiting, `attached_at` null) to neither, never to both, and one file
  per record and field. Attached to a record it stays with it; only a renamed object or field
  (the reconciler's renames) changes those columns.
- **Attaching** is a write that sets the field, in the record's own batch: the caller's own upload,
  waiting (within the day, on nothing yet). Only a person attaches: a staff person's own write, or
  the object's own extension's tool that a person called (`calledBy`) and that does not stand as an
  AI's (ADR 0590). Anything else, an upload already attached, another person's or one that does not
  exist, is refused the same way (`file_not_found`); an AI actor's write is `file_person`. A new
  value deletes the old file in the same batch; clearing the field deletes it.
- **Readers are exactly the record's, now.** `file.serve` reads the record through the visibility
  seam as the caller on every request, and the field must still hold the file. A record in the
  Trash is not found, as for a note; restored, it is served again.
- **Deleting with the record.** The erase deletes the files of every record it deletes and of every
  record it keeps that pointed at the subject (a picture cannot be scrubbed of whom it shows). A
  dropped object or file field deletes its files with its data. Extension records are not purged
  from the Trash, so no other path hard-deletes them. `file.delete` never takes a record's file.
  The daily purge takes only waiting files (`attached_at IS NULL`); the per-person waiting count,
  the size limits and the storage cap are unchanged.
- **An agent's read, on a test environment only.** A file field may declare
  `agentReads: "testEnvironment"`. `file.read` (actors `assistant` and `mcp` only, `records:read`,
  every call audited with ids only) answers the bytes of a JPEG, PNG or WebP in such a field, on a
  record the caller may read now. On a live host it is refused (`forbidden`, rule
  `test_environment_only`) before anything is read; a note's file, a PDF, a field without
  `agentReads` or a record the caller may not read is not found. No pack role reaches it. No other
  AI read of a file's bytes exists.

## Amended 2026-12-23 (stage 104): a pack role may upload, for its pack's tools to attach

A tradie takes photos on a visit from the phone (Jobs, `jobs.photo`). A tradie holds a pack role
(`jobs.crew`), which reached nothing of files, so the picture could not leave the phone.

- **A role may declare `uploads: true`** (`RoleSpec`, the manifest). Its holder then reaches
  `file.checkUpload` and `file.upload`, for a waiting file of their own and never one onto a note
  (an upload that names a note is refused: a note is not the role's). The contract refuses
  `uploads` on a role of an extension with no file field, since nothing could take the file. Both
  operations pass a role's limits (`mine`, `looksAfter`): a waiting file is on no record yet.
- **Only a tool attaches it.** The role writes no records itself, so the waiting file reaches a
  record only through a tool of its own extension that its holder may call, under that tool's own
  checks (Jobs' `addPhoto`: a visit the caller has a place on). Attaching is unchanged: the
  caller's own waiting upload, by a person.
- **Nothing else of files.** No `file.serve`, `file.delete` or `file.read` for the role. What its
  holder uploaded they cannot read back through the host: a pack role's reach runs forward from
  the record that names its holder, and a photo points at its visit, not the other way. Jobs
  answers when a photo was taken and by whom (`myJob`), never the picture; the office, with
  `records:read`, is served every picture as before. A tradie's phone shows the pictures it took
  while the visit is open, from the phone's own copy.
- **Taking one back.** A tool empties the file field, which deletes the picture in the same write;
  the record stays, marked removed (a tool under a role's limit deletes no record).
- **The phone sends the file** with the typed client's `createFileUpload` (`POST /api/files` with
  the staff session's token), then calls the tool with the file's id and a key made once.

Left for later: a tradie seeing a workmate's or an earlier day's pictures on the phone, which needs
the role to be served a file of a record its tools vouch for.

## Amended 2026-12-25: the word is `carers`

The level this ADR calls `coaches` is stored, sent and answered as `carers`
([ADR 1940](1940-the-platforms-stored-words-name-no-industry.md)). The rule is the same.

## Amended 2026-12-25 (stage 186, ADR 2460): a certificate's file

A record file may belong to a certificate a member of staff holds (object type `staffCertificate`), which
is no record. Its holder and whoever rosters are served it, a holder with a fixed role included; nobody
else is, whatever they may read. See [ADR 2460](2460-certificates-staff-hold-and-work-that-needs-them.md).

## Amended 2026-12-25 (stage 150): a member's files, beside these

A member now adds pictures and private files from their own app
([ADR 2100](2100-members-files-are-their-own-store.md)). They are another store,
`core_member_file`, with its own rules, and what this ADR says of record files is unchanged: only
staff upload one, and a customer is served none.

- **The `file` field type is shared.** With `members: "shared"` or `"private"` it holds a member's
  file (`mfl_…`), never a record file, and a field without `members` never holds a member's file.
- **The storage cap counts both.** `file.storage.get` answers the total of the two, and an upload to
  either is refused when the total would pass the cap.
- **A member's picture is made again from its pixels**
  ([ADR 2101](2101-a-members-picture-is-made-again-from-its-pixels.md)); a record file's metadata is
  still removed by rewriting its bytes, as above.
