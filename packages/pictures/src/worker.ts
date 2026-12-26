// The thread that makes a picture again from its pixels (stage 150, ADR 2101). One message in: the
// picture's bytes, what they were found to be, and whether a square is wanted. One message out: two
// JPEGs with nothing but the picture in them, or why there are none.
//
// What decodes here is ImageMagick built to WebAssembly: a hostile file that breaks a decoder
// reaches only this module's own memory, and the thread is ended after its work (index.ts). The
// format is always the one named (never guessed), so no other of ImageMagick's readers ever sees
// the bytes; the size is read from the header and held to a limit before a pixel is decoded; only
// the first picture of a file is read.
//
// Node runs it as it is written (its types are only erased); the host image holds it as one file
// beside magick.wasm (vite.ts).
import { readFile } from "node:fs/promises";
import { parentPort, workerData } from "node:worker_threads";
import {
  AlphaAction,
  ColorProfile,
  ColorSpace,
  Gravity,
  type IMagickImage,
  ImageMagick,
  initializeImageMagick,
  MagickColors,
  MagickFormat,
  MagickGeometry,
  MagickImageInfo,
  MagickReadSettings,
  Orientation,
  ResourceLimits,
} from "@imagemagick/magick-wasm";
import {
  LARGE_WIDTH,
  MAX_PIXELS,
  MAX_SIDE,
  type MadePicture,
  type PictureAnswer,
  type PictureJob,
  type PictureSourceType,
  SMALL_WIDTH,
} from "./shared.ts";
import { SRGB_PROFILE } from "./srgb.ts";

const FORMATS: Record<PictureSourceType, MagickFormat> = {
  "image/jpeg": MagickFormat.Jpeg,
  "image/png": MagickFormat.Png,
  "image/webp": MagickFormat.WebP,
  "image/heic": MagickFormat.Heic,
};

/** The quality of the JPEG each size is kept as. */
const QUALITY = 82;

const ready = (async () => {
  await initializeImageMagick(await readFile((workerData as { wasm: string }).wasm));
  // Held by the library too, whatever a header says.
  ResourceLimits.width = BigInt(MAX_SIDE);
  ResourceLimits.height = BigInt(MAX_SIDE);
  ResourceLimits.disk = 0n;
})();

function settingsFor(type: PictureSourceType, pixelsAcross: number): MagickReadSettings {
  const settings = new MagickReadSettings({ format: FORMATS[type], frameIndex: 0, frameCount: 1 });
  // A large JPEG is decoded at a fraction of its size, never below twice what is kept. Only a large
  // one: asked of a smaller one, the decoder makes it larger.
  const enough = LARGE_WIDTH * 2;
  if (type === "image/jpeg" && pixelsAcross > enough) {
    settings.setDefine(MagickFormat.Jpeg, "size", `${enough}x${enough}`);
  }
  return settings;
}

/** The picture at most `width` wide and twice that tall, never made larger, as a bare JPEG. */
function sized(image: IMagickImage, width: number): MadePicture {
  return image.clone((copy) => {
    const box = new MagickGeometry(width, width * 2);
    box.greater = true;
    copy.resize(box);
    copy.strip();
    copy.quality = QUALITY;
    return copy.write(MagickFormat.Jpeg, (data) => ({
      bytes: new Uint8Array(data),
      width: copy.width,
      height: copy.height,
    }));
  });
}

function make(job: PictureJob): PictureAnswer {
  const format = FORMATS[job.type];
  const info = MagickImageInfo.create(job.bytes, new MagickReadSettings({ format }));
  const pixels = info.width * info.height;
  if (info.format !== format || pixels < 1) return { ok: false, reason: "damaged" };
  if (pixels > MAX_PIXELS[job.type] || info.width > MAX_SIDE || info.height > MAX_SIDE) {
    return { ok: false, reason: "too_many_pixels" };
  }
  return ImageMagick.read(
    job.bytes,
    settingsFor(job.type, Math.min(info.width, info.height)),
    (image): PictureAnswer => {
      // Upright by its own pixels, since the tag that says how it was held goes. A HEIC's decoder has
      // turned it already.
      if (job.type !== "image/heic") image.autoOrient();
      image.orientation = Orientation.TopLeft;
      if (image.getColorProfile()) {
        image.transformColorSpace(new ColorProfile(SRGB_PROFILE));
      } else if (image.colorSpace !== ColorSpace.sRGB) {
        image.colorSpace = ColorSpace.sRGB;
      }
      // A JPEG has no see-through parts: they become white, never whatever colour lay beneath.
      if (image.hasAlpha) {
        image.backgroundColor = MagickColors.White;
        image.alpha(AlphaAction.Remove);
        image.alpha(AlphaAction.Off);
      }
      if (job.square) {
        const side = Math.min(image.width, image.height);
        image.crop(side, side, Gravity.Center);
        image.resetPage();
      }
      return { ok: true, large: sized(image, LARGE_WIDTH), small: sized(image, SMALL_WIDTH) };
    },
  );
}

parentPort?.on("message", async (job: PictureJob) => {
  let answer: PictureAnswer;
  await ready;
  try {
    answer = make(job);
  } catch {
    // The decoder's own words may quote the file: they are not kept.
    answer = { ok: false, reason: "damaged" };
  }
  parentPort?.postMessage(
    answer,
    answer.ok
      ? [answer.large.bytes.buffer as ArrayBuffer, answer.small.bytes.buffer as ArrayBuffer]
      : [],
  );
});
