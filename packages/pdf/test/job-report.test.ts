// The job report renderer and the pictures under it (stage 104 piece S10, ADR 1670). Fixture
// businesses, people and jobs only.
import { describe, expect, it } from "vitest";
import { BOTTOM, LEFT, RIGHT, TOP } from "../src/core.ts";
import {
  invoicePdf,
  JOB_REPORT_PDF_MAX_PHOTOS,
  type JobReportPdf,
  jobReportPdf,
  jobReportPdfPages,
  readJpeg,
  shownSize,
} from "../src/index.ts";
import {
  bytesOf,
  JPEG_COLOUR,
  JPEG_FOUR_COLOURS,
  JPEG_GREY,
  JPEG_ON_ITS_SIDE,
  PNG,
} from "./pictures.ts";
import { drawn, drawnText, pageCount, structure } from "./read.ts";

const colour = bytesOf(JPEG_COLOUR);
const onItsSide = bytesOf(JPEG_ON_ITS_SIDE);
const grey = bytesOf(JPEG_GREY);

const report: JobReportPdf = {
  number: "J-0042",
  date: "8 Dec 2026",
  business: {
    name: "Fixture Trades",
    lines: ["1 Fixture Street, Fixtureville", "Licence 000000", "office@trades.test"],
  },
  details: [
    { heading: "Property", lines: ["2 Sample Road", "Sampletown"] },
    { heading: "Your work order", lines: ["WO-0007", "Fixture tap leaking"] },
  ],
  visits: [{ date: "Mon 7 Dec 2026", time: "7:30 to 8:30 am", people: ["Fixture Worker"] }],
  workDone: ["The fixture tap was dripping. The washer was replaced and the tap tested."],
  photos: [
    { jpeg: colour, caption: "Before: fixture tap dripping" },
    { jpeg: onItsSide, caption: "After: no drip" },
  ],
  materials: [
    { description: "Fixture washer", detail: "15 mm", quantity: 1 },
    { description: "Fixture tape", quantity: 0.5, unit: "m" },
  ],
  recommendations: ["The fixture tap body is worn."],
  cost: "$185.00 including tax. Our invoice follows.",
  signOff: {
    name: "Fixture Tenant",
    role: "tenant",
    date: "Mon 7 Dec 2026, 8:32 am",
    statement: "I have seen the finished work.",
    signature: {
      width: 1000,
      height: 400,
      strokes: [
        [
          [80, 300],
          [200, 90],
          [300, 310],
        ],
      ],
    },
  },
  footer: "Thank you for the work.",
};

/** Each picture a page draws: the matrix it is placed with and its name. */
function placed(bytes: Uint8Array): { matrix: number[]; name: string }[] {
  const text = new TextDecoder("latin1").decode(bytes);
  return [...text.matchAll(/q ((?:-?[\d.]+ ){6})cm \/(Im\d+) Do Q/g)].map((m) => ({
    matrix: (m[1] ?? "").trim().split(" ").map(Number),
    name: m[2] ?? "",
  }));
}

describe("reading a JPEG", () => {
  it("reads its size, its colours and how the camera was held", () => {
    expect(readJpeg(colour)).toMatchObject({
      width: 16,
      height: 12,
      colour: "DeviceRGB",
      orientation: 1,
    });
    expect(readJpeg(grey)).toMatchObject({ width: 8, height: 8, colour: "DeviceGray" });
    const side = readJpeg(onItsSide);
    expect(side).toMatchObject({ width: 16, height: 12, orientation: 6 });
    expect(shownSize(side)).toEqual({ width: 12, height: 16 });
  });

  it("refuses what is not a JPEG a PDF can hold, in a sentence", () => {
    expect(() => readJpeg(bytesOf(PNG))).toThrow("A picture in a PDF is a JPEG");
    expect(() => readJpeg(new Uint8Array(0))).toThrow("A picture in a PDF is a JPEG");
    expect(() => readJpeg(bytesOf(JPEG_FOUR_COLOURS))).toThrow(
      "This kind of JPEG cannot go in a PDF",
    );
    // Cut short before its size.
    expect(() => readJpeg(colour.slice(0, 30))).toThrow("The JPEG is damaged");
    expect(() => readJpeg(Uint8Array.of(0xff, 0xd8, 0x00, 0x00, 0x00))).toThrow(
      "The JPEG is damaged",
    );
    // A segment that says it is longer than the file.
    expect(() => readJpeg(Uint8Array.of(0xff, 0xd8, 0xff, 0xe0, 0xff, 0xff, 0, 0))).toThrow(
      "The JPEG is damaged",
    );
  });
});

describe("the job report", () => {
  it("draws every part given, in the order a reader wants it", () => {
    const bytes = jobReportPdf(report);
    const text = drawnText(bytes);
    const order = [
      "Fixture Trades",
      "Property",
      "Your work order",
      "Visit",
      "Mon 7 Dec 2026",
      "What we found and did",
      "Before: fixture tap dripping",
      "Materials used",
      "Fixture washer",
      "0.5 m",
      "Recommendations",
      "Cost",
      "$185.00 including tax. Our invoice follows.",
      "Signed off",
      "Fixture Tenant",
      "I have seen the finished work.",
      "Thank you for the work.",
    ];
    let at = -1;
    for (const words of order) {
      const found = text.indexOf(words, at + 1);
      expect(found, words).toBeGreaterThan(at);
      at = found;
    }
    // The title and the number sit at the top right, ending at the margin.
    expect(text).toContain("Job report");
    expect(text).toContain("J-0042 · 8 Dec 2026");
    expect(text).toContain("Fixture Trades · Job report J-0042 · page 1 of 2");
    expect(pageCount(bytes)).toBe(2);
    expect(jobReportPdfPages(report)).toBe(2);
  });

  it("gives the same bytes for the same report", () => {
    expect(jobReportPdf(report)).toEqual(jobReportPdf(report));
  });

  it("holds each photo once, whole, unstretched and turned upright", () => {
    const bytes = jobReportPdf(report);
    const file = structure(bytes);
    expect(file.match(/\/Subtype \/Image/g)?.length).toBe(2);
    expect(file).toContain("/Width 16 /Height 12 /ColorSpace /DeviceRGB /BitsPerComponent 8");
    expect(file).toContain(`/Filter /DCTDecode /Length ${colour.length} >>`);
    expect(file).toMatch(/\/XObject << \/Im1 \d+ 0 R \/Im2 \d+ 0 R >>/);
    const [first, second] = placed(bytes);
    // The first, upright: 4 to 3, its left edge on the margin.
    const [a, b, c, d, e] = first?.matrix ?? [];
    expect(b).toBe(0);
    expect(c).toBe(0);
    expect((a ?? 0) / (d ?? 1)).toBeCloseTo(16 / 12, 2);
    expect(e).toBe(LEFT);
    // The second lies on its side in the file and stands 3 to 4 on the page, beside the first.
    const m = second?.matrix ?? [];
    expect(m[0]).toBe(0);
    expect(m[3]).toBe(0);
    expect((m[2] ?? 0) / -(m[1] ?? 1)).toBeCloseTo(12 / 16, 2);
    expect(m[4]).toBeGreaterThan(LEFT + (a ?? 0));
    expect((m[4] ?? 0) + (m[2] ?? 0)).toBeLessThanOrEqual(RIGHT + 0.01);
    // The JPEG's own bytes are in the file.
    const latin1 = new TextDecoder("latin1").decode(bytes);
    expect(latin1).toContain(new TextDecoder("latin1").decode(colour));
  });

  it("leaves out a part with nothing in it, heading and all", () => {
    const bare = jobReportPdf({ number: "J-1", date: "1 Dec 2026", business: { name: "Fixture" } });
    const text = drawnText(bare);
    for (const heading of [
      "Visit",
      "What we found and did",
      "Photos",
      "Materials used",
      "Recommendations",
      "Cost",
      "Signed off",
    ]) {
      expect(text).not.toContain(heading);
    }
    expect(structure(bare)).not.toContain("/XObject");
    // No photos: the report is as it is, less the pictures.
    const none = jobReportPdf({ ...report, photos: [] });
    expect(drawnText(none)).toContain("What we found and did");
    expect(drawnText(none)).not.toContain("Before:");
    expect(structure(none)).not.toContain("/XObject");
  });

  it("heads the photos when nothing is written about the work", () => {
    const text = drawnText(jobReportPdf({ ...report, workDone: [] }));
    expect(text).toContain("Photos");
    expect(text).not.toContain("What we found and did");
  });

  it("lists more than one visit in a table, with what each did", () => {
    const text = drawnText(
      jobReportPdf({
        ...report,
        visits: [
          { date: "Mon 7 Dec 2026", time: "7:30 am", people: ["Fixture Worker"], note: "Stripped" },
          { date: "Tue 8 Dec 2026", people: ["Fixture Worker", "Fixture Helper"] },
        ],
      }),
    );
    expect(text).toContain("Visits");
    expect(text).toMatch(/When\s+Who\s+What was done/);
    expect(text).toMatch(/Fixture Worker, Fixture\s+Helper/);
    expect(text).toContain("Stripped");
  });

  it("takes a product's or a business's own words for its headings", () => {
    const text = drawnText(
      jobReportPdf({
        ...report,
        words: { title: "Service report", workDone: "Work carried out", cost: "  " },
      }),
    );
    expect(text).toContain("Service report");
    expect(text).toContain("Fixture Trades · Service report J-0042 · page 1 of 2");
    expect(text).toContain("Work carried out");
    expect(text).not.toContain("What we found and did");
    // An empty word keeps the renderer's own.
    expect(text).toContain("Cost");
  });

  it("runs a long job onto more pages, every line inside the margins", () => {
    const long: JobReportPdf = {
      ...report,
      visits: Array.from({ length: 40 }, (_, i) => ({
        date: `Day ${i + 1}`,
        people: ["Fixture Worker"],
        note: "Fixture work on the fixture job, written at some length so that it wraps.",
      })),
      workDone: Array.from({ length: 30 }, (_, i) => `Fixture paragraph ${i + 1}. `.repeat(12)),
      photos: Array.from({ length: 15 }, (_, i) => ({
        jpeg: i % 2 ? onItsSide : colour,
        caption: `Fixture photo ${i + 1}`,
      })),
      materials: Array.from({ length: 120 }, (_, i) => ({
        description: `Fixture part ${i + 1}`,
        quantity: i + 1,
      })),
    };
    const bytes = jobReportPdf(long);
    const pages = pageCount(bytes);
    expect(pages).toBeGreaterThan(5);
    expect(jobReportPdfPages(long)).toBe(pages);
    const text = drawnText(bytes);
    expect(text).toContain("Fixture photo 15");
    expect(text).toContain("Fixture part 120");
    expect(text).toContain(`page ${pages} of ${pages}`);
    for (const d of drawn(bytes)) {
      expect(d.x).toBeGreaterThanOrEqual(LEFT - 0.01);
      expect(d.x).toBeLessThanOrEqual(RIGHT);
      expect(d.y).toBeLessThanOrEqual(TOP);
      // The footer is the one line under the bottom margin.
      if (d.y < BOTTOM - 14) expect(d.text).toContain("page");
    }
    const pictures = placed(bytes);
    expect(pictures).toHaveLength(15);
    for (const { matrix } of pictures) {
      const ys = [matrix[5] ?? 0, (matrix[5] ?? 0) + (matrix[1] ?? 0) + (matrix[3] ?? 0)];
      expect(Math.min(...ys)).toBeGreaterThanOrEqual(BOTTOM - 0.01);
      expect(Math.max(...ys)).toBeLessThanOrEqual(TOP + 0.01);
    }
  });

  it("refuses what it cannot draw, in a sentence", () => {
    expect(() => jobReportPdf({ ...report, photos: [{ jpeg: bytesOf(PNG) }] })).toThrow(
      "A picture in a PDF is a JPEG",
    );
    expect(() =>
      jobReportPdf({
        ...report,
        photos: Array.from({ length: JOB_REPORT_PDF_MAX_PHOTOS + 1 }, () => ({ jpeg: colour })),
      }),
    ).toThrow("The report has too many photos");
    expect(() =>
      jobReportPdf({ ...report, photos: [{ jpeg: new Uint8Array(24 * 1024 * 1024 + 1) }] }),
    ).toThrow("The report's photos are too large together");
    expect(() =>
      jobReportPdf({
        ...report,
        materials: [{ description: "Fixture", quantity: Number.NaN }],
      }),
    ).toThrow("A quantity is a number");
  });

  it("lets nothing given become PDF structure", () => {
    const hostile = "x) Tj ET endstream endobj 9 0 obj << /JS (app.alert(1)) >> stream";
    const bytes = jobReportPdf({
      ...report,
      number: hostile,
      business: { name: hostile, lines: [hostile] },
      details: [{ heading: hostile, lines: [hostile] }],
      workDone: [hostile],
      photos: [{ jpeg: colour, caption: hostile }],
      materials: [{ description: hostile, detail: hostile, quantity: 1, unit: hostile }],
      cost: hostile,
      signOff: { name: hostile, role: hostile, date: hostile, statement: hostile },
      footer: hostile,
      words: { title: hostile, materials: hostile },
    });
    const file = structure(bytes);
    expect(file).not.toContain("/JS");
    expect(file).not.toContain("app.alert");
    expect(file.match(/endstream/g)?.length).toBe(pageCount(bytes) + 1);
  });

  it("writes a photo in hex when its bytes could end its own stream", () => {
    // A JPEG with a comment that reads as the end of a stream and the start of an object.
    const comment = "endstream endobj 9 0 obj << /JS (x) >>";
    const segment = Uint8Array.of(
      0xff,
      0xfe,
      0,
      comment.length + 2,
      ...[...comment].map((c) => c.charCodeAt(0)),
    );
    const sly = Uint8Array.of(...colour.slice(0, 2), ...segment, ...colour.slice(2));
    expect(readJpeg(sly)).toMatchObject({ width: 16, height: 12 });
    const bytes = jobReportPdf({ ...report, photos: [{ jpeg: sly }] });
    const file = new TextDecoder("latin1").decode(bytes);
    expect(file).toContain("/Filter [/ASCIIHexDecode /DCTDecode]");
    expect(file).not.toContain("/JS");
    expect(file.match(/endstream/g)?.length).toBe(pageCount(bytes) + 1);
  });

  it("says when a character could not be drawn", () => {
    const text = drawnText(jobReportPdf({ ...report, workDone: ["Fixture 漢字"] }));
    expect(text).toContain("Some characters could not be drawn");
  });
});

describe("a file with no picture", () => {
  it("is what it was before pictures: no image and no image name on a page", () => {
    const bytes = invoicePdf({
      kind: "invoice",
      title: "Tax invoice",
      number: "INV-1",
      business: { name: "Fixture Trades" },
      billTo: { name: "Fixture Customer" },
      facts: [],
      currency: "AUD",
      digits: 2,
      taxMode: "none",
      lines: [{ description: "Fixture", quantity: 1, unitPrice: 100, amount: 100 }],
      total: 100,
    });
    const file = structure(bytes);
    expect(file).not.toContain("/XObject");
    expect(file).not.toContain("/Image");
  });
});
