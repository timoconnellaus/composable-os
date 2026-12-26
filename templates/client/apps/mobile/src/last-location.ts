// The location a member last looked at (stage 168), kept on this phone so Book opens on it. A
// business with one location never uses it.
import { keptLocation } from "@composable-os/client";
import * as SecureStore from "expo-secure-store";

const KEY = "composable-os.location";

export const lastLocation = keptLocation({
  read: () => {
    try {
      return SecureStore.getItem(KEY);
    } catch {
      // A locked or damaged store: the member's home location is shown.
      return null;
    }
  },
  write: (id) => void SecureStore.setItemAsync(KEY, id).catch(() => undefined),
});
