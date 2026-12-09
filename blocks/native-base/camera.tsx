import { type ReactNode, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { PhotoFigure, type PhotoSubject } from "./photo.tsx";
import { theme } from "./theme.ts";

// Written by hand, as Photo is (photo.tsx says why, and what the coach's path does not do).

const CAMERA = { width: 390, height: 560, ghostAt: 60, ghost: 270, shutterUp: 26 } as const;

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
  const [width, setWidth] = useState<number>(CAMERA.width);
  const scale = width / CAMERA.width;
  return (
    <View style={styles.camera} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      <View style={styles.view}>{children}</View>
      {ghost ? (
        <View
          pointerEvents="none"
          style={[styles.ghost, { left: CAMERA.ghostAt * scale, top: CAMERA.ghostAt * scale }]}
        >
          <PhotoFigure subject={subject} width={CAMERA.ghost * scale} colour={theme.color.white} />
        </View>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: !onShutter }}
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
  camera: {
    aspectRatio: CAMERA.width / CAMERA.height,
    overflow: "hidden",
    backgroundColor: theme.color.black,
  },
  view: { position: "absolute", left: 0, top: 0, right: 0, bottom: 0 },
  ghost: { position: "absolute", opacity: 0.7 },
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
