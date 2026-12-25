// Whether the app is light or dark (`settings.memberApp`): the business chooses it in its Settings,
// General. The app asks once its person has signed in and keeps the answer on the phone, and wears it
// from the next time it opens, since the theme is fixed as it loads. index.ts imports this file
// before any screen. Until there is an answer, the app wears the look product.ts gives it
// (`mobile.app.mode`).
import * as SecureStore from "expo-secure-store";
import { type AppMode, wearMode } from "./blocks/native-base/mode.ts";
import type { HostSession } from "./host.ts";

const KEY = "composable-os.look";

/** The look kept on this phone, or null. */
function keptLook(): AppMode | null {
  try {
    const kept = SecureStore.getItem(KEY);
    return kept === "light" || kept === "dark" ? kept : null;
  } catch {
    // A locked or damaged store: the app opens in the look it was built with.
    return null;
  }
}

wearMode(keptLook());

/** Asks the host which look the business chose, and keeps it for the next time the app opens. */
export async function keepLook(session: Pick<HostSession, "api" | "signedIn">): Promise<void> {
  try {
    if (!(await session.signedIn())) return;
    const { mode } = await session.api.call("settings.memberApp", {});
    if (mode) await SecureStore.setItemAsync(KEY, mode);
    else await SecureStore.deleteItemAsync(KEY);
  } catch {
    // Offline, or an older host with no such operation: what the phone kept stands.
  }
}
