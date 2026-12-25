import { execFile } from "node:child_process";
import { mkdtemp, readFile, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterAll, describe, expect, it } from "vitest";
import { sourcePictureFiles } from "../src/files.ts";
import {
  createPictureMaker,
  PICTURES_WAITING,
  PictureBusyError,
  type PictureSourceType,
} from "../src/index.ts";
import { pictureThread } from "../src/vite.ts";

const fixture = async (name: string) =>
  new Uint8Array(await readFile(new URL(`./fixtures/${name}`, import.meta.url)));
const maker = createPictureMaker(sourcePictureFiles());
afterAll(() => maker.close());

/** Every segment of a JPEG before its scan, by marker. */
function segments(bytes: Uint8Array): number[] {
  const found: number[] = [];
  let at = 2;
  while (bytes[at] === 0xff && bytes[at + 1] !== 0xda) {
    found.push(bytes[at + 1] as number);
    at += 2 + ((bytes[at + 2] as number) << 8) + (bytes[at + 3] as number);
  }
  return found;
}

const text = (bytes: Uint8Array) => new TextDecoder("latin1").decode(bytes);
/** What the fixtures carry (made with a drawn picture, a made-up phone and a place). */
const CARRIED = ["Exif", "PhoneCo", "Phone 9", "2026:12:25", "33.87", "GPSLatitude", "Location"];

const TYPES: [string, PictureSourceType, [number, number]][] = [
  ["gps.jpg", "image/jpeg", [1500, 2000]],
  ["gps.png", "image/png", [1600, 1200]],
  ["gps.webp", "image/webp", [1600, 1200]],
  ["gps.heic", "image/heic", [1500, 2000]],
];

describe("a picture made again from its pixels", () => {
  it.each(TYPES)("%s: two upright JPEGs with nothing else in them", async (name, type, size) => {
    const bytes = await fixture(name);
    // The place is in what was sent (a WebP's and a HEIC's as raw EXIF or XMP).
    expect(CARRIED.some((word) => text(bytes).includes(word))).toBe(true);
    const made = await maker.make(bytes, type);
    if (!made.ok) throw new Error(made.reason);
    expect([made.large.width, made.large.height]).toEqual(size);
    expect(made.small.width).toBe(400);
    for (const picture of [made.large, made.small]) {
      for (const word of CARRIED) expect(text(picture.bytes)).not.toContain(word);
      // JFIF, the tables and the frame: no APP1 (EXIF, XMP), no other APPn, no comment.
      expect(segments(picture.bytes).filter((m) => m > 0xe0 || m === 0xfe)).toEqual([]);
    }
  });

  it("cuts a square from the middle and never makes a picture larger", async () => {
    const square = await maker.make(await fixture("gps.jpg"), "image/jpeg", { square: true });
    if (!square.ok) throw new Error(square.reason);
    expect([square.large.width, square.large.height]).toEqual([1500, 1500]);
    expect([square.small.width, square.small.height]).toEqual([400, 400]);
    const little = await maker.make(await fixture("see-through.png"), "image/png");
    if (!little.ok) throw new Error(little.reason);
    expect([little.small.width, little.small.height]).toEqual([300, 200]);
  });

  it("refuses too many pixels from the header, and what is not the picture it is said to be", async () => {
    expect(await maker.make(await fixture("bomb.png"), "image/png")).toEqual({
      ok: false,
      reason: "too_many_pixels",
    });
    const damaged = { ok: false, reason: "damaged" };
    // The format named is the only one tried: a PNG said to be a JPEG is not read as a PNG.
    expect(await maker.make(await fixture("gps.png"), "image/jpeg")).toEqual(damaged);
    for (const words of ["<svg xmlns='http://www.w3.org/2000/svg'/>", "%!PS", "MZ", ""]) {
      expect(await maker.make(new TextEncoder().encode(words), "image/jpeg")).toEqual(damaged);
    }
    const heic = await fixture("gps.heic");
    expect(await maker.make(heic.subarray(0, heic.length / 2), "image/heic")).toEqual(damaged);
  });

  it("turns away more than it can hold, ends one that takes too long, and carries on", async () => {
    const bytes = await fixture("gps.jpg");
    const hurried = createPictureMaker(sourcePictureFiles(), { timeoutMs: 1 });
    expect(await hurried.make(bytes, "image/jpeg")).toEqual({ ok: false, reason: "damaged" });
    await hurried.close();
    const busy = createPictureMaker(sourcePictureFiles());
    const asked = Array.from({ length: PICTURES_WAITING + 2 }, () =>
      busy.make(bytes, "image/jpeg").then(
        (r) => r.ok,
        (error) => error instanceof PictureBusyError,
      ),
    );
    await expect(busy.make(bytes, "image/jpeg")).rejects.toBeInstanceOf(PictureBusyError);
    expect(await Promise.all(asked)).not.toContain(false);
    await busy.close();
    await expect(busy.make(bytes, "image/jpeg")).rejects.toBeInstanceOf(PictureBusyError);
  });

  it("runs from what a build writes, with no package beside it", async () => {
    const dir = await mkdtemp(join(tmpdir(), "cos-pictures-"));
    const plugin = pictureThread(dir) as unknown as { closeBundle(): Promise<void> };
    await plugin.closeBundle();
    expect((await stat(join(dir, "NOTICE"))).size).toBeGreaterThan(1000);
    const built = createPictureMaker({ worker: `${dir}/worker.js`, wasm: `${dir}/magick.wasm` });
    const made = await built.make(await fixture("gps.heic"), "image/heic");
    expect(made.ok).toBe(true);
    await built.close();
    await promisify(execFile)("node", ["--check", join(dir, "worker.js")]);
  });
});
