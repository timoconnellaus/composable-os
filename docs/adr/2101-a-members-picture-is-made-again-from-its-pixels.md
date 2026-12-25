# ADR 2101: A member's picture is made again from its pixels

Status: accepted, 2026-12-25 (stage 150). Adds to [ADR 0834](0834-record-files.md), whose rewrite of
a staff picture's bytes is unchanged, and departs from
[ADR 0444](0444-media-the-editor-and-the-content-pack.md) for these files only.

## Context

A phone's photo says where it was taken, on which phone, and may hold a smaller copy of the picture
from before it was cropped. ADR 0834 removes what it knows from a JPEG, PNG or WebP and keeps the
rest. An iPhone sends HEIC, which most browsers cannot show and whose metadata sits in boxes that
rewriting would have to understand completely. A member's picture is seen by other members, so
"everything we know of is removed" is not enough. And a list of posts cannot send 4 MB pictures to a
phone.

## Decision

1. **The bytes that arrive are never stored.** A picture is decoded to pixels, turned the way it was
   held, put in plain sRGB, and written as two new JPEGs: at most 1600 and at most 400 wide. A
   profile picture is cut square. Every written JPEG is read once more by ADR 0834's rewriter, which
   keeps nothing but the picture.
2. **Checked before it is decoded.** The type is read from the bytes, never the name or what the
   phone says: JPEG, PNG, WebP or HEIC up to 15 MB. The size in pixels is read from the header and
   refused past 50 million for a JPEG and 25 million for the others, and past 16,000 on a side. A
   cut-off file is refused. SVG, HTML, an animated or layered file's extra pictures and everything
   else never reach the decoder.
3. **ImageMagick built to WebAssembly, in a thread of its own** (`packages/pictures`). It reads
   HEIC, needs nothing compiled for each platform, and a fault in a decoder stays inside the
   WebAssembly. The thread has no network, no files and nothing of any business's. One picture at a
   time, eight waiting, thirty seconds each; past that the person is asked to try again. Every
   client of the host shares that queue, so an account has one picture made at a time and at most
   60 tries a day, refused ones counted (`core_member_file_turn`, written outside the upload's own
   batch so that a refusal cannot undo the count); staff are held to one at a time. The thread
   ends when it has nothing to do, and its memory with it.
4. **The library stays a file of its own.** `magick.wasm` is shipped beside the thread's module with
   its licence and notices, never bundled in, because the HEIC parts in it are under the LGPL: a
   deployment may put its own build there (`UPSTREAMS.md`).
5. **A PDF is kept as sent**, for a private file only, up to 10 MB, checked whole, and served as a
   download that no page can run (ADR 0834's headers). What a PDF says about its author stays in it:
   the phone parts offer the camera first.

## Considered

- **sharp (libvips).** Faster. Its published builds read no HEIC, and a build that does is a native
  library in the host's own process, for each platform.
- **Rewriting HEIC's boxes.** Keeps the full picture, at the price of a parser that must never miss
  a box, and pictures most browsers cannot show.
- **Turning a picture to JPEG on the phone.** The host cannot trust what a phone says it did.
- **A resizing service.** ADR 0444 has none, and it would see members' private files.

## Consequences

- The full-size picture is gone: 1600 wide is what there is. That is enough for a phone's screen
  and not for a print.
- Transparency becomes white, and an animation its first picture.
- A picture takes the host about a second, and up to about 250 MB while it is made.
