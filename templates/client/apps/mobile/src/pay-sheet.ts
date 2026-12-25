// The browser sheet the payment provider's page opens in (stage 171): the phone's own (Safari's on an
// iPhone, a Custom Tab on Android), over the app, so a card is typed on the provider's page and never
// in the app. What came of it is asked of the host (`payFor` in @composable-os/client), never read from
// how the sheet closed.
import type { PaySheet } from "@composable-os/client";
import { dismissBrowser, openBrowserAsync } from "expo-web-browser";
import { AppState, Platform } from "react-native";

export const paySheet: PaySheet = {
  async open(url) {
    // Listening from before it opens: an iPhone answers once the sheet is closed, and an Android
    // phone at once, with the app coming back to the front when the person is done.
    const back = Platform.OS === "android" ? comesBack() : null;
    try {
      await openBrowserAsync(url);
      await back?.done;
    } finally {
      back?.stop();
    }
  },
  close() {
    // Android closes its own when the app is opened again.
    if (Platform.OS === "ios") void dismissBrowser();
  },
};

/** Done once the app has left the front and come back to it. */
function comesBack(): { done: Promise<void>; stop: () => void } {
  let left = false;
  let finish = () => {};
  const done = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const watch = AppState.addEventListener("change", (state) => {
    if (state !== "active") left = true;
    else if (left) finish();
  });
  return { done, stop: () => watch.remove() };
}
