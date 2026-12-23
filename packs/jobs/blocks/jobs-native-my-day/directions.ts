// Directions to a visit (the crew app's first version, agreed 2026-12-23): the map button on a
// visit hands the site's street address, and nothing else, to a maps app.
//
// Android opens the phone's own default maps app and asks nothing. An iPhone opens Apple Maps for
// a plain address whatever the person uses, so there the person is asked once, Google Maps or
// Apple Maps, and the answer is kept on the phone (`MapsChoice`) until they change it in Account.
import { Linking, Platform } from "react-native";

/** The maps apps an iPhone is offered. */
export const MAPS_APPS = [
  { key: "google", label: "Google Maps" },
  { key: "apple", label: "Apple Maps" },
] as const;
export type MapsApp = (typeof MAPS_APPS)[number]["key"];

/** Where the choice is kept on the phone; the app gives it. Without it the person is asked each time. */
export interface MapsChoice {
  get(): Promise<MapsApp | null>;
  set(app: MapsApp): Promise<void>;
}

/** Whether this phone asks which maps app: only an iPhone does. */
export const asksWhichMaps = () => Platform.OS === "ios";

/** The link that opens directions to `street` in `app`; with no app, the phone's default. */
export function directionsUrl(street: string, app: MapsApp | null, os: string = Platform.OS) {
  const to = encodeURIComponent(street);
  if (app === "google") return `https://www.google.com/maps/dir/?api=1&destination=${to}`;
  if (app === "apple" || os === "ios") return `https://maps.apple.com/?daddr=${to}`;
  if (os === "android") return `geo:0,0?q=${to}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${to}`;
}

/** Opens directions; false when the phone could not. */
export async function openDirections(street: string, app: MapsApp | null): Promise<boolean> {
  try {
    await Linking.openURL(directionsUrl(street, app));
    return true;
  } catch {
    return false;
  }
}
