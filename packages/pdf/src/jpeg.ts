// Reading a JPEG well enough to put it in a PDF (ADR 1670): that it is one, how many pixels it
// is, grey or colour, and how the camera was held. A PDF reader decodes a JPEG itself, so the
// bytes go into the file as they are and nothing here decodes a pixel. What the file says about
// the picture comes only from this reading, so a caller cannot give a size or a colour that the
// bytes do not have.
//
// Refused, with a sentence that says why: anything that is not a JPEG, one cut short before its
// size, a lossless or arithmetic-coded one, one with four colours (a print file, not a photo) and
// one that is not 8 bits a colour. No imports.
import type { PdfImage } from "./core.ts";

const u16 = (bytes: Uint8Array, at: number) => ((bytes[at] ?? 0) << 8) | (bytes[at + 1] ?? 0);

/** The orientation an EXIF block gives (1 to 8), or 1 when it gives none it can be read from. */
function exifOrientation(bytes: Uint8Array, start: number, end: number): number {
  // "Exif\0\0", then a TIFF header: byte order, 42, and where the first directory starts.
  const tiff = start + 6;
  if (end - tiff < 14) return 1;
  for (let i = 0; i < 4; i++) if (bytes[start + i] !== "Exif".charCodeAt(i)) return 1;
  const little = bytes[tiff] === 0x49 && bytes[tiff + 1] === 0x49;
  const big = bytes[tiff] === 0x4d && bytes[tiff + 1] === 0x4d;
  if (!little && !big) return 1;
  const short = (at: number) =>
    at + 2 > end ? 0 : little ? (bytes[at] ?? 0) | ((bytes[at + 1] ?? 0) << 8) : u16(bytes, at);
  const long = (at: number) =>
    at + 4 > end
      ? 0
      : little
        ? short(at) + short(at + 2) * 65536
        : short(at) * 65536 + short(at + 2);
  if (short(tiff + 2) !== 42) return 1;
  const directory = tiff + long(tiff + 4);
  const count = short(directory);
  for (let n = 0; n < count && n < 512; n++) {
    const entry = directory + 2 + n * 12;
    if (entry + 12 > end) return 1;
    if (short(entry) === 0x0112) {
      const value = short(entry + 8);
      return value >= 1 && value <= 8 ? value : 1;
    }
  }
  return 1;
}

/**
 * A JPEG's bytes as a picture the PDF writer can hold, or an error that says why not. The bytes
 * are kept, not copied: do not change them before the file is made.
 */
export function readJpeg(bytes: Uint8Array): PdfImage {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    throw new Error("A picture in a PDF is a JPEG");
  }
  let orientation = 1;
  let at = 2;
  while (at + 4 <= bytes.length) {
    if (bytes[at] !== 0xff) throw new Error("The JPEG is damaged");
    const marker = bytes[at + 1] ?? 0;
    // Fill bytes before a marker, and markers that stand alone.
    if (marker === 0xff) {
      at += 1;
      continue;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      at += 2;
      continue;
    }
    // The picture's data starts, or the file ends, before any size was given.
    if (marker === 0xda || marker === 0xd9) break;
    const length = u16(bytes, at + 2);
    const end = at + 2 + length;
    if (length < 2 || end > bytes.length) throw new Error("The JPEG is damaged");
    if (marker === 0xe1) {
      const found = exifOrientation(bytes, at + 4, end);
      if (found !== 1) orientation = found;
    }
    // A frame header: baseline, extended or progressive. The others in 0xC0 to 0xCF are tables
    // (C4, CC), reserved (C8), or lossless and arithmetic coding, which a PDF does not hold.
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      if (marker > 0xc2) throw new Error("This kind of JPEG cannot go in a PDF");
      if (length < 8) throw new Error("The JPEG is damaged");
      const precision = bytes[at + 4];
      const height = u16(bytes, at + 5);
      const width = u16(bytes, at + 7);
      const components = bytes[at + 9];
      if (precision !== 8) throw new Error("This kind of JPEG cannot go in a PDF");
      if (components !== 1 && components !== 3) {
        throw new Error("This kind of JPEG cannot go in a PDF");
      }
      if (!width || !height) throw new Error("The JPEG is damaged");
      return {
        bytes,
        width,
        height,
        colour: components === 1 ? "DeviceGray" : "DeviceRGB",
        orientation,
      };
    }
    at = end;
  }
  throw new Error("The JPEG is damaged");
}

/** The picture's size as a person sees it: across and down, after its orientation. */
export function shownSize(image: PdfImage): { width: number; height: number } {
  return image.orientation >= 5 && image.orientation <= 8
    ? { width: image.height, height: image.width }
    : { width: image.width, height: image.height };
}
