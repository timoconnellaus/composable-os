import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { PhotoFigure, type PhotoSubject } from "./photo.tsx";
import { theme } from "./theme.ts";

// Written by hand, as Photo is (photo.tsx says why, and what the coach's path does not do).

// As the design draws it: the figure 270 wide, at the middle across and 40 above the middle down
// (its place keeps it there, whatever the camera's size), the shutter 26 up from the bottom.
const CAMERA = { ghost: 270, ghostUp: 40, shutterUp: 26 } as const;

/**
 * The camera for a picture of a position or a body: the camera's view (`children`, which the
 * screen gives), the subject's figure faintly over it to line the picture up (`ghost`), and the
 * shutter. A press of the shutter is `onShutter`: the screen takes the picture and uploads it at
 * once. There is no press that opens the phone's photo library, and the part keeps no picture.
 */
export function Camera({
  subject = "position",
  ghost = true,
  label,
  onShutter,
  children,
}: {
  subject?: PhotoSubject;
  /** The figure over the view, to line the picture up. */
  ghost?: boolean;
  /** What the shutter says to a screen reader: "Take picture". */
  label?: string;
  onShutter?: () => void;
  /** The camera's view. */
  children?: ReactNode;
}) {
  return (
    <View style={styles.camera}>
      <View style={styles.view}>{children}</View>
      {ghost ? (
        <View pointerEvents="none" style={styles.ghost}>
          <View style={styles.figure}>
            <PhotoFigure subject={subject} width={CAMERA.ghost} colour={theme.color.white} />
          </View>
        </View>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        aria-disabled={!onShutter}
        disabled={!onShutter}
        onPress={onShutter}
        style={styles.shutterRing}
      >
        <View style={styles.shutter} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  // It fills the place the screen gives it (the design's camera is as tall as its screen allows).
  camera: {
    flex: 1,
    alignSelf: "stretch",
    overflow: "hidden",
    backgroundColor: theme.color.black,
  },
  view: { position: "absolute", left: 0, top: 0, right: 0, bottom: 0 },
  ghost: {
    position: "absolute",
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
    opacity: 0.7,
  },
  figure: { marginBottom: CAMERA.ghostUp * 2 },
  shutterRing: {
    position: "absolute",
    bottom: CAMERA.shutterUp,
    alignSelf: "center",
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 4,
    borderColor: theme.color.white,
    justifyContent: "center",
    alignItems: "center",
  },
  shutter: { width: 56, height: 56, borderRadius: 28, backgroundColor: theme.color.white },
});
