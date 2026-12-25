// A photo as the host keeps a small one: inside its limits, whatever was chosen. A phone's photo
// is several megabytes, so it is drawn again at the size it is shown.

/** The longest `data:` URL the host keeps (MAX_LOGO_LENGTH in packages/core). */
const MOST = 200_000;
/** The longest side to try, sharpest first, until one is small enough. */
const SIDES = [1200, 900, 640, 480];

/** The chosen picture as a JPEG `data:` URL small enough to keep. */
export async function smallPictureOf(file: File): Promise<string> {
  const unread = new Error("This picture can't be read. Try another.");
  const picture = await createImageBitmap(file).catch(() => {
    throw unread;
  });
  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw unread;
    for (const side of SIDES) {
      const scale = Math.min(1, side / Math.max(picture.width, picture.height));
      canvas.width = Math.round(picture.width * scale);
      canvas.height = Math.round(picture.height * scale);
      context.drawImage(picture, 0, 0, canvas.width, canvas.height);
      const url = canvas.toDataURL("image/jpeg", 0.8);
      if (url.length <= MOST) return url;
    }
    throw unread;
  } finally {
    picture.close();
  }
}
