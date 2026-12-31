/// <reference types="node" />
// A certificate as a PDF and the business's mark on it (stage 175, ADR 2351). Fixture names only.
import { deflateSync, inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { type CertificatePdf, certificateFits, certificatePdf, readPicture } from "../src/index.ts";
import { JPEG_COLOUR } from "./pictures.ts";
import { drawnText, pageCount, structure } from "./read.ts";

const certificate: CertificatePdf = {
  business: "Fixture Studio",
  name: "Fixture Person",
  says: "has passed the grading for",
  what: "Orange belt",
  on: "20 Feb 2027",
  by: "Fixture Coach",
  colour: "#ff8800",
};

/** A PNG of these rows (each with its filter byte first), made here so no picture is kept. */
function png(
  width: number,
  height: number,
  depth: number,
  kind: number,
  rows: number[][],
  more: [string, number[]][] = [],
): string {
  const u32 = (n: number) => [n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255];
  const chunk = (name: string, data: readonly number[]) => [
    ...u32(data.length),
    ...[...name].map((c) => c.charCodeAt(0)),
    ...data,
    // Nothing here checks a chunk's sum.
    ...[0, 0, 0, 0],
  ];
  const bytes = [
    ...[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    ...chunk("IHDR", [...u32(width), ...u32(height), depth, kind, 0, 0, 0]),
    ...more.flatMap(([name, data]) => chunk(name, data)),
    ...chunk("IDAT", [...deflateSync(Uint8Array.from(rows.flat()))]),
    ...chunk("IEND", []),
  ];
  return `data:image/png;base64,${Buffer.from(bytes).toString("base64")}`;
}
const pixels = async (url: string) => {
  const read = await readPicture(url);
  return read && [...inflateSync(read.bytes)];
};

describe("a certificate", () => {
  it("says who, what, when and who gave it, on one page", () => {
    const file = certificatePdf(certificate);
    const words = drawnText(file);
    for (const said of [
      "Fixture Studio",
      "Fixture Person",
      "has passed the grading for",
      "Orange belt",
      "20 Feb 2027",
      "Fixture Coach",
    ]) {
      expect(words).toContain(said);
    }
    expect(pageCount(file)).toBe(1);
    expect(certificatePdf(certificate)).toEqual(file);
  });

  it("takes a long name, and writes a letter it can't draw without its accent", () => {
    const words = drawnText(certificatePdf({ ...certificate, name: "Nguyễn Đức ".repeat(12) }));
    expect(words).toContain("Nguyen Duc");
    expect(words).not.toContain("?");
    expect(pageCount(certificatePdf({ ...certificate, name: "Long ".repeat(60) }))).toBe(1);
  });

  it("is not made of a name it would write as question marks", () => {
    expect(certificateFits({ ...certificate, name: "Zoë Nguyễn", by: null })).toBe(true);
    for (const over of [{ name: "测试学员" }, { what: "Μαύρη ζώνη" }, { by: "محمد" }]) {
      expect(certificateFits({ ...certificate, ...over })).toBe(false);
      expect(() => certificatePdf({ ...certificate, ...over })).toThrow(
        "letters a PDF cannot show",
      );
    }
  });

  it("holds the business's mark", async () => {
    const jpeg = await readPicture(`data:image/jpeg;base64,${JPEG_COLOUR}`);
    expect(structure(certificatePdf(certificate, jpeg))).toContain("/DCTDecode");
    const logo = await readPicture(png(1, 1, 8, 2, [[0, 1, 2, 3]]));
    expect(structure(certificatePdf(certificate, logo))).toContain("/FlateDecode");
    expect(structure(certificatePdf(certificate))).not.toContain("/XObject");
  });
});

describe("reading a mark", () => {
  it("puts what is see-through on white", async () => {
    const clear = png(2, 1, 8, 6, [[0, 200, 0, 0, 255, 200, 0, 0, 0]]);
    expect(await pixels(clear)).toEqual([200, 0, 0, 255, 255, 255]);
    const half = png(1, 1, 8, 4, [[0, 0, 128]]);
    expect(await pixels(half)).toEqual([127, 127, 127]);
  });

  it("reads each row's filter", async () => {
    const rows = [
      [1, 10, 10],
      [2, 1, 1],
      [3, 1, 1],
      [4, 1, 1],
    ];
    // Left; up; the average of both; the nearest of the three.
    expect(await pixels(png(2, 4, 8, 0, rows))).toEqual(
      [10, 20, 11, 21, 6, 14, 7, 15].flatMap((v) => [v, v, v]),
    );
  });

  it("reads a palette and few bits a pixel", async () => {
    const two = png(
      3,
      1,
      1,
      3,
      [[0, 0b01000000]],
      [
        ["PLTE", [9, 8, 7, 1, 2, 3]],
        ["tRNS", [255, 0]],
      ],
    );
    expect(await pixels(two)).toEqual([9, 8, 7, 255, 255, 255, 9, 8, 7]);
    expect(await pixels(png(2, 1, 4, 0, [[0, 0xf0]]))).toEqual([255, 255, 255, 0, 0, 0]);
  });

  it("is nothing for what it can't read", async () => {
    const short = png(4, 4, 8, 2, [[0, 1, 2, 3]]);
    const bomb = png(1, 1, 8, 2, [Array.from({ length: 100_000 }, () => 0)]);
    const huge = png(60_000, 60_000, 8, 2, [[0]]);
    const large = png(1_001, 1_000, 1, 0, Array(1_000).fill(Array(127).fill(0)));
    const deep = png(1, 1, 16, 2, [[0, 0, 0, 0, 0, 0, 0]]);
    const outside = png(1, 1, 8, 3, [[0, 9]], [["PLTE", [1, 2, 3]]]);
    for (const url of [
      short,
      bomb,
      huge,
      large,
      deep,
      outside,
      "data:image/svg+xml;base64,AAAA",
      "",
    ]) {
      expect(await readPicture(url)).toBeNull();
    }
    expect(await readPicture("data:image/png;base64,iVBORw0KGgo=")).toBeNull();
    expect(await readPicture("data:image/jpeg;base64,AAAA")).toBeNull();
  });
});
