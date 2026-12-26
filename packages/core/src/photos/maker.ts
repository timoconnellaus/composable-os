// What makes a member's picture again from its pixels (stage 150, ADR 2101), as core asks for it.
// The host's process has one for all its clients (`@composable-os/pictures`, a thread of its own),
// given once at start: it holds nothing of any client's between pictures.
import type { MemberPictureType } from "@composable-os/sdk";
import { stripJpeg } from "../records/files.ts";

/** One stored size: a JPEG with nothing in it but the picture. */
export interface MadePicture {
  bytes: Uint8Array;
  width: number;
  height: number;
}

export type PictureAnswer =
  | { ok: true; large: MadePicture; small: MadePicture }
  | { ok: false; reason: "damaged" | "too_many_pixels" };

export interface PictureMaker {
  /** Throws when it can make none now (too many waiting): the person tries again. */
  make(
    bytes: Uint8Array,
    type: MemberPictureType,
    options?: { square?: boolean },
  ): Promise<PictureAnswer>;
}

let maker: PictureMaker | null = null;

/** Given once by the host's process as it starts (and by tests). Null takes it away. */
export function setPictureMaker(value: PictureMaker | null): void {
  maker = value;
}

export function pictureMaker(): PictureMaker | null {
  return maker;
}

/** A made size as it is stored: read once more as a JPEG, so what is not the picture cannot pass. */
export function bareJpeg(picture: MadePicture): MadePicture | null {
  const bytes = stripJpeg(picture.bytes);
  return bytes ? { ...picture, bytes } : null;
}

const u32 = (b: Uint8Array, at: number) =>
  (b[at] ?? 0) * 2 ** 24 + (((b[at + 1] ?? 0) << 16) | ((b[at + 2] ?? 0) << 8) | (b[at + 3] ?? 0));

/**
 * Whether a HEIC is whole: its boxes follow one another to the very end of the file, a header and
 * the picture's data among them. One cut off halfway has a box that runs past the end.
 */
export function isWholeHeic(bytes: Uint8Array): boolean {
  const seen = new Set<string>();
  let at = 0;
  while (at < bytes.length) {
    if (at + 8 > bytes.length) return false;
    let size = u32(bytes, at);
    if (size === 1) size = u32(bytes, at + 8) * 2 ** 32 + u32(bytes, at + 12);
    // 0: the last box, to the end of the file.
    if (size === 0) size = bytes.length - at;
    if (size < 8 || at + size > bytes.length) return false;
    seen.add(String.fromCharCode(...bytes.subarray(at + 4, at + 8)));
    at += size;
  }
  return seen.has("ftyp") && seen.has("meta") && seen.has("mdat");
}
