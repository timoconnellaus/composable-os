// A private file that is not a picture (a PDF), opened with the phone's own share sheet (Expo's
// modules): to read it in another app, to print it or to keep it. It is fetched with the session's
// headers, which only its reader has, and the app's copy goes once the sheet has closed.
import type { ShownPhoto } from "@composable-os/client";
import { File, Paths } from "expo-file-system";
import { shareAsync } from "expo-sharing";

/** Opens a file `usePhotos` answered, or any other of the host's by its address. It throws when the file could not be fetched or opened. */
export async function openFile(photo: Pick<ShownPhoto, "large">): Promise<void> {
  const file = await File.downloadFileAsync(
    photo.large.uri,
    new File(Paths.cache, `file-${Date.now()}.pdf`),
    photo.large.headers ? { headers: photo.large.headers } : {},
  );
  try {
    await shareAsync(file.uri, { mimeType: "application/pdf", UTI: "com.adobe.pdf" });
  } finally {
    if (file.exists) file.delete();
  }
}
