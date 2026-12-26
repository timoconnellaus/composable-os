import { z } from "zod";

/** Small pictures are stored inline (a data: URL), so they are kept small. */
export const MAX_LOGO_LENGTH = 200_000;

/** A small picture as a data: URL: the organisation's logo, a location's photo. */
export const smallPicture = z
  .string()
  .max(MAX_LOGO_LENGTH)
  .regex(/^data:image\/(png|jpeg|gif|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/);
