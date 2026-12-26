// The phone's own notifications for src/alerts.ts, over expo-notifications: the permission, the
// token and the alert that was pressed. A build whose product.ts has no `mobile.app.alerts` uses
// none of it.
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import type { Permission, PhoneNotifications } from "./alerts.ts";

type Status = Awaited<ReturnType<typeof Notifications.getPermissionsAsync>>;

const permissionOf = (status: Status): Permission =>
  status.granted ? "granted" : status.status === "undetermined" ? "unasked" : "denied";

/** Android asks nothing, and shows nothing, before the app has a channel to show it in. */
async function channel(): Promise<void> {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync("default", {
    name: "Alerts",
    importance: Notifications.AndroidImportance.HIGH,
    // The phone hides an alert's words on its lock screen when its owner has said so.
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
  });
}

const notifications: PhoneNotifications = {
  permission: async () => permissionOf(await Notifications.getPermissionsAsync()),
  async ask() {
    await channel();
    return permissionOf(
      await Notifications.requestPermissionsAsync({
        ios: { allowAlert: true, allowSound: true, allowBadge: false },
      }),
    );
  },
  async token() {
    await channel();
    const { type, data } = await Notifications.getDevicePushTokenAsync();
    if (type !== "ios" && type !== "android") throw new Error("This is not a phone");
    return { platform: type, token: String(data) };
  },
  onNewToken(changed) {
    const listener = Notifications.addPushTokenListener(changed);
    return () => listener.remove();
  },
  forget: () => Notifications.unregisterForNotificationsAsync(),
};

const takesAlerts = Constants.expoConfig?.extra?.alerts === true;

/** The phone's notifications; null in a build that takes no alerts. */
export const phone: PhoneNotifications | null = takesAlerts ? notifications : null;

// One that comes while the app is open is shown as any other is.
if (takesAlerts) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

/** The alert that opened the app, once: opening the app again later does not follow it again. */
export function firstPressed(): unknown {
  if (!takesAlerts) return null;
  const response = Notifications.getLastNotificationResponse();
  if (response) Notifications.clearLastNotificationResponse();
  return response;
}

/** Calls back for each alert pressed while the app runs; answers how to stop. */
export function onPressed(follow: (response: unknown) => void): () => void {
  if (!takesAlerts) return () => undefined;
  const listener = Notifications.addNotificationResponseReceivedListener((response) => {
    Notifications.clearLastNotificationResponse();
    follow(response);
  });
  return () => listener.remove();
}
