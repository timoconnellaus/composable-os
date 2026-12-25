// What a member's picture may be and what it becomes (stage 150, ADR 2101): the numbers and the
// messages the thread (worker.ts) and its caller (index.ts) share.

/** The types a member's picture may arrive as, as its bytes show. */
export type PictureSourceType = "image/jpeg" | "image/png" | "image/webp" | "image/heic";

/** The widest the large size is, and the small one. */
export const LARGE_WIDTH = 1600;
export const SMALL_WIDTH = 400;
/**
 * The most pixels a picture may have, by what it arrives as. A JPEG is decoded at a fraction of its
 * size, so a phone's largest (48 million) is taken; the others are decoded whole, about eight bytes a
 * pixel at the worst, and are held to what the host's memory takes (a phone's usual 12 or 24 million).
 */
export const MAX_PIXELS: Record<PictureSourceType, number> = {
  "image/jpeg": 50_000_000,
  "image/png": 25_000_000,
  "image/webp": 25_000_000,
  "image/heic": 25_000_000,
};
/** The longest side a picture may have. */
export const MAX_SIDE = 16_000;

/** One size of a made picture: a JPEG. */
export interface MadePicture {
  bytes: Uint8Array;
  width: number;
  height: number;
}

/** Why no picture was made: its bytes are not a whole picture, or it has too many pixels. */
export type PictureRefusal = "damaged" | "too_many_pixels";

export interface PictureJob {
  bytes: Uint8Array;
  type: PictureSourceType;
  /** Cut to the square in its middle (a profile picture). */
  square: boolean;
}

export type PictureAnswer =
  | { ok: true; large: MadePicture; small: MadePicture }
  | { ok: false; reason: PictureRefusal };
