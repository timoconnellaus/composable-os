// A job report as a PDF (stage 104 piece S10, ADR 1670): what a business sends whoever asked for
// the work once it is done. The caller gives a job's facts as data (where and what the job was,
// its visits, what was found and done, photos, materials, recommendations, the cost in a sentence
// and who signed it off) and gets the file. Nothing here knows a Jobs table, a trade or a
// product: a pack reads its own records and builds these values, and the email gatekeeper can
// draw the same values for an attachment, so a download and the attachment are the same bytes.
//
// The layout is the drawn report (`.kim/mockups/trade/job-report/`): the business at the top
// left, the title and number at the top right, the job's details in columns, then the report in
// the order a reader wants it. A part with nothing in it is left out, heading and all.
//
// Every word that is the business's is given (its name, the details' headings, every sentence).
// The renderer's own few words (the title, the headings of its parts) are `JOB_REPORT_WORDS`,
// and a product or a business replaces any of them with `words`. Dates, times and money are
// text the caller has already written the way its business writes them.
import {
  BOTTOM,
  type Font,
  hex,
  Layout,
  LEFT,
  num,
  type PdfImage,
  pdfFile,
  RIGHT,
  TOP,
  widthOf,
} from "./core.ts";
import { DOCUMENT_PDF_MAX_LINES, formatQuantity, type PdfParty, pageFooter } from "./document.ts";
import { readJpeg, shownSize } from "./jpeg.ts";
import { drawSignature, type PdfSignature } from "./signature.ts";
import { drawTable, type PdfCell, type PdfCellLine, type PdfColumn } from "./table.ts";

/** A block at the top of the report: "Property" and its address, "Your work order" and its number. */
export interface JobReportDetail {
  heading: string;
  lines: readonly string[];
}

/** One visit to the job, in the business's own writing of dates and times. */
export interface JobReportVisit {
  /** "Mon 7 Dec 2026" */
  date: string;
  /** "7:30 to 8:30 am" */
  time?: string;
  /** Who went. */
  people?: readonly string[];
  /** What that visit did, when the report says it visit by visit. */
  note?: string;
}

export interface JobReportPhoto {
  /** The photo as a JPEG file's bytes. Any other kind of picture is refused. */
  jpeg: Uint8Array;
  /** "Before: tap dripping at the spindle" */
  caption?: string;
}

export interface JobReportMaterial {
  description: string;
  /** A second, grey line under the description: a part number, a size. */
  detail?: string;
  quantity: number;
  unit?: string;
}

/** Who said the work is done, and when. */
export interface JobReportSignOff {
  name: string;
  /** "Tenant", "Site manager". */
  role?: string;
  /** "Mon 7 Dec 2026, 8:32 am" */
  date: string;
  /** What they agreed to, in the business's words. */
  statement?: string;
  /** The signature they drew, when they drew one. */
  signature?: PdfSignature;
}

/** The renderer's own words. A product or a business replaces any of them. */
export interface JobReportWords {
  title: string;
  visit: string;
  visits: string;
  when: string;
  who: string;
  visitNote: string;
  workDone: string;
  photos: string;
  materials: string;
  material: string;
  quantity: string;
  recommendations: string;
  cost: string;
  signOff: string;
}

export const JOB_REPORT_WORDS: JobReportWords = {
  title: "Job report",
  visit: "Visit",
  visits: "Visits",
  when: "When",
  who: "Who",
  visitNote: "What was done",
  workDone: "What we found and did",
  photos: "Photos",
  materials: "Materials used",
  material: "Material",
  quantity: "Quantity",
  recommendations: "Recommendations",
  cost: "Cost",
  signOff: "Signed off",
};

export interface JobReportPdf {
  /** The report's number or the job's reference, as the reader knows it. */
  number: string;
  /** The day the report is written. */
  date: string;
  business: PdfParty;
  /** Where and what the job was. Three sit side by side; more start another row. */
  details?: readonly JobReportDetail[];
  /** One visit sits with the details; more than one get a table of their own. */
  visits?: readonly JobReportVisit[];
  /** What was found and done, a paragraph each. */
  workDone?: readonly string[];
  photos?: readonly JobReportPhoto[];
  materials?: readonly JobReportMaterial[];
  recommendations?: readonly string[];
  /** The cost as the business says it: "$185.00 including GST. Our invoice follows." */
  cost?: string;
  signOff?: JobReportSignOff;
  /** The business's own words at the end. */
  footer?: string;
  words?: Partial<JobReportWords>;
}

/** The most photos a report may hold, and the most bytes they may be together. */
export const JOB_REPORT_PDF_MAX_PHOTOS = 60;
export const JOB_REPORT_PDF_MAX_PHOTO_BYTES = 24 * 1024 * 1024;
/** The most visits a report may list. */
export const JOB_REPORT_PDF_MAX_VISITS = 500;

/** A borderless table's left edge: its text flush with the margin, past the cell's padding. */
const FLUSH = LEFT - 4;
/** The room between two photos side by side, and between a photo and its caption. */
const GUTTER = 12;
const CAPTION_SIZE = 8.5;
const CAPTION_LEADING = CAPTION_SIZE * 1.35;

function heading(layout: Layout, text: string, keep = 40): void {
  layout.space(12);
  layout.ensure(keep);
  layout.paragraph([[{ font: "F2", text }]], LEFT, 11, { leading: 15 });
  layout.space(2);
}

function paragraphs(layout: Layout, texts: readonly string[]): void {
  for (const text of texts) {
    for (const part of text.split(/\r\n|\r|\n/)) {
      if (!part.trim()) continue;
      layout.paragraph([[{ font: "F1", text: part }]], LEFT, 10, { leading: 14.5 });
      layout.space(4);
    }
  }
}

/** One line of text ending at the right margin, its baseline at `baseline`. */
function textRight(
  layout: Layout,
  text: string,
  font: Font,
  size: number,
  baseline: number,
  grey = false,
): void {
  // A line too long for the page keeps its start.
  let bytes = layout.encode(text);
  while (bytes.length > 1 && widthOf(bytes, font, size) > RIGHT - LEFT) bytes = bytes.slice(0, -1);
  const x = RIGHT - widthOf(bytes, font, size);
  layout.page.push(
    [
      ...(grey ? ["0.35 g"] : []),
      `BT /${font} ${num(size)} Tf ${num(x)} ${num(baseline)} Td ${hex(bytes)} Tj ET`,
      ...(grey ? ["0 g"] : []),
    ].join("\n"),
  );
}

/** The business on the left, the title and the report's number and date on the right. */
function top(layout: Layout, doc: JobReportPdf, words: JobReportWords): void {
  const start = layout.y;
  textRight(layout, words.title, "F2", 18, start - 18);
  textRight(layout, `${doc.number} · ${doc.date}`, "F1", 10, start - 34, true);
  // The business keeps to the left, clear of the title.
  const width = RIGHT - LEFT - 200;
  for (const line of layout.wrap([{ font: "F2", text: doc.business.name }], width, 13)) {
    layout.line(line, LEFT, 13, 17);
  }
  for (const text of doc.business.lines ?? []) {
    for (const line of layout.wrap([{ font: "F1", text }], width, 9)) {
      layout.line(line, LEFT, 9, 12.6, true);
    }
  }
  layout.y = Math.min(layout.y, start - 40);
  layout.space(6);
  layout.rule(LEFT, RIGHT, 0.75);
  layout.space(2);
}

const visitLines = (visit: JobReportVisit): string[] => [
  visit.date,
  ...(visit.time ? [visit.time] : []),
  ...(visit.people?.length ? [visit.people.join(", ")] : []),
];

function details(layout: Layout, blocks: readonly JobReportDetail[]): void {
  const third = (RIGHT - LEFT) / 3;
  for (let i = 0; i < blocks.length; i += 3) {
    const row = blocks.slice(i, i + 3);
    drawTable(layout, {
      columns: row.map((_, n) => ({
        header: "",
        width: n === row.length - 1 ? ("fill" as const) : third,
        align: "left" as const,
      })),
      rows: [
        row.map((block): PdfCellLine[] => [
          { text: block.heading, bold: true, grey: true },
          ...block.lines.map((text) => ({ text })),
        ]),
      ],
      header: false,
      rules: false,
      size: 10,
      left: FLUSH,
    });
    layout.space(4);
  }
}

function visitsTable(
  layout: Layout,
  visits: readonly JobReportVisit[],
  words: JobReportWords,
): void {
  heading(layout, words.visits);
  const who = visits.some((v) => v.people?.length);
  const notes = visits.some((v) => v.note);
  const columns: PdfColumn[] = [
    { header: words.when, width: who || notes ? 130 : "fill", align: "left" },
    ...(who
      ? [{ header: words.who, width: notes ? 120 : ("fill" as const), align: "left" as const }]
      : []),
    ...(notes ? [{ header: words.visitNote, width: "fill" as const, align: "left" as const }] : []),
  ];
  drawTable(layout, {
    columns,
    rows: visits.map((v): PdfCell[] => [
      [{ text: v.date }, ...(v.time ? [{ text: v.time, grey: true }] : [])],
      ...(who ? [(v.people ?? []).join(", ")] : []),
      ...(notes ? [v.note ?? ""] : []),
    ]),
    left: FLUSH,
  });
}

interface Tile {
  image: PdfImage;
  width: number;
  height: number;
  caption: ReturnType<Layout["wrap"]>;
}

/** Photos two to a row, each whole and unstretched, its caption under it. */
function photos(layout: Layout, list: readonly JobReportPhoto[]): void {
  const cell = (RIGHT - LEFT - GUTTER) / 2;
  const tiles = list.map((photo): Tile => {
    const image = readJpeg(photo.jpeg);
    const shown = shownSize(image);
    // As wide as its half of the page, and no taller than that.
    const scale = Math.min(cell / shown.width, cell / shown.height);
    return {
      image,
      width: shown.width * scale,
      height: shown.height * scale,
      caption: photo.caption?.trim()
        ? layout.wrap([{ font: "F1", text: photo.caption }], cell, CAPTION_SIZE)
        : [],
    };
  });
  for (let i = 0; i < tiles.length; i += 2) {
    const row = tiles.slice(i, i + 2);
    const tall = Math.max(...row.map((t) => t.height));
    const captionLines = Math.max(...row.map((t) => t.caption.length));
    const below = captionLines ? 5 + captionLines * CAPTION_LEADING : 0;
    // A row of photos stays with its captions on one page.
    layout.ensure(Math.min(tall + below + 10, TOP - BOTTOM));
    const bottom = layout.y - tall;
    row.forEach((tile, n) => {
      const x = LEFT + n * (cell + GUTTER);
      // Photos of different shapes stand on one line.
      layout.image(tile.image, x, bottom, tile.width, tile.height);
      tile.caption.forEach((segments, line) => {
        const baseline = bottom - 5 - CAPTION_SIZE - line * CAPTION_LEADING;
        const ops = ["0.35 g", "BT", `${num(x)} ${num(baseline)} Td`];
        for (const s of segments) {
          if (s.bytes.length) ops.push(`/${s.font} ${num(CAPTION_SIZE)} Tf`, `${hex(s.bytes)} Tj`);
        }
        ops.push("ET", "0 g");
        layout.page.push(ops.join("\n"));
      });
    });
    layout.y = bottom - below - 10;
  }
}

function materialsTable(
  layout: Layout,
  list: readonly JobReportMaterial[],
  words: JobReportWords,
): void {
  heading(layout, words.materials);
  drawTable(layout, {
    columns: [
      { header: words.material, width: "fill", align: "left" },
      { header: words.quantity, width: 110, align: "right" },
    ],
    rows: list.map((m): PdfCell[] => [
      [{ text: m.description }, ...(m.detail ? [{ text: m.detail, grey: true }] : [])],
      `${formatQuantity(m.quantity)}${m.unit ? ` ${m.unit}` : ""}`,
    ]),
    left: FLUSH,
  });
}

function signOff(layout: Layout, sign: JobReportSignOff, words: JobReportWords): void {
  // The heading, the name and the signature stay together.
  const box = sign.signature
    ? (Math.max(1, sign.signature.height) * 240) / Math.max(1, sign.signature.width) + 12
    : 0;
  heading(layout, words.signOff, Math.min(70 + box, TOP - BOTTOM));
  layout.paragraph(
    [
      [
        { font: "F2", text: sign.name },
        ...(sign.role ? [{ font: "F1" as const, text: `, ${sign.role}` }] : []),
      ],
    ],
    LEFT,
    10,
    { leading: 14.5 },
  );
  layout.paragraph([[{ font: "F1", text: sign.date }]], LEFT, 10, { leading: 14.5, grey: true });
  if (sign.statement) {
    layout.space(3);
    paragraphs(layout, [sign.statement]);
  }
  if (sign.signature) {
    layout.space(2);
    drawSignature(layout, sign.signature);
  }
}

function check(doc: JobReportPdf): void {
  const list = doc.photos ?? [];
  if (list.length > JOB_REPORT_PDF_MAX_PHOTOS) throw new Error("The report has too many photos");
  const bytes = list.reduce((sum, p) => sum + p.jpeg.length, 0);
  if (bytes > JOB_REPORT_PDF_MAX_PHOTO_BYTES) {
    throw new Error("The report's photos are too large together");
  }
  if ((doc.visits?.length ?? 0) > JOB_REPORT_PDF_MAX_VISITS) {
    throw new Error("The report has too many visits");
  }
  if ((doc.materials?.length ?? 0) > DOCUMENT_PDF_MAX_LINES) {
    throw new Error("The report has too many materials");
  }
}

function layoutReport(doc: JobReportPdf): { streams: string[]; images: PdfImage[]; title: string } {
  check(doc);
  const words: JobReportWords = { ...JOB_REPORT_WORDS };
  for (const [key, value] of Object.entries(doc.words ?? {})) {
    if (key in words && typeof value === "string" && value.trim()) {
      words[key as keyof JobReportWords] = value;
    }
  }
  const layout = new Layout("The report is too long for a PDF");
  top(layout, doc, words);

  const visits = doc.visits ?? [];
  const blocks = [...(doc.details ?? [])];
  const only = visits.length === 1 ? visits[0] : undefined;
  if (only) blocks.push({ heading: words.visit, lines: visitLines(only) });
  details(layout, blocks);
  if (visits.length > 1) visitsTable(layout, visits, words);

  const work = [...(doc.workDone ?? []), ...(only?.note ? [only.note] : [])].filter((t) =>
    t.trim(),
  );
  if (work.length) {
    heading(layout, words.workDone);
    paragraphs(layout, work);
  }
  if (doc.photos?.length) {
    // Photos follow what was done, as its pictures; with nothing written they get a heading.
    if (work.length) layout.space(4);
    else heading(layout, words.photos, 120);
    photos(layout, doc.photos);
  }
  if (doc.materials?.length) materialsTable(layout, doc.materials, words);
  const advice = (doc.recommendations ?? []).filter((t) => t.trim());
  if (advice.length) {
    heading(layout, words.recommendations);
    paragraphs(layout, advice);
  }
  if (doc.cost?.trim()) {
    heading(layout, words.cost);
    paragraphs(layout, [doc.cost]);
  }
  if (doc.signOff) signOff(layout, doc.signOff, words);
  if (doc.footer?.trim()) {
    layout.space(12);
    layout.paragraph([[{ font: "F1", text: doc.footer }]], LEFT, 8.5, { grey: true });
  }
  if (layout.lossy) {
    layout.space(8);
    layout.paragraph(
      [
        [
          {
            font: "F3",
            text: "Some characters could not be drawn in this file and are shown as ?.",
          },
        ],
      ],
      LEFT,
      9,
    );
  }
  const foot = { title: words.title, number: doc.number, business: doc.business };
  const count = layout.pages.length;
  return {
    streams: layout.pages.map((ops, i) => `${ops.join("\n")}\n${pageFooter(foot, i, count)}\n`),
    images: layout.images,
    title: `${words.title} ${doc.number}`,
  };
}

/** How many pages `doc` takes, or throws when it cannot be drawn (a photo that is no JPEG). */
export function jobReportPdfPages(doc: JobReportPdf): number {
  return layoutReport(doc).streams.length;
}

/** The PDF file of a job report. The same `doc` gives the same bytes. */
export function jobReportPdf(doc: JobReportPdf): Uint8Array<ArrayBuffer> {
  const { streams, images, title } = layoutReport(doc);
  return pdfFile(streams, { title, producer: "Composable OS job reports" }, images);
}
