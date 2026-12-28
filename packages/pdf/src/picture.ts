// A small picture a business uploaded (its logo) as one a PDF can hold (stage 175, ADR 2351). A
// JPEG goes in as it is (`jpeg.ts`). A PNG is read here: its pixels are put on white paper, so a
// logo with no background looks as it does on a white screen, and written back packed. Anything
// else (WebP, GIF, SVG, a PNG of a rare kind, one cut short) is null: the page is drawn without it.
//
// Nothing but the platform's own CompressionStream is used, which browsers, Node and workerd have.
import type { PdfImage } from "./core.ts";
import { readJpeg } from "./jpeg.ts";

/** The most pixels read: past any logo, and little enough to unpack each time a page is opened. */
const MAX_PIXELS = 1_000_000;
const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
/** Values a pixel has, by the PNG's colour type: grey, colour, one of a palette, with see-through. */
const CHANNELS: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

const u32 = (bytes: Uint8Array, at: number) =>
  (bytes[at] ?? 0) * 0x1000000 +
  (((bytes[at + 1] ?? 0) << 16) | ((bytes[at + 2] ?? 0) << 8) | (bytes[at + 3] ?? 0));

/** `bytes` through a stream, stopped as soon as it gives more than `most`. */
async function through(
  bytes: Uint8Array,
  stream: { readable: ReadableStream; writable: WritableStream },
  most: number,
): Promise<Uint8Array | null> {
  const writer = stream.writable.getWriter();
  // Its failure is the read's too: it is said once, there.
  const sent = writer.write(bytes).then(() => writer.close());
  sent.catch(() => {});
  const reader = stream.readable.getReader() as ReadableStreamDefaultReader<Uint8Array>;
  const parts: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > most) {
      await reader.cancel();
      return null;
    }
    parts.push(value);
  }
  const out = new Uint8Array(length);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

const paeth = (a: number, b: number, c: number) => {
  const p = a + b - c;
  const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
};

/** Undoes each row's filter in place. False when a row names a filter there is not. */
function unfilter(data: Uint8Array, rowBytes: number, height: number, step: number): boolean {
  for (let y = 0; y < height; y++) {
    const start = y * (rowBytes + 1);
    const filter = data[start] ?? 0;
    if (filter > 4) return false;
    for (let x = 0; x < rowBytes; x++) {
      const at = start + 1 + x;
      const left = x >= step ? (data[at - step] ?? 0) : 0;
      const up = y ? (data[at - rowBytes - 1] ?? 0) : 0;
      const corner = y && x >= step ? (data[at - rowBytes - 1 - step] ?? 0) : 0;
      const add = [0, left, up, (left + up) >> 1, paeth(left, up, corner)][filter] ?? 0;
      data[at] = ((data[at] ?? 0) + add) & 0xff;
    }
  }
  return true;
}

async function readPng(bytes: Uint8Array): Promise<PdfImage | null> {
  if (SIGNATURE.some((byte, i) => bytes[i] !== byte)) return null;
  const width = u32(bytes, 16);
  const height = u32(bytes, 20);
  const depth = bytes[24] ?? 0;
  const kind = bytes[25] ?? -1;
  const channels = CHANNELS[kind];
  const small = kind === 0 || kind === 3;
  // 16 bits a colour and rows out of order are for photographs and old browsers, not a logo.
  if (!channels || !(depth === 8 || (small && [1, 2, 4].includes(depth))) || bytes[28]) return null;
  if (!width || !height || width > 65_535 || height > 65_535 || width * height > MAX_PIXELS) {
    return null;
  }
  const packed: Uint8Array[] = [];
  let palette = new Uint8Array();
  let clear = new Uint8Array();
  for (let at = 8; at + 12 <= bytes.length; ) {
    const length = u32(bytes, at);
    const end = at + 8 + length;
    if (end + 4 > bytes.length) return null;
    const name = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    const data = bytes.slice(at + 8, end);
    if (name === "IDAT") packed.push(data);
    if (name === "PLTE") palette = data;
    if (name === "tRNS") clear = data;
    if (name === "IEND") break;
    at = end + 4;
  }
  const whole = new Uint8Array(packed.reduce((sum, part) => sum + part.length, 0));
  packed.reduce((at, part) => {
    whole.set(part, at);
    return at + part.length;
  }, 0);
  const rowBytes = Math.ceil((width * channels * depth) / 8);
  const size = (rowBytes + 1) * height;
  const data = await through(whole, new DecompressionStream("deflate"), size);
  if (data?.length !== size) return null;
  if (!unfilter(data, rowBytes, height, Math.max(1, (channels * depth) >> 3))) return null;

  const most = (1 << depth) - 1;
  const rgb = new Uint8Array(width * height * 3);
  let out = 0;
  for (let y = 0; y < height; y++) {
    const row = y * (rowBytes + 1) + 1;
    for (let x = 0; x < width; x++) {
      const value = (channel: number) => {
        if (depth === 8) return data[row + x * channels + channel] ?? 0;
        const bit = x * depth;
        return ((data[row + (bit >> 3)] ?? 0) >> (8 - depth - (bit & 7))) & most;
      };
      const first = value(0);
      let colour: number[];
      let alpha = 255;
      if (kind === 3) {
        if (first * 3 + 2 >= palette.length) return null;
        colour = [...palette.subarray(first * 3, first * 3 + 3)];
        alpha = clear[first] ?? 255;
      } else if (small || kind === 4) {
        const grey = Math.round((first * 255) / most);
        colour = [grey, grey, grey];
        if (kind === 4) alpha = value(1);
        else if (clear.length > 1 && (((clear[0] ?? 0) << 8) | (clear[1] ?? 0)) === first)
          alpha = 0;
      } else {
        colour = [first, value(1), value(2)];
        if (kind === 6) alpha = value(3);
        else if (clear.length > 5 && colour.every((c, i) => clear[i * 2 + 1] === c)) alpha = 0;
      }
      for (const part of colour) rgb[out++] = Math.round((part * alpha) / 255 + 255 - alpha);
    }
  }
  const again = await through(rgb, new CompressionStream("deflate"), rgb.length * 2 + 1024);
  return (
    again && {
      bytes: again,
      width,
      height,
      colour: "DeviceRGB",
      orientation: 1,
      packed: "flate",
    }
  );
}

/** A picture for a PDF from a small picture's `data:` URL, or null when it can't be one. */
export async function readPicture(url: string): Promise<PdfImage | null> {
  const parts = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(url);
  if (!parts) return null;
  try {
    const bytes = Uint8Array.from(atob(parts[2] ?? ""), (c) => c.charCodeAt(0));
    return parts[1] === "jpeg" ? readJpeg(bytes) : await readPng(bytes);
  } catch {
    return null;
  }
}
