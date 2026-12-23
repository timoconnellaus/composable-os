import { useEffect, useRef } from "react";
import { BackHandler, Platform } from "react-native";

/**
 * What Android's back does here: `onBack`, or nothing of its own when null (whoever asked before
 * is told, and at the end the phone leaves the app). The last to ask is the first told, so a
 * screen opened from another hears it before the screen it came from. It asks once, when it is
 * first drawn, and always does the latest `onBack`.
 */
export function useBack(onBack: (() => void) | null): void {
  const latest = useRef(onBack);
  latest.current = onBack;
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!latest.current) return false;
      latest.current();
      return true;
    });
    return () => back.remove();
  }, []);
}
