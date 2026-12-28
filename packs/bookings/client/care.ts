// What staff see beside a name on a class's list about photos, signing (stage 178) and guests: marks the
// host gives, said the same way on the website's screens and in the coach's app.
import { t } from "../messages/en.ts";

type Marks = {
  photos: { app: boolean | null; ads: boolean | null } | null;
  sign: "due" | "witness" | null;
  guestOf: string | null;
  checkId: boolean;
} | null;

/** "Guest of Priya Nair", for somebody's guest (stage 181). */
export const guestOfLabel = (care: Marks | undefined): string | null =>
  care?.guestOf ? t("gym.care.guestOf", { name: care.guestOf }) : null;

/** "Check their ID", while no photo is held of a guest, or of who said no to one. */
export const checkIdLabel = (care: Marks | undefined): string | null =>
  care?.checkId ? t("gym.care.checkId") : null;

/** "No photos", or which of the two they said no to; null when they said no to neither. */
export function noPhotosLabel(care: Marks | undefined): string | null {
  const photos = care?.photos;
  if (photos?.app === false) {
    return t(photos.ads === false ? "gym.care.noPhotos" : "gym.care.noPhotosApp");
  }
  return photos?.ads === false ? t("gym.care.noPhotosAds") : null;
}

/** "To sign" or "To witness", while a signature still waits; null once nothing does. */
export function toSignLabel(care: Marks | undefined): string | null {
  if (!care?.sign) return null;
  return t(care.sign === "due" ? "gym.care.toSign" : "gym.care.toWitness");
}
