// Where the phone is, for the one press that opens a door (stage 190): asked for then and never
// before, sent with that press and kept nowhere. Undefined in an app whose product.ts doesn't say it
// opens doors (`mobile.app.doors`), which never asks.
import type { AskWhere } from "@composable-os/client";
import Constants from "expo-constants";
import * as Location from "expo-location";

/** A phone indoors can look for itself for a long time: somebody is standing at a door. */
const WAIT_MS = 10_000;
/** A place it already knew is used when it is this fresh, so the door opens at once. */
const FRESH_MS = 15_000;

const ask: AskWhere = async () => {
  const { granted } = await Location.requestForegroundPermissionsAsync();
  if (!granted) return "refused";
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const known = await Location.getLastKnownPositionAsync({ maxAge: FRESH_MS });
    const found =
      known ??
      (await Promise.race([
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
        new Promise<null>((done) => {
          timer = setTimeout(() => done(null), WAIT_MS);
        }),
      ]));
    if (!found) return null;
    const { latitude: lat, longitude: lng, accuracy } = found.coords;
    // A phone that can't say how sure it is gets no extra room.
    return { lat, lng, accuracy: Math.max(accuracy ?? 0, 0) };
  } catch {
    // Location is off for the whole phone, or it could not be found.
    return null;
  } finally {
    clearTimeout(timer);
  }
};

export const where: AskWhere | undefined =
  Constants.expoConfig?.extra?.doors === true ? ask : undefined;
