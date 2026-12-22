# ADR 1670: Pictures in the PDF writer, and the job report as a renderer

Status: proposed, 2026-12-22. Not agreed by the owner. Built with stage 104's piece S10 (the job
report as a renderer).
Builds on [ADR 0645](0645-the-copy-and-the-signed-pdf-host-mail-and-a-second-attachment.md) (the
PDF writer and its rules) and
[ADR 0737](0737-the-shared-pdf-writer-the-invoice-attachment-and-host-mail-purpose-invoices.md)
(the shared core and a renderer per document).

## Context

A business that does work at somebody's place sends a job report when the work is done: where
the job was, the visits, what was found and done, photos, the materials, what it recommends and
who signed the work off. Stage 104 says the report is a renderer in `packages/pdf`, not a PDF
made inside the Jobs pack, so that any product can send one.

The writer could not draw a picture. ADR 0645 made every byte of a file either the writer's own
or a hex string of text, which is why nothing given to it can become PDF structure. A photo is
bytes the writer did not make.

## Decision

1. **The job report is a renderer, `jobReportPdf`, that takes facts and reads nothing.** Its
   input is plain data: the business, blocks of details (a heading and lines), visits, paragraphs,
   photos with captions, materials with quantities, the cost as a sentence, and a sign-off. It
   knows no Jobs table, no trade and no product. A pack builds the values from its own records.
2. **Its words can be changed.** The renderer's own headings ("Job report", "What we found and
   did", "Materials used" and the rest) are defaults in `JOB_REPORT_WORDS`. A caller replaces any
   of them, so a product's words (ADR 0980 decision 5) reach the report. Dates, times and money
   arrive as text the caller wrote with the display helpers; the report does no sums.
3. **A part with nothing in it is left out**, heading and all. One visit sits with the details
   at the top, as the drawn report has it; more than one get a table.
4. **The writer holds JPEG pictures, and only JPEG.** A PDF reader decodes a JPEG itself, so the
   writer stays without dependencies and without compression. `readJpeg` reads the file's own
   headers for its size, grey or colour, and the camera's orientation, and those are what the PDF
   says about the picture. A caller cannot state them. Not a JPEG, cut short, four colours, or
   not 8 bits: refused with a sentence. A PNG or WebP record file must be made a JPEG by the
   caller; the host has no picture converter today, so that is a gap for whoever wires the
   report to record files.
5. **A picture cannot become PDF structure either.** Its bytes are a stream with its exact
   length. If the bytes hold `endstream` or `endobj`, which a reader repairing a file looks for,
   the picture is written in hex instead. A photo is drawn whole and unstretched, turned the way
   its orientation says, since record files keep a JPEG's orientation and nothing else of its
   EXIF.
6. **Limits, refused rather than cut:** 60 photos, 24 MB of photos together, 500 visits, 1,000
   materials, and the writer's 400 pages. The photos' bytes go into the file as given, so the
   caller sends photos at the size it wants printed.
7. **A file with no picture is byte for byte what it was.** The agreement's golden file and the
   invoice tests did not change.

## Consequences

- The signature drawing moved from the agreement renderer to `signature.ts`, and the page footer
  of `document.ts` is exported, so the report reuses both.
- The email gatekeeper does not attach a job report yet, and no operation makes one. Stage 104
  step 14 does that from the Jobs pack.
- The page estimate (`estimate.ts`) does not know the job report.
