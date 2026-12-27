// The page to take to the doctor, opened with the phone's own share sheet (Expo's modules): to
// print, to send by email, or to keep. The host draws it for the signed-in person, so it is fetched
// with the session's headers, and the app's copy goes once the sheet has closed.
import { letterFormPath } from "@composable-os/client";
import { File, Paths } from "expo-file-system";
import { shareAsync } from "expo-sharing";

/** Makes HealthScreen's `onLetterForm`: `letterFormOpener({ baseUrl, headers })`. */
export function letterFormOpener(host: {
  baseUrl: string;
  headers: () => Promise<Record<string, string>>;
}): (checkId: string) => Promise<void> {
  const base = host.baseUrl.replace(/\/+$/, "");
  return async (checkId) => {
    const file = await File.downloadFileAsync(
      `${base}${letterFormPath(checkId)}`,
      new File(Paths.cache, "for-your-doctor.pdf"),
      { headers: await host.headers(), idempotent: true },
    );
    try {
      await shareAsync(file.uri, {
        mimeType: "application/pdf",
        UTI: "com.adobe.pdf",
        dialogTitle: "For your doctor",
      });
    } finally {
      if (file.exists) file.delete();
    }
  };
}
