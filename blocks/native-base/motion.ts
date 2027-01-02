import { useEffect, useState } from "react";
import { AccessibilityInfo, type ModalProps } from "react-native";

/**
 * How something opens over the screen: `moving` as it is, or at once for somebody who has asked
 * their phone for less motion. It keeps up when they change that with the app open.
 */
export function useOpening(moving: "slide" | "fade"): NonNullable<ModalProps["animationType"]> {
  const [still, setStill] = useState(false);
  useEffect(() => {
    let here = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((on) => {
      if (here) setStill(on);
    });
    const heard = AccessibilityInfo.addEventListener("reduceMotionChanged", setStill);
    return () => {
      here = false;
      heard.remove();
    };
  }, []);
  return still ? "none" : moving;
}
